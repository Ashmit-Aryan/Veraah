/** Settings from the environment (see .env.example). A bad value stops the server from starting. */
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const optional = z
  .string()
  .trim()
  .transform((value) => value || undefined)
  .optional();

const schema = z.object({
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(0).max(65535).default(4500),
  DATABASE_FILE: z.string().default('./data/veraah.db'),
  SHOP_ORIGINS: z
    .string()
    .default('http://localhost:4321,http://127.0.0.1:4321')
    .transform((list) =>
      list
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.url().transform((url) => new URL(url).origin)).min(1)),
  ADMIN_EMAIL: optional.pipe(z.email().toLowerCase().optional()),
  ADMIN_PASSWORD: optional.pipe(
    z
      .string()
      .min(12, 'Use at least 12 characters')
      .max(200, 'Use at most 200 characters') // the most the sign-in form takes
      .optional(),
  ),
  PAYMENTS: z.enum(['off', 'demo', 'upi']).default('off'),
  UPI_ID: optional.pipe(
    z
      .string()
      .regex(/^[\w.-]{2,256}@[a-z][a-z0-9]{1,63}$/i, 'Write it as in your UPI app, like name@bank')
      .optional(),
  ),
  UPI_NAME: optional.pipe(z.string().max(99).optional()),
  DELHIVERY_TOKEN: optional,
  DELHIVERY_PICKUP: optional,
  DELHIVERY_TEST: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  SMTP_URL: optional,
  EMAIL_FROM: z.string().default('Veraah <care@veraah.in>'),
  /** The commit the running package was built from (Dockerfile). */
  VERSION: z.string().default('unknown'),
  TRUST_PROXY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export function loadConfig(env: NodeJS.ProcessEnv) {
  const result = schema.safeParse(env);
  if (!result.success) throw new Error(`Check backend/.env:\n${z.prettifyError(result.error)}`);
  const { data } = result;
  const onlyLocal = data.SHOP_ORIGINS.every((origin) => LOCAL.test(origin));
  if (data.PAYMENTS === 'demo' && !onlyLocal) {
    throw new Error(
      'Check backend/.env:\nPAYMENTS=demo would mark unpaid orders as paid on a live shop. Use off.',
    );
  }
  const { UPI_ID: upiId, UPI_NAME: upiName } = data;
  if (data.PAYMENTS === 'upi' && !(upiId && upiName)) {
    throw new Error('Check backend/.env:\nPAYMENTS=upi needs UPI_ID and UPI_NAME.');
  }
  const { DELHIVERY_TOKEN: token, DELHIVERY_PICKUP: pickup, DELHIVERY_TEST: test } = data;
  if (Boolean(token) !== Boolean(pickup)) {
    throw new Error('Check backend/.env:\nDELHIVERY_TOKEN and DELHIVERY_PICKUP need each other.');
  }
  return {
    host: data.HOST,
    port: data.PORT,
    databaseFile:
      data.DATABASE_FILE === ':memory:'
        ? ':memory:'
        : fileURLToPath(new URL(data.DATABASE_FILE, new URL('../', import.meta.url))),
    shopOrigins: data.SHOP_ORIGINS,
    /** Cookies only travel over HTTPS, unless the shop itself is only on this computer. */
    secureCookies: !onlyLocal,
    adminEmail: data.ADMIN_EMAIL,
    adminPassword: data.ADMIN_PASSWORD,
    payments: data.PAYMENTS,
    /** Where shoppers pay, while the owner confirms payments by hand. */
    upi: data.PAYMENTS === 'upi' && upiId && upiName ? { id: upiId, name: upiName } : undefined,
    delhivery: token && pickup ? { token, pickup, test } : undefined,
    smtpUrl: data.SMTP_URL,
    emailFrom: data.EMAIL_FROM,
    trustProxy: data.TRUST_PROXY,
    version: data.VERSION,
  };
}

export type Config = ReturnType<typeof loadConfig>;
