/** API.md lists every address the backend answers, and no others. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { routesFor } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { openDb } from '../src/db.ts';

test('API.md matches the routes', () => {
  const text = readFileSync(new URL('../API.md', import.meta.url), 'utf8');
  const written = [...text.matchAll(/`((?:GET|POST|PUT|PATCH|DELETE) \/[^`?]*)/g)].map(
    (m) => m[1]!,
  );
  const routes = Object.keys(routesFor({ db: openDb(':memory:'), config: loadConfig({}) }));
  assert.deepEqual([...new Set(written)].sort(), routes.sort());
});
