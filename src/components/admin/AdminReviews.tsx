/**
 * Admin reviews (PLAN C-46): filter by status, rating and product; publish, hide or reply.
 * shortcut: moderation is saved in this browser and does not change the shop's reviews, which
 * come from src/data/reviews.ts; the shop's review form stores nothing until a backend exists.
 */
import { useState } from 'react';
import { useStore } from '@nanostores/react';
import { filterReviews, reviewView, type AdminReview } from '@/lib/admin';
import { formatDate } from '@/lib/format';
import type { Review } from '@/lib/schemas';
import { adminStore, updateAdmin } from '@/stores/admin';
import { showToast } from '@/stores/ui';
import AdminGate from './AdminGate';
import { card } from './parts';

const STATUSES = ['all', 'pending', 'published', 'hidden'] as const;
const LABELS = { all: 'All', pending: 'Waiting', published: 'Published', hidden: 'Hidden' };

export default function AdminReviews({
  reviews,
  products,
}: {
  reviews: Review[];
  products: { slug: string; name: string }[];
}) {
  const state = useStore(adminStore);
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('pending');
  const [rating, setRating] = useState(0);
  const [product, setProduct] = useState('');
  const nameOf = (slug: string) => products.find((p) => p.slug === slug)?.name ?? slug;

  return (
    <AdminGate>
      {() => {
        const list = reviews.map((r) => reviewView(r, state));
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
                  <ReviewCard review={review} productName={nameOf(review.productSlug)} />
                </li>
              ))}
            </ul>
          </div>
        );
      }}
    </AdminGate>
  );
}

function ReviewCard({ review, productName }: { review: AdminReview; productName: string }) {
  const [reply, setReply] = useState(review.reply);
  const save = (edit: { status?: Review['status']; reply?: string }, message: string) => {
    updateAdmin((s) => ({
      ...s,
      reviews: { ...s.reviews, [review.id]: { ...s.reviews[review.id], ...edit } },
    }));
    showToast(message, 'success');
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
          Reply from Veraah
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
            onClick={() => save({ status: 'published' }, `Published ${review.author}'s review`)}
          >
            Publish
          </button>
        )}
        {review.status !== 'hidden' && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => save({ status: 'hidden' }, `Hid ${review.author}'s review`)}
          >
            Hide
          </button>
        )}
        <button
          type="button"
          className="btn btn-text"
          onClick={() => save({ reply: reply.trim() }, 'Reply saved')}
        >
          Save reply
        </button>
      </div>
    </article>
  );
}
