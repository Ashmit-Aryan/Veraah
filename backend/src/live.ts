/**
 * News without reloading: a page asks "is there anything newer than this?", and the answer waits until
 * there is, or until it is time to ask again.
 */
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { z } from 'zod';
import type { Db } from './db.ts';
import { HttpError, type Context } from './http.ts';

/** Told about every request, for the admin's list. */
export const ANY = 'any';

const known = new WeakMap<Db, EventEmitter>();

/**
 * Says the id of a custom request when it, its messages or its order changed. The database itself
 * tells, so no write can forget to, wherever in the code it is. The triggers are temporary: they
 * belong to this connection, not to the file.
 */
export function changesIn(db: Db): EventEmitter {
  let changes = known.get(db);
  if (changes) return changes;
  changes = new EventEmitter().setMaxListeners(0);
  known.set(db, changes);

  let waiting = new Set<string>();
  db.function('custom_changed', (id) => {
    // Told once the transaction around this write is over: nothing in one waits.
    if (waiting.size === 0) {
      setImmediate(() => {
        const ids = waiting;
        waiting = new Set();
        for (const changed of ids) changes.emit(changed);
        changes.emit(ANY);
      });
    }
    waiting.add(String(id));
    return null;
  });
  for (const [table, column] of [
    ['custom_requests', 'id'],
    ['custom_messages', 'request_id'],
    ['orders', 'custom_request'],
  ] as const) {
    for (const [write, row] of [
      ['INSERT', 'NEW'],
      ['UPDATE', 'NEW'],
      ['DELETE', 'OLD'],
    ] as const) {
      db.exec(`CREATE TEMP TRIGGER live_${table}_${write} AFTER ${write} ON main.${table}
        WHEN ${row}.${column} IS NOT NULL
        BEGIN SELECT custom_changed(${row}.${column}); END`);
    }
  }
  return changes;
}

/** The same page always gets the same one, also after a restart. */
export const withVersion = <T extends object>(page: T): T & { version: string } => ({
  ...page,
  version: createHash('sha256').update(JSON.stringify(page)).digest('base64url').slice(0, 22),
});

export interface WaitingLimits {
  /** How long an answer waits. Browsers, Cloudflare and Caddy all allow more. */
  holdMs: number;
  /** How many may wait at once: from one address, and all together. */
  perVisitor: number;
  total: number;
}
const LIMITS: WaitingLimits = { holdMs: 25_000, perVisitor: 20, total: 300 };

const seenSchema = z.object({ seen: z.string().max(100) });

/** One of these for the customers and one for the team, so that strangers can't take its places. */
export function createWaiting(db: Db, limits: Partial<WaitingLimits> = {}) {
  const { holdMs, perVisitor, total } = { ...LIMITS, ...limits };
  const changes = changesIn(db);
  const places = new Map<string, number>();
  let taken = 0;

  /** `page` is null when there is nothing newer than what the page has `seen`. */
  return async <T extends { version: string }>(
    { body, visitor, signal }: Pick<Context, 'body' | 'visitor' | 'signal'>,
    about: string,
    read: () => T,
  ): Promise<{ page: T | null }> => {
    const { seen } = seenSchema.parse(body);
    const news = () => {
      const page = read();
      return page.version === seen ? null : page;
    };
    const page = news();
    if (page || signal.aborted) return { page };

    const mine = places.get(visitor) ?? 0;
    if (mine >= perVisitor || taken >= total) {
      throw new HttpError(429, 'Too many pages are waiting for news. Please close some.');
    }
    places.set(visitor, mine + 1);
    taken += 1;
    let stop = () => {};
    try {
      return await new Promise((resolve, reject) => {
        const look = () => {
          try {
            const page = news();
            if (page) resolve({ page });
          } catch (error) {
            reject(error); // it was deleted
          }
        };
        const nothing = () => resolve({ page: null });
        const timer = setTimeout(nothing, holdMs);
        changes.on(about, look);
        signal.addEventListener('abort', nothing);
        stop = () => {
          clearTimeout(timer);
          changes.off(about, look);
          signal.removeEventListener('abort', nothing);
        };
      });
    } finally {
      stop();
      taken -= 1;
      const left = places.get(visitor)! - 1;
      if (left > 0) places.set(visitor, left);
      else places.delete(visitor);
    }
  };
}
