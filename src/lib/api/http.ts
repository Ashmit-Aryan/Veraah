/** How src/lib/api reaches the backend (backend/API.md lists what it answers). */
import { z } from 'zod';
import { backendUrl } from '@/lib/backend-url.mjs';

/** Any failed call. Its message can be shown to the person. */
export class ApiError extends Error {
  /** Missing when nothing answered. */
  readonly status?: number;
  /** What went wrong, for the page to act on, e.g. "sold-out". */
  readonly code?: string;
  /** One message per form field that is filled in wrong. */
  readonly fields: Record<string, string>;
  /** The whole answer. Check it before use. */
  readonly data: Record<string, unknown>;

  constructor(message: string, status?: number, body: unknown = {}, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ApiError';
    this.status = status;
    const answer = failureSchema.catch({}).parse(body);
    this.code = answer.code;
    this.fields = answer.fields ?? {};
    this.data = answer;
  }
}

const failureSchema = z.looseObject({
  error: z.string().optional(),
  code: z.string().optional(),
  fields: z.record(z.string(), z.string()).optional(),
});

/** What to show when a call fails. Unexpected errors keep their details to the console. */
export const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Sent as JSON. */
  body?: unknown;
  headers?: Record<string, string>;
  /** Ends the call, e.g. when the page that waits for it is gone. */
  signal?: AbortSignal;
}

/** `path` is what follows the backend's address, e.g. "products/velvet-oxblood". */
export async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  { method = 'GET', body, headers, signal }: RequestOptions = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${backendUrl(import.meta.env.PUBLIC_API_URL)}/${path}`, {
      method,
      credentials: 'include', // the sign-in cookie
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (cause) {
    throw new ApiError('We couldn’t reach the shop. Please try again.', undefined, {}, { cause });
  }
  const answer: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const { data } = failureSchema.safeParse(answer);
    throw new ApiError(
      data?.error ?? 'Something went wrong. Please try again.',
      response.status,
      answer,
    );
  }
  const result = schema.safeParse(answer);
  if (!result.success) {
    const cause = `${path} answered in an unexpected shape. ${z.prettifyError(result.error)}`;
    throw new ApiError('Something went wrong. Please try again.', response.status, {}, { cause });
  }
  return result.data;
}

/** The same, with null for a record that doesn't exist. Any other failure still throws. */
export async function requestOrNull<T>(
  path: string,
  schema: z.ZodType<T>,
  options?: RequestOptions,
): Promise<T | null> {
  try {
    return await request(path, schema, options);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}
