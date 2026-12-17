/** Who is signed in (mock). Persisted, so a refresh keeps you signed in; the password is never kept. */
import { z } from 'zod';
import { authUserSchema, type AuthUser } from '@/lib/schemas';
import { STORAGE_KEYS } from '@/lib/storage';
import { persistedAtom } from './persist';

const authStateSchema = z.object({
  user: authUserSchema.nullable(),
  /** Names given at sign-up, by email, so signing in again greets you properly. */
  names: z.record(z.string(), z.string()),
});

export const authStore = persistedAtom(STORAGE_KEYS.auth, authStateSchema, {
  user: null,
  names: {},
});

/** Start a session. `remember` keeps the name for next time (used when creating an account). */
export function startSession(user: AuthUser, remember = false): void {
  const state = authStore.get();
  const names = remember ? { ...state.names, [user.email]: user.name } : state.names;
  authStore.set({ user: { email: user.email, name: names[user.email] ?? user.name }, names });
}

export function endSession(): void {
  authStore.set({ ...authStore.get(), user: null });
}
