/** The shop's settings: fees, delivery times, time limits and contact details. */
import { z } from 'zod';
import { optionalMobile, settingsSchema, type Settings } from '@/lib/schemas';
import { one, run, type Db } from './db.ts';

export const getSettings = (db: Db): Settings =>
  settingsSchema.parse(
    JSON.parse(one<{ data: string }>(db, 'SELECT data FROM settings WHERE id = 1')!.data),
  );

export function saveSettings(db: Db, input: unknown): Settings {
  const settings = settingsSchema.parse(input);
  run(
    db,
    'INSERT INTO settings (id, data) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data',
    JSON.stringify(settings),
  );
  return settings;
}

/** Where the owner gets the shop's news, on their own number. It isn't in the settings: those are public. */
export const ownerPhone = (db: Db) => ({
  phone: one<{ phone: string }>(db, 'SELECT phone FROM owner_phone')?.phone ?? '',
});

const ownerPhoneSchema = z.object({ phone: optionalMobile });

export function saveOwnerPhone(db: Db, input: unknown) {
  const { phone = '' } = ownerPhoneSchema.parse(input);
  run(
    db,
    'INSERT INTO owner_phone (id, phone) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET phone = excluded.phone',
    phone,
  );
  return ownerPhone(db);
}
