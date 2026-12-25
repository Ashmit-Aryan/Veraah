/** Photos the admin uploads, and the signature. They live in the database, so a backup of it has them too. */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { one, run, type Db } from './db.ts';
import { fieldError, HttpError } from './http.ts';

/** The admin page makes every photo a JPG of a few hundred KB, so this is far more than it needs. */
export const PHOTO_BODY_LIMIT = 3_000_000;

const uploadSchema = z.object({ jpeg: z.base64('Choose a photo') });

export function jpegIn(input: unknown): Buffer {
  const bytes = Buffer.from(uploadSchema.parse(input).jpeg, 'base64');
  if (!bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
    throw fieldError('jpeg', 'That is not a JPG photo');
  }
  return bytes;
}

/**
 * Keeps the photo and gives its address in the shop (src/pages/photos/[id].jpg.ts). The address comes
 * from the picture itself, so the same photo twice is kept once, and an address never changes picture.
 * shortcut: photos no page uses any more stay, as old orders show them; clean up when the file grows.
 */
export function savePhoto(db: Db, input: unknown): { src: string } {
  const bytes = jpegIn(input);
  const id = createHash('sha256').update(bytes).digest('hex').slice(0, 32);
  run(db, 'INSERT OR IGNORE INTO photos (id, jpeg) VALUES (?, ?)', id, bytes);
  return { src: `/photos/${id}.jpg` };
}

export function photoBytes(db: Db, id: string): Uint8Array {
  const photo = one<{ jpeg: Uint8Array }>(db, 'SELECT jpeg FROM photos WHERE id = ?', id);
  if (!photo) throw new HttpError(404, 'Not found.');
  return photo.jpeg;
}

export const dataUrl = (jpeg: Uint8Array) =>
  `data:image/jpeg;base64,${Buffer.from(jpeg).toString('base64')}`;

/** The owner's signature, only for the admin and on bills. Null until it is uploaded. */
export function getSignature(db: Db): { signature: string | null } {
  const row = one<{ jpeg: Uint8Array }>(db, 'SELECT jpeg FROM signature WHERE id = 1');
  return { signature: row ? dataUrl(row.jpeg) : null };
}

export function saveSignature(db: Db, input: unknown) {
  run(db, 'INSERT OR REPLACE INTO signature (id, jpeg) VALUES (1, ?)', jpegIn(input));
  return { ok: true };
}

export function deleteSignature(db: Db) {
  run(db, 'DELETE FROM signature');
  return { ok: true };
}
