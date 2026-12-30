/** The web server: finds the route, checks who may call it, and turns errors into JSON answers. */
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { isIPv6 } from 'node:net';
import { z } from 'zod';
import type { Config } from './config.ts';

/** An answer the caller should see. Anything else that is thrown answers 500 without details. */
export class HttpError extends Error {
  readonly status: number;
  /** Extra fields for the answer, e.g. `code` or `fields` (one message per form field). */
  readonly extra: Record<string, unknown>;
  constructor(status: number, message: string, extra: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

/** A form error on one field, in the same shape as a failed schema check. */
export const fieldError = (field: string, message: string, status = 400) =>
  new HttpError(status, message, { fields: { [field]: message } });

export interface User {
  id: number;
  email: string;
  name: string;
  role: 'shopper' | 'admin';
  phone?: string;
}

export interface Context {
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
  /** The raw Cookie header. */
  cookie: string;
  user: User | null;
  /** Who limits count (`visitorOf`). */
  visitor: string;
  /** Aborted when the caller is gone or the server stops: an answer that waits must end then. */
  signal: AbortSignal;
  header(name: string): string | undefined;
  setCookie(value: string): void;
}

export interface Route {
  /** Returns the JSON to answer with, or the bytes of a WebP photo. */
  handle(context: Context): unknown;
  /** The status when it works; 200 if left out. */
  status?: number;
  /** How many calls one address may make in 15 minutes. */
  limit?: number;
  /** The most bytes it takes, if more than usual. */
  bodyLimit?: number;
}

/** Keyed "GET /products/:slug". Paths under /admin and /account need a signed-in user. */
export type Routes = Record<string, Route>;

const BODY_LIMIT = 100_000;
const LIMIT_WINDOW_MS = 15 * 60_000;

/** shortcut: counted in this process's memory, so a restart forgets; use a shared store with more servers. */
function createLimiter() {
  let counts = new Map<string, number>();
  let resetAt = 0;
  return (key: string, limit: number) => {
    if (Date.now() >= resetAt) {
      counts = new Map();
      resetAt = Date.now() + LIMIT_WINDOW_MS;
    }
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    return count <= limit;
  };
}

/**
 * Who a limit counts. One IPv6 home or phone has a huge number of addresses, which share their
 * first 64 bits, so those count as one visitor.
 * shortcut: some homes get up to 65,536 such blocks; limit sign-in per account too if that is abused.
 */
export function visitorOf(address: string): string {
  const v4 = /^::ffff:([\d.]+)$/i.exec(address)?.[1];
  if (v4) return v4;
  if (!isIPv6(address)) return address;
  const [head = '', tail = ''] = address.toLowerCase().split('::');
  const groups = head.split(':').filter(Boolean);
  const missing = 8 - groups.length - tail.split(':').filter(Boolean).length;
  const all = [...groups, ...Array<string>(Math.max(0, missing)).fill('0'), ...tail.split(':')];
  return `${all.slice(0, 4).join(':')}::/64`;
}

async function readBody(req: IncomingMessage, limit = BODY_LIMIT): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'That is too much to send at once.');
    chunks.push(chunk);
  }
  if (size === 0) return undefined;
  // A form on another website can't send JSON without the browser asking us first.
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) {
    throw new HttpError(415, 'Send JSON.');
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'That is not valid JSON.');
  }
}

function answerFor(error: unknown): { status: number; body: object } {
  if (error instanceof z.ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) fields[issue.path.join('.')] ??= issue.message;
    return { status: 400, body: { error: error.issues[0]?.message ?? 'Check the form.', fields } };
  }
  if (error instanceof HttpError) {
    return { status: error.status, body: { error: error.message, ...error.extra } };
  }
  console.error(error);
  return { status: 500, body: { error: 'Something went wrong. Please try again.' } };
}

function compile(routes: Routes) {
  return Object.entries(routes).map(([key, route]) => {
    const [method, path] = key.split(' ') as [string, string];
    return { key, method, segments: path.split('/').filter(Boolean), route };
  });
}

function match(segments: string[], pattern: string[]): Record<string, string> | null {
  if (segments.length !== pattern.length) return null;
  const params: Record<string, string> = {};
  for (const [i, part] of pattern.entries()) {
    if (part.startsWith(':')) params[part.slice(1)] = segments[i]!;
    else if (part !== segments[i]) return null;
  }
  return params;
}

interface ServerOptions {
  config: Pick<Config, 'shopOrigins' | 'trustProxy'>;
  routes: Routes;
  userFor(cookie: string): User | null;
  /** Called after a write has worked, to send any email it queued. */
  onWrite?(): void;
  log?(line: string): void;
  /** Aborted when the server stops. */
  stopping?: AbortSignal;
}

