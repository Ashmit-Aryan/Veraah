/** Accounts. Signing in sets a cookie that no script can read; the browser sends it by itself. */
import { z } from 'zod';
import { authUserSchema, type SignInInput, type SignUpInput } from '@/lib/schemas';
import { request } from './http';

const messageSchema = z.object({ message: z.string() });

/** Who is signed in, or null. */
export const getMe = async () =>
  (await request('auth/me', z.object({ user: authUserSchema.nullable() }))).user;

export const signIn = (input: SignInInput) =>
  request('auth/sign-in', authUserSchema, { method: 'POST', body: input });

export const signUp = (input: SignUpInput) =>
  request('auth/sign-up', authUserSchema, { method: 'POST', body: input });

/** `sent: false`: no code is needed. */
export const requestPhoneCode = (phone: string) =>
  request('auth/phone-code', z.object({ sent: z.boolean() }), { method: 'POST', body: { phone } });

export const changePhone = (body: { phone: string; code?: string }) =>
  request('account/phone', z.object({ phone: z.string() }), { method: 'POST', body });

export const signOut = () =>
  request('auth/sign-out', z.object({ ok: z.boolean() }), { method: 'POST' });

export const requestPasswordReset = (email: string) =>
  request('auth/forgot-password', messageSchema, { method: 'POST', body: { email } });

/** `token` comes from the link in the email. */
export const resetPassword = (token: string, password: string) =>
  request('auth/reset-password', messageSchema, { method: 'POST', body: { token, password } });
