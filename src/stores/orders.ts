/** The order just placed, read by the confirmation page. Mock data only. */
import { orderSchema } from '@/lib/schemas';
import { STORAGE_KEYS } from '@/lib/storage';
import { persistedAtom } from './persist';

export const lastOrderStore = persistedAtom(STORAGE_KEYS.lastOrder, orderSchema.nullable(), null);
