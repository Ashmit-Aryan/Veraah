/** Demo admin edits (milestone i), saved in this browser. See src/lib/admin.ts. */
import { adminStateSchema, emptyAdminState, type AdminState } from '@/lib/admin';
import { STORAGE_KEYS } from '@/lib/storage';
import { persistedAtom } from './persist';

export const adminStore = persistedAtom(STORAGE_KEYS.admin, adminStateSchema, emptyAdminState);

export const updateAdmin = (change: (state: AdminState) => AdminState): void =>
  adminStore.set(change(adminStore.get()));
