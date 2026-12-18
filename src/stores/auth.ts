/**
 * Who is signed in (mock). Persisted, so a refresh keeps you signed in. Only the signed-in
 * shopper's name and email are kept, never the password, and signing out removes them, so a
 * shared device keeps no trace of who used it.
 */
import { z } from 'zod';
import { authUserSchema, type AuthUser } from '@/lib/schemas';
import { STORAGE_KEYS } from '@/lib/storage';
import { persistedAtom } from './persist';

const authStateSchema = z.object({ user: authUserSchema.nullable() });

export const authStore = persistedAtom(STORAGE_KEYS.auth, authStateSchema, { user: null });

export function startSession(user: AuthUser): void {
  authStore.set({ user });
}

export function endSession(): void {
  authStore.set({ user: null });
}
