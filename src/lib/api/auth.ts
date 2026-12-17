/**
 * Mock sign-in. Nothing is checked against a server and passwords are never stored: any email with
 * a password of eight or more characters signs in. A real backend replaces these functions.
 */
import { nameFromEmail } from '@/lib/account';
import {
  resetPasswordInputSchema,
  signInInputSchema,
  signUpInputSchema,
  type AuthUser,
  type SignInInput,
  type SignUpInput,
} from '@/lib/schemas';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function signIn(input: SignInInput): Promise<AuthUser> {
  const parsed = signInInputSchema.parse(input);
  await wait(400);
  const email = parsed.email.trim().toLowerCase();
  return { email, name: nameFromEmail(email) };
}

export async function signUp(input: SignUpInput): Promise<AuthUser> {
  const parsed = signUpInputSchema.parse(input);
  await wait(400);
  return { email: parsed.email.trim().toLowerCase(), name: parsed.name };
}

export async function requestPasswordReset(email: string): Promise<{ message: string }> {
  const parsed = resetPasswordInputSchema.parse({ email });
  await wait(400);
  return { message: `If an account exists for ${parsed.email}, a reset link is on its way.` };
}
