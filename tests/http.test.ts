import { afterEach, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError, request, requestOrNull } from '@/lib/api/http';

const answer = (status: number, body: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
const failure = (call: Promise<unknown>) =>
  call.then(
    () => expect.unreachable('it should fail'),
    (error: unknown) => error as ApiError,
  );
const schema = z.object({ name: z.string() });

afterEach(() => vi.unstubAllGlobals());

it('reads from the backend and checks the shape', async () => {
  answer(200, { name: 'Velvet Oxblood', extra: 1 });
  expect(await request('products/x', schema)).toEqual({ name: 'Velvet Oxblood' });
  expect(fetch).toHaveBeenCalledWith(
    'http://localhost:4500/products/x',
    expect.objectContaining({ method: 'GET', credentials: 'include' }),
  );
});

it('sends a body as JSON', async () => {
  answer(201, { name: 'x' });
  await request('contact', schema, {
    method: 'POST',
    body: { message: 'Hello' },
    headers: { 'Idempotency-Key': 'k' },
  });
  expect(fetch).toHaveBeenCalledWith(
    'http://localhost:4500/contact',
    expect.objectContaining({
      method: 'POST',
      body: '{"message":"Hello"}',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'k' },
    }),
  );
});

it('passes on what the backend says is wrong', async () => {
  answer(409, {
    error: 'Sold out.',
    code: 'sold-out',
    key: 'v1',
    fields: { pin: 'Check the PIN' },
  });
  const error = await failure(request('orders', schema));
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({
    message: 'Sold out.',
    status: 409,
    code: 'sold-out',
    fields: { pin: 'Check the PIN' },
    data: { key: 'v1' }, // and the rest of the answer
  });
});

it('says so when the backend cannot be reached, or answers something else', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('failed to fetch')));
  const offline = await failure(request('products', schema));
  expect(offline.message).toContain('couldn’t reach the shop');
  expect(offline.status).toBeUndefined();

  answer(200, { name: 5 });
  expect((await failure(request('products', schema))).message).not.toContain('name');
});

it('gives null only for a record that does not exist', async () => {
  answer(404, { error: 'Not found.' });
  expect(await requestOrNull('products/x', schema)).toBeNull();
  answer(500, { error: 'Something went wrong.' });
  expect((await failure(requestOrNull('products/x', schema))).status).toBe(500);
});
