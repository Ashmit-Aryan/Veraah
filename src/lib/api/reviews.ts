/** Reviews and rating summaries. Every rating on the site is computed from these records. */
import { z } from 'zod';
import { reviewSchema, type Review } from '@/lib/schemas';
import { request } from './http';

export type { Review };

export interface ReviewSummary {
  average: number;
  count: number;
  /** Count per star rating, 5 down to 1. */
  distribution: { stars: number; count: number }[];
}

/** Published reviews, newest first; the backend leaves out the rest. */
export async function getReviews(productSlug?: string): Promise<Review[]> {
  const query = productSlug ? `?product=${encodeURIComponent(productSlug)}` : '';
  return request(`reviews${query}`, z.array(reviewSchema));
}

export function summarizeReviews(list: Review[]): ReviewSummary {
  const total = list.reduce((sum, review) => sum + review.rating, 0);
  return {
    average: list.length ? Math.round((total / list.length) * 10) / 10 : 0,
    count: list.length,
    distribution: [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: list.filter((review) => review.rating === stars).length,
    })),
  };
}
