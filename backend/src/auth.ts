/**
 * Accounts and sign-in. A signed-in browser holds a random token in a cookie that scripts can't
 * read; the database only holds its fingerprint, so a stolen copy of it signs nobody in.
 */
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { z } from 'zod';
import {
  accountPhoneInputSchema,
  resetPasswordInputSchema,
  savedProfileSchema,
  signInInputSchema,
  signUpInputSchema,
  type SavedProfile,
} from '@/lib/schemas';
import { one, run, tx, type Db } from './db.ts';
import { queueEmail } from './email.ts';
import { fieldError, HttpError, type User } from './http.ts';
import { checkCode, useCode } from './phone.ts';
import type { WhatsApp } from './whatsapp.ts';

const HOUR = 3_600_000;
const SESSION_MS = { shopper: 30 * 24 * HOUR, admin: 12 * HOUR };
const RESET_MS = HOUR;

/* Passwords ---------------------------------------------------------------------------------- */

const derive = promisify<string, Buffer, number, object, Buffer>(scrypt);
const SCRYPT = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }; // slow on purpose (OWASP's figures)

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await derive(password.normalize('NFKC'), salt, 32, SCRYPT);
  return `${salt.toString('base64')}:${hash.toString('base64')}`;
}

async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(':').map((part) => Buffer.from(part, 'base64'));
  return timingSafeEqual(await derive(password.normalize('NFKC'), salt!, 32, SCRYPT), hash!);
}

/** Checked when the email is unknown, so that takes as long as a wrong password. */
const NOBODY = `${Buffer.alloc(16).toString('base64')}:${Buffer.alloc(32).toString('base64')}`;

/* Sessions ----------------------------------------------------------------------------------- */

const newToken = () => randomBytes(32).toString('base64url');
const fingerprint = (token: string) => createHash('sha256').update(token).digest('hex');
const inFuture = (ms: number) => new Date(Date.now() + ms).toISOString();

/** `__Host-` makes browsers refuse the cookie unless it came over HTTPS from this very address. */
const cookieName = (secure: boolean) => (secure ? '__Host-veraah' : 'veraah');

function tokenIn(cookie: string, secure: boolean): string | undefined {
  const start = `${cookieName(secure)}=`;
  return cookie
    .split(/;\s*/)
    .find((part) => part.startsWith(start))
    ?.slice(start.length);
}

const cookieFor = (token: string, ms: number, secure: boolean) =>
  `${cookieName(secure)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${ms / 1000}${secure ? '; Secure' : ''}`;

export function userFor(db: Db, cookie: string, secure: boolean): User | null {
  const token = tokenIn(cookie, secure);
  if (!token) return null;
  const user = one<User & { phone: string | null }>(
    db,
    `SELECT u.id, u.email, u.name, u.role, u.phone FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
    fingerprint(token),
    new Date().toISOString(),
  );
  return user ? withPhone(user) : null;
}

/** Older accounts have no number: they come without the field. */
function withPhone({ phone, ...user }: User & { phone?: string | null }): User {
  return phone ? { ...user, phone } : user;
}

/** Starts a session and returns the cookie for it. */
function startSession(db: Db, user: User, secure: boolean): string {
  const token = newToken();
  const ms = SESSION_MS[user.role];
  run(db, 'DELETE FROM sessions WHERE expires_at <= ?', new Date().toISOString());
  run(
    db,
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
    fingerprint(token),
    user.id,
    inFuture(ms),
  );
  return cookieFor(token, ms, secure);
}

/** Ends the browser's session and returns the cookie that clears its own. */
export function signOut(db: Db, cookie: string, secure: boolean): string {
  const token = tokenIn(cookie, secure);
  if (token) run(db, 'DELETE FROM sessions WHERE token_hash = ?', fingerprint(token));
  return cookieFor('', 0, secure);
}

/* Signing up and in -------------------------------------------------------------------------- */

const password = signUpInputSchema.shape.password.max(200, 'Keep it to 200 characters');
const signUpSchema = signUpInputSchema.extend({
  email: signUpInputSchema.shape.email.toLowerCase(),
  password,
});
const signInSchema = signInInputSchema.extend({
  email: signInInputSchema.shape.email.toLowerCase(),
  password,
});

export interface SignedIn {
  user: User;
  cookie: string;
}

const emailTaken = () =>
  fieldError('email', 'There is already an account with this email. Sign in instead', 409);

export async function signUp(
  db: Db,
  input: unknown,
  secure: boolean,
  whatsapp?: WhatsApp,
): Promise<SignedIn> {
  const { name, email, password, phone, code } = signUpSchema.parse(input);
  // Said first, so that nobody types a code for an account that can't be made.
  if (one(db, 'SELECT 1 FROM users WHERE email = ?', email)) throw emailTaken();
  const checked = checkCode(db, whatsapp, phone, code);
  const hash = await hashPassword(password);
  return tx(db, () => {
    const user = one<User>(
      db,
      `INSERT INTO users (email, name, password_hash, role, created_at, phone, phone_checked)
       VALUES (?, ?, ?, 'shopper', ?, ?, ?)
       ON CONFLICT (email) DO NOTHING RETURNING id, email, name, role, phone`,
      email,
      name,
      hash,
      new Date().toISOString(),
      phone,
      Number(checked),
    );
    if (!user) throw emailTaken();
    useCode(db, phone);
    return { user, cookie: startSession(db, user, secure) };
  });
}

/** Adds or changes the number on an account. */
export function changePhone(db: Db, user: User, input: unknown, whatsapp?: WhatsApp) {
  const { phone, code } = accountPhoneInputSchema.parse(input);
  const checked = checkCode(db, whatsapp, phone, code);
  tx(db, () => {
    run(
      db,
      'UPDATE users SET phone = ?, phone_checked = ? WHERE id = ?',
      phone,
      Number(checked),
      user.id,
    );
    useCode(db, phone);
  });
  return { phone };
}

/** An account from before numbers were asked for gets the one its owner orders with. */
export const keepPhone = (db: Db, user: User, phone: string) =>
  run(db, 'UPDATE users SET phone = ? WHERE id = ? AND phone IS NULL', phone, user.id);

export async function signIn(db: Db, input: unknown, secure: boolean): Promise<SignedIn> {
  const { email, password } = signInSchema.parse(input);
  const found = one<User & { password_hash: string }>(
    db,
    'SELECT id, email, name, role, phone, password_hash FROM users WHERE email = ?',
    email,
  );
  const matches = await passwordMatches(password, found?.password_hash ?? NOBODY);
  if (!found || !matches) throw new HttpError(401, 'That email and password don’t match.');
  const { password_hash, ...row } = found;
  const user = withPhone(row);
  return tx(db, () => {
    // Not if the password was changed while this one was being checked.
    if (
      !one(db, 'SELECT 1 FROM users WHERE id = ? AND password_hash = ?', user.id, password_hash)
    ) {
      throw new HttpError(401, 'That email and password don’t match.');
    }
    return { user, cookie: startSession(db, user, secure) };
  });
}

/* Forgotten passwords ------------------------------------------------------------------------ */

export function requestPasswordReset(db: Db, input: unknown): { message: string } {
  const { email } = resetPasswordInputSchema.parse(input);
  const user = one<User>(db, 'SELECT * FROM users WHERE email = ?', email.toLowerCase());
  if (user) {
    const token = newToken();
    tx(db, () => {
      run(db, 'DELETE FROM password_resets WHERE expires_at <= ?', new Date().toISOString());
      run(
        db,
        'INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
        fingerprint(token),
        user.id,
        inFuture(RESET_MS),
      );
      queueEmail(db, user.email, 'Choose a new Veraah password', [
        'Someone, probably you, asked to change the password of your Veraah account. This link works once, for an hour:',
        // After "#", so the token never reaches a server's log.
        { link: `/account/reset/#${token}` },
        'If it wasn’t you, ignore this email; nothing has changed.',
      ]);
    });
  }
  // The same words either way, so nobody can find out who has an account.
  return { message: `If an account exists for ${email}, a reset link is on its way.` };
}

