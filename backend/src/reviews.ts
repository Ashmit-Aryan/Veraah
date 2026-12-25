/** Product reviews: shoppers send them, the admin publishes, hides and answers them. */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { toIsoDate } from '@/lib/format';
import { reviewInputSchema, reviewSchema, type Review } from '@/lib/schemas';
import { all, one, run, type Db } from './db.ts';
import { fieldError, HttpError, type User } from './http.ts';

export type AdminReview = Review & { reply: string };

interface Row {
  id: string;
  slug: string;
  status: Review['status'];
  reply: string;
  created_at: string;
  data: string;
}

const SELECT = `SELECT r.id, p.slug, r.status, r.reply, r.created_at, r.data
  FROM reviews r JOIN products p ON p.id = r.product_id`;

const toReview = ({ id, slug, status, reply, created_at, data }: Row): AdminReview => ({
  ...JSON.parse(data),
  id,
  productSlug: slug, // from the product, so it follows when the product's address changes
  status,
  reply,
  createdAt: created_at,
});

export const allReviews = (db: Db) =>
  all<Row>(db, `${SELECT} ORDER BY r.created_at DESC, r.rowid DESC`).map(toReview);

export const shopReviews = (db: Db, productSlug?: string | null) =>
  allReviews(db).filter(
    (r) => r.status === 'published' && (!productSlug || r.productSlug === productSlug),
  );

export function insertReview(
  db: Db,
  productId: string,
  review: z.input<typeof reviewSchema>,
): void {
  const { id, status, createdAt, ...data } = reviewSchema.parse(review);
  run(
    db,
    'INSERT INTO reviews (id, product_id, status, created_at, data) VALUES (?, ?, ?, ?, ?)',
    id,
    productId,
    status,
    createdAt,
    JSON.stringify(data),
  );
}

/** A new review waits for the admin. It counts as verified when its writer received that product. */
export function submitReview(db: Db, input: unknown, user: User | null, now = new Date()): void {
  const { productSlug, ...review } = reviewInputSchema.parse(input);
  const product = one<{ id: string }>(
    db,
    "SELECT id FROM products WHERE slug = ? AND status = 'active'",
    productSlug,
  );
  if (!product) throw fieldError('productSlug', 'Choose a set');
  const verified =
    user !== null &&
    all<{ data: string }>(db, 'SELECT data FROM orders WHERE user_id = ?', user.id).some(
      ({ data }) => {
        const order = JSON.parse(data);
        return (
          order.status === 'delivered' &&
          order.items.some((item: { variantId?: string; bundleItems?: string[] }) =>
            [item.variantId, ...(item.bundleItems ?? [])].some((id) =>
              id?.startsWith(`${product.id}:`),
            ),
          )
        );
      },
    );
  insertReview(db, product.id, {
    ...review,
    id: `rev-${randomUUID()}`,
    productSlug,
    verified,
    status: 'pending',
    createdAt: toIsoDate(now),
  });
}

export function deleteReview(db: Db, id: string) {
  if (run(db, 'DELETE FROM reviews WHERE id = ?', id) === 0) {
    throw new HttpError(404, 'No such review.');
  }
  return { ok: true };
}

const patchSchema = z.object({
  status: reviewSchema.shape.status.unwrap().optional(),
  reply: z.string().trim().max(600, 'Keep it to 600 characters').optional(),
});

export function patchReview(db: Db, id: string, input: unknown): AdminReview {
  const { status, reply } = patchSchema.parse(input);
  run(
    db,
    'UPDATE reviews SET status = coalesce(?, status), reply = coalesce(?, reply) WHERE id = ?',
    status ?? null,
    reply ?? null,
    id,
  );
  const row = one<Row>(db, `${SELECT} WHERE r.id = ?`, id);
  if (!row) throw new HttpError(404, 'No such review.');
  return toReview(row);
}
