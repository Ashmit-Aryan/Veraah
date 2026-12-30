/**
 * Photos the admin uploads, and the signature. They live in the database, so a backup of it has them
 * too. The columns named "jpeg" hold WebP.
 */
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { one, run, type Db } from './db.ts';
import { fieldError, HttpError } from './http.ts';

/** The admin page makes every photo a JPG of a few hundred KB, so this is far more than it needs. */
export const PHOTO_BODY_LIMIT = 3_000_000;

const uploadSchema = z.object({ jpeg: z.base64('Choose a photo') });

/** More than the browser ever sends (1200 x 1200): a small file can unpack to something huge. */
const MOST_PIXELS = 4_000_000;

/** The uploaded JPG as a WebP, about half the size. Done here because iPhones can't make one. */
export async function webpIn(input: unknown): Promise<Buffer> {
  const bytes = Buffer.from(uploadSchema.parse(input).jpeg, 'base64');
  if (!bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
    throw fieldError('jpeg', 'That is not a JPG photo');
  }
  try {
    return await sharp(bytes, { limitInputPixels: MOST_PIXELS })
      .webp({ quality: 80, smartSubsample: true }) // keeps the edges of deep reds sharp
      .toBuffer();
  } catch {
    throw fieldError('jpeg', 'That photo can’t be read. Choose another one');
  }
}

/**
 * Keeps the photo and gives its address in the shop (src/pages/photos/[id].webp.ts). The address comes
 * from the picture itself, so the same photo twice is kept once, and an address never changes picture.
 * shortcut: photos no page uses any more stay, as old orders show them; clean up when the file grows.
 */
export async function savePhoto(db: Db, input: unknown): Promise<{ src: string }> {
  return { src: keepPhoto(db, await webpIn(input)) };
}

/** Keeps a WebP and gives its address. */
export function keepPhoto(db: Db, bytes: Buffer): string {
  const id = createHash('sha256').update(bytes).digest('hex').slice(0, 32);
  run(db, 'INSERT OR IGNORE INTO photos (id, jpeg) VALUES (?, ?)', id, bytes);
  return `/photos/${id}.webp`;
}

export function photoBytes(db: Db, id: string): Uint8Array {
  const photo = one<{ jpeg: Uint8Array }>(db, 'SELECT jpeg FROM photos WHERE id = ?', id);
  if (!photo) throw new HttpError(404, 'Not found.');
  return photo.jpeg;
}

export const dataUrl = (webp: Uint8Array) =>
  `data:image/webp;base64,${Buffer.from(webp).toString('base64')}`;

/** The owner's signature, only for the admin and on bills. Null until it is uploaded. */
export function getSignature(db: Db): { signature: string | null } {
  const row = one<{ jpeg: Uint8Array }>(db, 'SELECT jpeg FROM signature WHERE id = 1');
  return { signature: row ? dataUrl(row.jpeg) : null };
}

export async function saveSignature(db: Db, input: unknown) {
  run(db, 'INSERT OR REPLACE INTO signature (id, jpeg) VALUES (1, ?)', await webpIn(input));
  return { ok: true };
}

export function deleteSignature(db: Db) {
  run(db, 'DELETE FROM signature');
  return { ok: true };
}
