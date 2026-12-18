/** Reviews and rating summaries. Every rating on the site is computed from these records. */
import { reviews } from '@/data/reviews';
import { allowIndexing } from '@/lib/config';
import { reviewInputSchema, type Review, type ReviewInput } from '@/lib/schemas';

export type { Review };

export interface ReviewSummary {
  average: number;
  count: number;
  /** Count per star rating, 5 down to 1. */
  distribution: { stars: number; count: number }[];
}

/**
 * Published reviews, newest first. Once launched, seeded demo reviews are dropped.
 * shortcut: "launched" means indexing is on; a soft launch with indexing off would still show the
 * demo reviews, so turn indexing on (or delete src/data/reviews.ts) before real shoppers arrive.
 */
export function visibleReviews(all: Review[], launched: boolean): Review[] {
  return all
    .filter((review) => review.status === 'published' && !(launched && review.demo))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getReviews(productSlug?: string): Promise<Review[]> {
  const list = visibleReviews(reviews, allowIndexing);
  return productSlug ? list.filter((review) => review.productSlug === productSlug) : list;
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

/** Mock: nothing is stored. A real backend would queue the review for moderation. */
export async function submitReview(input: ReviewInput): Promise<{ ok: true; message: string }> {
  const parsed = reviewInputSchema.parse(input);
  await new Promise((resolve) => setTimeout(resolve, 400));
  return {
    ok: true,
    message: `Thank you, ${parsed.author.split(' ')[0]}. We read every review before it appears here.`,
  };
}