export function createHttpServer({
  config,
  routes,
  userFor,
  onWrite,
  log,
  stopping,
}: ServerOptions): Server {
  const table = compile(routes);
  const allow = createLimiter();

  async function respond(
    req: IncomingMessage,
    signal: AbortSignal,
    setCookie: (value: string) => void,
  ) {
    const reading = req.method === 'GET' || req.method === 'HEAD';
    // Browsers name the page's site on every write. Sign-in cookies must not work from other sites.
    const { origin } = req.headers;
    if (!reading && origin !== undefined && !config.shopOrigins.includes(origin)) {
      throw new HttpError(403, 'This website may not do that.');
    }

    let url: URL;
    let segments: string[];
    try {
      url = new URL(req.url ?? '/', 'http://backend');
      segments = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    } catch {
      throw new HttpError(400, 'That address is not valid.');
    }

    const method = req.method === 'HEAD' ? 'GET' : req.method;
    let found: { key: string; route: Route; params: Record<string, string> } | undefined;
    let otherMethod = false;
    for (const entry of table) {
      const params = match(segments, entry.segments);
      if (!params) continue;
      if (entry.method === method) {
        found = { key: entry.key, route: entry.route, params };
        break;
      }
      otherMethod = true;
    }

    const cookie = req.headers.cookie ?? '';
    const user = userFor(cookie);
    // Checked for the whole area, before the route is looked at, so no route can forget it.
    if (segments[0] === 'admin' || segments[0] === 'account') {
      if (!user) throw new HttpError(401, 'Please sign in.');
      if (segments[0] === 'admin' && user.role !== 'admin') {
        throw new HttpError(403, 'Only the shop’s team can do that.');
      }
    }
    if (!found) {
      throw otherMethod
        ? new HttpError(405, 'That address can’t be used that way.')
        : new HttpError(404, 'Not found.');
    }

    const { key, route, params } = found;
    const forwarded = config.trustProxy
      ? String(req.headers['x-forwarded-for'] ?? '')
          .split(',')
          .at(-1)
          ?.trim()
      : undefined;
    const visitor = visitorOf(forwarded || req.socket.remoteAddress || '');
    if (route.limit !== undefined && !allow(`${key} ${visitor}`, route.limit)) {
      throw new HttpError(429, 'Too many tries. Please wait a few minutes.');
    }

    const body = reading ? undefined : await readBody(req, route.bodyLimit);
    const result = await route.handle({
      params,
      query: url.searchParams,
      body,
      cookie,
      user,
      visitor,
      signal,
      header: (name) => {
        const value = req.headers[name];
        return Array.isArray(value) ? value[0] : value;
      },
      setCookie,
    });
    return { status: route.status ?? 200, body: result as object };
  }

  const server = createServer(async (req, res) => {
    const started = Date.now();
    const { origin } = req.headers;
    res.setHeader('Vary', 'Origin');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (origin !== undefined && config.shopOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }

    let answer: { status: number; body?: object };
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Idempotency-Key');
      res.setHeader('Access-Control-Max-Age', '600');
      answer = { status: 204 };
    } else {
      const gone = new AbortController();
      res.on('close', () => gone.abort());
      const signal = stopping ? AbortSignal.any([gone.signal, stopping]) : gone.signal;
      answer = await respond(req, signal, (value) => res.appendHeader('Set-Cookie', value)).catch(
        answerFor,
      );
    }

    // Refused before all of it arrived, or the last answer: a kept connection would hold up the stop.
    if (!req.complete || stopping?.aborted) res.setHeader('Connection', 'close');
    if (answer.body === undefined) {
      res.writeHead(answer.status).end();
    } else if (answer.body instanceof Uint8Array) {
      res.writeHead(answer.status, {
        'Content-Type': 'image/webp',
        'Content-Length': answer.body.length,
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
      res.end(req.method === 'HEAD' ? undefined : answer.body);
    } else {
      const text = JSON.stringify(answer.body);
      res.writeHead(answer.status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(text),
      });
      res.end(req.method === 'HEAD' ? undefined : text);
    }
    if (req.method !== 'GET' && answer.status < 300) onWrite?.();
    // The path only: what follows "?" and what people type can hold personal details.
    log?.(`${req.method} ${req.url?.split('?')[0]} ${answer.status} ${Date.now() - started}ms`);
  });
  server.requestTimeout = 30_000;
  return server;
}
