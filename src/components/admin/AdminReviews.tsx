/**
 * Admin reviews (PLAN C-46): filter by status, rating and product; publish, hide or reply. A review
 * a shopper sends waits here, and shows in the shop only while it is published.
 */
import { useState } from 'react';
import {
  deleteReview,
  getAdminProducts,
  getAdminReviews,
  patchReview,
  type AdminReview,
} from '@/lib/api';
import { filterReviews } from '@/lib/admin';
import { formatDate } from '@/lib/format';
import { useLoad } from '../islands/useLoad';
import AdminGate from './AdminGate';
import { AdminSkeleton } from './AdminSkeleton';
import DeleteButton from './DeleteButton';
import { card, Loaded } from './parts';
import { useSave } from './useSave';

const STATUSES = ['all', 'pending', 'published', 'hidden'] as const;
const LABELS = { all: 'All', pending: 'Waiting', published: 'Published', hidden: 'Hidden' };

export default function AdminReviews() {
  return (
    <AdminGate loading="list">
      <Reviews />
    </AdminGate>
  );
}

function Reviews() {
  const loaded = useLoad('reviews', () => Promise.all([getAdminReviews(), getAdminProducts()]));
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('pending');
  const [rating, setRating] = useState(0);
  const [product, setProduct] = useState('');

  return (
    <Loaded from={loaded} shapes={<AdminSkeleton kind="list" />}>
      {([list, products]) => {
        const nameOf = (slug: string) => products.find((p) => p.slug === slug)?.name ?? slug;
        const shown = filterReviews(list, { status, rating, product });
        return (
          <div className="flex flex-col gap-md">
            <div className="flex flex-wrap gap-xs" role="group" aria-label="Review status">
              {STATUSES.map((value) => (
                <button
                  key={value}
                  type="button"
                  className="chip"
                  aria-pressed={status === value}
                  onClick={() => setStatus(value)}
                >
                  {LABELS[value]} ({filterReviews(list, { status: value }).length})
                </button>
              ))}
            </div>
            <div className="grid gap-sm sm:grid-cols-2 lg:max-w-[40rem]">
              <div>
                <label htmlFor="reviews-rating" className="field-label">
                  Rating
                </label>
                <select
                  id="reviews-rating"
                  className="field-input"
                  value={rating}
                  onChange={(event) => setRating(Number(event.target.value))}
                >
                  <option value={0}>Any rating</option>
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'star' : 'stars'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="reviews-product" className="field-label">
                  Product
                </label>
                <select
                  id="reviews-product"
                  className="field-input"
                  value={product}
                  onChange={(event) => setProduct(event.target.value)}
                >
                  <option value="">All products</option>
                  {products.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p role="status" className="font-body text-small text-charcoal-muted">
              {shown.length} {shown.length === 1 ? 'review' : 'reviews'}
            </p>
            <ul className="grid gap-md lg:grid-cols-2">
              {shown.map((review) => (
                <li key={review.id}>
                  <ReviewCard
                    review={review}
                    productName={nameOf(review.productSlug)}
                    onSaved={loaded.reload}
                  />
                </li>
              ))}
            </ul>
          </div>
        );
      }}
    </Loaded>
  );
}

function ReviewCard({
  review,
  productName,
  onSaved,
}: {
  review: AdminReview;
  productName: string;
  onSaved: () => void;
}) {
  const { save: send, saving } = useSave();
  const [reply, setReply] = useState(review.reply);
  const save = async (edit: Parameters<typeof patchReview>[1], message: string) => {
    if (!(await send(() => patchReview(review.id, edit), message))) onSaved();
  };
  const replyId = `reply-${review.id}`;
  return (
    <article
      className={`${card} flex h-full flex-col gap-sm`}
      aria-labelledby={`${review.id}-title`}
    >
      <div className="flex flex-wrap items-start justify-between gap-sm">
        <h2 id={`${review.id}-title`} className="font-body text-body font-medium text-burgundy">
          {review.author}, {review.city} on {productName}
        </h2>
        <span
          className={`badge ${review.status === 'published' ? 'badge-success' : review.status === 'hidden' ? 'badge-error' : 'badge-new'}`}
        >
          {LABELS[review.status]}
        </span>
      </div>
      <p className="font-body text-small text-charcoal-muted">
        <span aria-hidden="true" className="text-champagne-gold">
          {'★'.repeat(review.rating)}
          {'☆'.repeat(5 - review.rating)}
        </span>
        <span className="sr-only">{review.rating} out of 5 stars</span> ·{' '}
        {formatDate(review.createdAt)}
        {review.verified && ' · Verified buyer'}
      </p>
      {review.title && <p className="font-body text-body font-medium">{review.title}</p>}
      <p className="font-body text-body">{review.body}</p>
      <div>
        <label htmlFor={replyId} className="field-label">
          Reply from Veraah (shown under the review)
        </label>
        <textarea
          id={replyId}
          rows={2}
          maxLength={600}
          className="field-input"
          value={reply}
          onChange={(event) => setReply(event.target.value)}
        />
      </div>
      <div className="mt-auto flex flex-wrap gap-sm">
        {review.status !== 'published' && (
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={() =>
              void save({ status: 'published', reply }, `Published ${review.author}'s review`)
            }
          >
            Publish
          </button>
        )}
        {review.status !== 'hidden' && (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={saving}
            onClick={() => void save({ status: 'hidden' }, `Hid ${review.author}'s review`)}
          >
            Hide
          </button>
        )}
        <button
          type="button"
          className="btn btn-text"
          disabled={saving}
          onClick={() => void save({ reply }, 'Reply saved')}
        >
          Save reply
        </button>
        <DeleteButton
          name={`${review.author}'s review`}
          action={() => deleteReview(review.id)}
          onDeleted={onSaved}
        >
          For when its writer asks. To only take it off the shop, use Hide.
        </DeleteButton>
      </div>
    </article>
  );
}
