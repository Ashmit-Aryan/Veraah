/** What the owner writes and shows: Journal posts, the lookbook and the Instagram tiles on Home. */
import { z } from 'zod';
import { slugOf } from '@/lib/admin';
import { toIsoDate } from '@/lib/format';
import { postTextProblem } from '@/lib/post-text';
import { findProduct } from '@/lib/product-options';
import {
  instagramTileSchema,
  lookSchema,
  type AdminPost,
  type InstagramTile,
  type Look,
  type Post,
} from '@/lib/schemas';
import { allProducts, photoSchema, shopProducts } from './catalogue.ts';
import { all, one, run, tx, type Db } from './db.ts';
import { fieldError, HttpError } from './http.ts';

/* Journal ------------------------------------------------------------------------------------ */

const postInputSchema = z
  .object({
    title: z.string().trim().min(2, 'Enter a title').max(100, 'Keep it to 100 characters'),
    text: z.string().trim().max(30_000, 'This is too long for one post'),
    cover: photoSchema
      .extend({ alt: z.string().trim().min(1, 'Say what the photo shows') })
      .nullable(),
    products: z.array(z.string()).max(8, 'Choose up to 8 products'),
    status: z.enum(['draft', 'published']),
  })
  .superRefine(({ text, cover, status }, context) => {
    const problem = postTextProblem(text);
    if (problem) context.addIssue({ code: 'custom', path: ['text'], message: problem });
    if (status === 'draft') return;
    if (!text) {
      context.addIssue({ code: 'custom', path: ['text'], message: 'Write the post first' });
    }
    if (!cover) {
      const message = 'Add a cover photo before you publish';
      context.addIssue({ code: 'custom', path: ['cover'], message });
    }
  });

/** Every post, drafts too: the ones never published first, then the newest. */
export const allPosts = (db: Db) =>
  all<{ data: string }>(
    db,
    'SELECT data FROM posts ORDER BY published_at IS NOT NULL, published_at DESC, id DESC',
  ).map((row) => JSON.parse(row.data) as AdminPost);

export const shopPosts = (db: Db) =>
  allPosts(db).flatMap(({ status, ...post }) => (status === 'published' ? [post as Post] : []));

export const hasPosts = (db: Db) =>
  Boolean(one(db, "SELECT 1 FROM posts WHERE json_extract(data, '$.status') = 'published'"));

const postBySlug = (db: Db, slug: string) => {
  const post = allPosts(db).find((p) => p.slug === slug);
  if (!post) throw new HttpError(404, 'No such post.');
  return post;
};

export function createPost(db: Db, input: unknown, now = new Date()): AdminPost {
  const slug = slugOf(postInputSchema.parse(input).title);
  if (!slug) throw fieldError('title', 'Use some English letters: they make its web address');
  return tx(db, () => {
    if (one(db, 'SELECT 1 FROM posts WHERE slug = ?', slug)) {
      throw fieldError('title', 'Another post has this title', 409);
    }
    run(db, "INSERT INTO posts (slug, data) VALUES (?, '{}')", slug);
    return writePost(db, slug, null, input, now);
  });
}

/** Its address and its first date stay, also under a new title: links already point at it. */
export const updatePost = (db: Db, slug: string, input: unknown, now = new Date()) =>
  tx(db, () => writePost(db, slug, postBySlug(db, slug).publishedAt, input, now));

function writePost(db: Db, slug: string, date: string | null, input: unknown, now: Date) {
  const form = postInputSchema.parse(input);
  const publishedAt = date ?? (form.status === 'published' ? toIsoDate(now) : null);
  const post: AdminPost = { ...form, slug, publishedAt };
  run(
    db,
    'UPDATE posts SET published_at = ?, data = ? WHERE slug = ?',
    publishedAt,
    JSON.stringify(post),
    slug,
  );
  return post;
}

export function deletePost(db: Db, slug: string) {
  if (!run(db, 'DELETE FROM posts WHERE slug = ?', slug)) throw new HttpError(404, 'No such post.');
  return { ok: true };
}

/* Lookbook and Instagram --------------------------------------------------------------------- */

/** Each list is saved whole, in the order the owner gave it. */
type ListName = 'lookbook' | 'instagram';

const readList = <T>(db: Db, name: ListName) =>
  JSON.parse(
    one<{ data: string }>(db, 'SELECT data FROM lists WHERE name = ?', name)?.data ?? '[]',
  ) as T[];

function saveList<T>(db: Db, name: ListName, list: T[]): T[] {
  run(
    db,
    'INSERT INTO lists (name, data) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET data = excluded.data',
    name,
    JSON.stringify(list),
  );
  return list;
}

const photo = photoSchema.shape.src;

export const allLooks = (db: Db) => readList<Look>(db, 'lookbook');
/** A look leaves the page while its set isn't on sale. */
export const shopLooks = (db: Db) => {
  const products = shopProducts(db);
  return allLooks(db).filter((look) => findProduct(products, look.productSlug));
};
export function saveLooks(db: Db, input: unknown): Look[] {
  const looks = z.array(lookSchema.extend({ photo })).max(60, 'Keep it to 60 looks').parse(input);
  const products = allProducts(db);
  looks.forEach((look, i) => {
    if (!findProduct(products, look.productSlug)) {
      throw fieldError(`${i}.productSlug`, 'Choose the set in the photo');
    }
  });
  return saveList(db, 'lookbook', looks);
}

export const instagramTiles = (db: Db) => readList<InstagramTile>(db, 'instagram');
export const saveInstagramTiles = (db: Db, input: unknown) =>
  saveList(
    db,
    'instagram',
    z.array(instagramTileSchema.extend({ photo })).max(6, 'Home has room for 6').parse(input),
  );
