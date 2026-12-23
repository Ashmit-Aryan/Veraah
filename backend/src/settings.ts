/** The shop's settings: fees, delivery and return windows, tax and contact details. */
import { settingsSchema, type Settings } from '@/lib/schemas';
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
