/** The shop's settings: fees, delivery times, time limits and contact details. */
import { shopSettingsSchema, type ShopSettings } from '@/lib/schemas';
import { request } from './http';

/** Pages read them from `Astro.locals.settings`, where src/middleware.ts puts them. */
export const getSettings = (): Promise<ShopSettings> => request('settings', shopSettingsSchema);