const resetSchema = z.object({ token: z.string().min(1).max(100), password });

export async function resetPassword(db: Db, input: unknown): Promise<{ message: string }> {
  const { token, password } = resetSchema.parse(input);
  const hash = await hashPassword(password);
  tx(db, () => {
    const reset = one<{ user_id: number }>(
      db,
      'SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > ?',
      fingerprint(token),
      new Date().toISOString(),
    );
    if (!reset) {
      throw new HttpError(
        400,
        'This link has expired or was already used. Please ask for a new one.',
      );
    }
    setPassword(db, reset.user_id, hash);
  });
  return { message: 'Your password is changed. You can sign in with it now.' };
}

/** Also signs the account out everywhere: whoever knew the old password is out. */
function setPassword(db: Db, userId: number, hash: string): void {
  run(db, 'UPDATE users SET password_hash = ? WHERE id = ?', hash, userId);
  run(db, 'DELETE FROM sessions WHERE user_id = ?', userId);
  run(db, 'DELETE FROM password_resets WHERE user_id = ?', userId);
}

/* The admin ---------------------------------------------------------------------------------- */

export const hasAdmin = (db: Db) =>
  one(db, "SELECT 1 FROM users WHERE role = 'admin'") !== undefined;

/** Makes this email an admin with this password, whether or not it already has an account. */
export async function setAdmin(db: Db, email: string, password: string): Promise<void> {
  const hash = await hashPassword(password);
  tx(db, () => {
    // Someone may have signed up with this email first, so their password must not become an admin's.
    const { id } = one<{ id: number }>(
      db,
      `INSERT INTO users (email, name, password_hash, role, created_at) VALUES (?, 'Veraah', ?, 'admin', ?)
       ON CONFLICT (email) DO UPDATE SET role = 'admin' RETURNING id`,
      email.toLowerCase(),
      hash,
      new Date().toISOString(),
    )!;
    setPassword(db, id, hash);
  });
}

/* The saved profile -------------------------------------------------------------------------- */

export function getProfile(db: Db, user: User): SavedProfile | null {
  const row = one<{ profile: string | null }>(
    db,
    'SELECT profile FROM users WHERE id = ?',
    user.id,
  );
  return row?.profile ? JSON.parse(row.profile) : null;
}

const profileSchema = savedProfileSchema.extend({
  addresses: savedProfileSchema.shape.addresses.max(20, 'Keep up to 20 addresses'),
});

export function saveProfile(db: Db, user: User, input: unknown): SavedProfile {
  const profile = profileSchema.parse(input);
  run(db, 'UPDATE users SET profile = ? WHERE id = ?', JSON.stringify(profile), user.id);
  return profile;
}
