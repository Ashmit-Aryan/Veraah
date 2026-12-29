/** What the owner writes and shows: Journal posts, the lookbook, the Instagram tiles on Home and the size guide. */
import { z } from 'zod';
import { toIsoDate } from '@/lib/format';
import { postTextProblem, withPhotoAlts } from '@/lib/post-text';
import { findProduct } from '@/lib/product-options';
import {
  instagramTileSchema,
  lookSchema,
  sizeChartSchema,
  type AdminPost,
  type InstagramTile,
  type Look,
  type Post,
  type SizeChart,
} from '@/lib/schemas';
import { findChart, FIRST_SIZE_CHARTS } from '@/lib/sizing';
import { addressIn, allProducts, altOr, photoSchema, shopProducts } from './catalogue.ts';
import { all, one, run, tx, type Db } from './db.ts';
import { fieldError, HttpError } from './http.ts';

/* Journal ------------------------------------------------------------------------------------ */

const postInputSchema = z
  .object({
    title: z.string().trim().min(2, 'Enter a title').max(100, 'Keep it to 100 characters'),
    text: z.string().trim().max(30_000, 'This is too long for one post'),
    cover: photoSchema.nullable(),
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
  const { title } = postInputSchema.parse(input);
  return tx(db, () => {
    const slug = addressIn(db, 'posts', title);
    run(db, "INSERT INTO posts (slug, data) VALUES (?, '{}')", slug);
    return writePost(db, slug, null, input, now);
  });
}

/** Once published, its address and its first date stay, also under a new title: links point at it. */
export const updatePost = (db: Db, slug: string, input: unknown, now = new Date()) =>
  tx(db, () => writePost(db, slug, postBySlug(db, slug), input, now));

function writePost(db: Db, address: string, before: AdminPost | null, input: unknown, now: Date) {
  const { cover, text, ...form } = postInputSchema.parse(input);
  const date = before?.publishedAt;
  const publishedAt = date ?? (form.status === 'published' ? toIsoDate(now) : null);
  const post: AdminPost = {
    ...form,
    text: withPhotoAlts(text, form.title),
    cover: cover && { ...cover, alt: altOr(cover.alt, before?.title, form.title) },
    slug: date ? address : addressIn(db, 'posts', form.title, address),
    publishedAt,
    updatedAt: now.toISOString(),
  };
  run(
    db,
    'UPDATE posts SET slug = ?, published_at = ?, data = ? WHERE slug = ?',
    post.slug,
    publishedAt,
    JSON.stringify(post),
    address,
  );
  return post;
}

export function deletePost(db: Db, slug: string) {
  if (!run(db, 'DELETE FROM posts WHERE slug = ?', slug)) throw new HttpError(404, 'No such post.');
  return { ok: true };
}

/* Lookbook and Instagram --------------------------------------------------------------------- */

/** Each list is saved whole, in the order the owner gave it. */
type ListName = 'lookbook' | 'instagram' | 'size-charts';

/** `first` is what a list holds until it is saved for the first time. */
function readList<T>(db: Db, name: ListName, first: T[] = []): T[] {
  const saved = one<{ data: string }>(db, 'SELECT data FROM lists WHERE name = ?', name);
  return saved ? (JSON.parse(saved.data) as T[]) : first;
}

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
const tilesInputSchema = z
  .array(
    instagramTileSchema.extend({
      photo,
      alt: z.string().trim().max(200, 'Keep it to 200 characters'),
    }),
  )
  .max(6, 'Home has room for 6');
export const saveInstagramTiles = (db: Db, input: unknown) =>
  saveList(
    db,
    'instagram',
    tilesInputSchema.parse(input).map((tile, i) => ({
      ...tile,
      // One letter says nothing, and the shop refuses it.
      alt: tile.alt.length > 1 ? tile.alt : `Veraah press-on nails on Instagram, photo ${i + 1}`,
    })),
  );

/* Size guide --------------------------------------------------------------------------------- */

export const allSizeCharts = (db: Db) => readList<SizeChart>(db, 'size-charts', FIRST_SIZE_CHARTS);

export function saveSizeCharts(db: Db, input: unknown): SizeChart[] {
  const charts = z
    .array(sizeChartSchema)
    .min(1, 'Keep at least one chart')
    .max(60, 'Keep it to 60 charts')
    .parse(input);
  charts.forEach((chart, i) => {
    if (findChart(charts, chart.shape, chart.length) !== chart) {
      throw fieldError(`${i}.shape`, 'There is already a chart for this shape and length');
    }
  });
  return saveList(db, 'size-charts', charts);
}
