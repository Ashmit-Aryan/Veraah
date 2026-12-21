/** The shop's settings: fees, delivery and return windows, tax and contact details. */
import { z } from 'zod';
import { one, run, type Db } from './db.ts';

const rupees = z.number().int('Whole rupees only').nonnegative('Enter 0 or more').max(100_000);
const wholeNumber = z.number().int('Whole numbers only').positive('Enter 1 or more').max(1000);
const text = z.string().trim().min(1, 'Enter this').max(200);
const days = z
  .object({ min: wholeNumber, max: wholeNumber })
  .refine((d) => d.max >= d.min, { path: ['max'], message: 'Make this the same or more' });

export const settingsSchema = z.object({
  shipping: z.object({
    freeShippingThreshold: rupees,
    standardFee: rupees,
    expressFee: rupees,
    codFee: rupees,
    dispatchWindowHours: wholeNumber,
    standardEtaDays: days,
    expressEtaDays: days,
    shipsFrom: text,
    courier: text,
  }),
  returns: z.object({
    windowDays: wholeNumber,
    damagedReportWindowHours: wholeNumber,
    waxSealIntact: z.boolean(),
    refundTimeline: text,
    pickupWindowHours: wholeNumber,
  }),
  taxes: z.object({
    gstPercent: z.number().nonnegative('Enter 0 or more').max(100),
    pricesIncludeGst: z.boolean(),
    taxLabel: text,
  }),
  contact: z.object({
    supportEmail: z.email('Enter a valid email address'),
    instagramHandle: text,
    instagramUrl: z.url({ protocol: /^https$/, error: 'Enter a full https:// address' }),
  }),
});
export type Settings = z.infer<typeof settingsSchema>;

export const getSettings = (db: Db): Settings =>
  JSON.parse(one<{ data: string }>(db, 'SELECT data FROM settings WHERE id = 1')!.data);

export function saveSettings(db: Db, input: unknown): Settings {
  const settings = settingsSchema.parse(input);
  run(
    db,
    'INSERT INTO settings (id, data) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data',
    JSON.stringify(settings),
  );
  return settings;
}
