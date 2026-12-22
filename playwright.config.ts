import { defineConfig } from '@playwright/test';

// "localhost", not 127.0.0.1: to a browser those are two sites, and the sign-in cookie stays on one.
const SHOP = 'http://localhost:4399';
export const BACKEND = 'http://localhost:4599';
export const ADMIN = { email: 'owner@example.com', password: 'browser test password' };
const CHANGES = 'admin-changes.spec.ts';

/**
 * Browser tests run the built shop with a real backend that starts fresh on every run
 * (backend/tests/e2e-server.ts), never with yours. In CI the bundled Chromium is used; locally set
 * PW_CHANNEL=chrome to use installed Chrome.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: SHOP,
    channel: process.env.PW_CHANNEL || undefined,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      testIgnore: CHANGES,
      use: { viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile',
      testIgnore: CHANGES,
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    {
      // These change records the other tests read, so they run last and one at a time.
      name: 'admin-changes',
      testMatch: CHANGES,
      dependencies: ['desktop', 'mobile'],
      workers: 1,
      fullyParallel: false,
      use: { viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: [
    {
      command:
        'node --disable-warning=ExperimentalWarning --import ./src/alias.mjs tests/e2e-server.ts',
      cwd: 'backend',
      env: {
        PORT: new URL(BACKEND).port,
        SHOP_ORIGIN: SHOP,
        ADMIN_EMAIL: ADMIN.email,
        ADMIN_PASSWORD: ADMIN.password,
      },
      url: `${BACKEND}/health`,
      reuseExistingServer: false,
    },
    {
      // The backend's address is built into the shop, so the tests build their own copy.
      command: 'npx astro build --outDir dist-e2e && node dist-e2e/server/entry.mjs',
      env: { PUBLIC_API_URL: BACKEND, HOST: 'localhost', PORT: new URL(SHOP).port },
      url: `${SHOP}/robots.txt`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
