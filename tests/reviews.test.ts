import { describe, expect, it } from 'vitest';
import { reviews } from '../src/data/reviews';
import { getProduct, getReviews, summarizeReviews, visibleReviews } from '../src/lib/api';
import { parseCustomOrder, type CustomOrderForm } from '../src/lib/custom-order';
import { reviewInputSchema, reviewSchema, type Review } from '../src/lib/schemas';
import { productJsonLd } from '../src/lib/seo';

const review = (over: Partial<Review>): Review =>
  reviewSchema.parse({
    id: 'r',
    productSlug: 'velvet-oxblood',
    author: 'A',
    city: 'Pune',
    rating: 5,
    body: 'Lovely',
    createdAt: '2026-12-01',
    ...over,
  });

describe('reviews', () => {
  it('drops demo reviews once launched, and never shows unpublished ones', () => {
    const list = [
      review({ id: 'demo', demo: true, createdAt: '2026-12-02' }),
      review({ id: 'real' }),
      review({ id: 'pending', status: 'pending' }),
    ];
    expect(visibleReviews(list, false).map((r) => r.id)).toEqual(['demo', 'real']);
    expect(visibleReviews(list, true).map((r) => r.id)).toEqual(['real']);
  });

  it('seeds only demo reviews of real products (preview content, gone at launch)', async () => {
    for (const seed of reviews) {
      expect(reviewSchema.parse(seed).demo).toBe(true);
      const product = (await getProduct(seed.productSlug))!;
      expect(product.category).toBe('sets');
      expect(product.shapes).toContain(seed.shape);
      expect(product.lengths).toContain(seed.length);
      expect(product.sizeSets).toContain(seed.sizeSet);
    }
    expect(await getReviews()).toHaveLength(reviews.length); // tests run in preview mode
  });

  it('summarises ratings, and an empty list claims nothing', () => {
    expect(summarizeReviews([])).toEqual({
      average: 0,
      count: 0,
      distribution: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: 0 })),
    });
    const summary = summarizeReviews([
      review({ rating: 5 }),
      review({ rating: 4 }),
      review({ rating: 4 }),
    ]);
    expect(summary.average).toBe(4.3);
    expect(summary.distribution[1]).toEqual({ stars: 4, count: 2 });
  });

  it('gives search engines a rating only when there are reviews', async () => {
    const product = (await getProduct('velvet-oxblood'))!;
    const site = new URL('https://veraah.in');
    expect(productJsonLd(product, site, { average: 4.5, count: 2 })).toMatchObject({
      aggregateRating: { ratingValue: 4.5, reviewCount: 2 },
    });
    expect(productJsonLd(product, site, summarizeReviews([]))).not.toHaveProperty(
      'aggregateRating',
    );
    expect(productJsonLd(product, site)).not.toHaveProperty('aggregateRating');
  });

  it('asks for a rating in words a shopper understands', () => {
    const result = reviewInputSchema.safeParse({
      productSlug: 'velvet-oxblood',
      author: 'Ana',
      city: 'Pune',
      body: 'Wore them for a week.',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Choose a rating');
  });
});

describe('custom order form', () => {
  const form: CustomOrderForm = {
    measurements: 'Size M, thumbs L',
    designNotes: 'Oxblood with gold leaf for my sangeet',
    budget: '₹2,500–₹3,500',
    eventDate: '',
    name: 'Ana Rao',
    email: 'ana@example.com',
    whatsapp: '',
  };
  const now = new Date('2026-12-24T20:00:00Z'); // already 25 December in India

  it('accepts empty optional fields and tidies a WhatsApp number', () => {
    const empty = parseCustomOrder(form, now);
    expect(empty.ok && empty.data).toMatchObject({ eventDate: undefined, whatsapp: undefined });
    const withPhone = parseCustomOrder({ ...form, whatsapp: '+91 98765 43210' }, now);
    expect(withPhone.ok && withPhone.data.whatsapp).toBe('9876543210');
  });

  it('rejects a past event date (in India), a bad number and a missing budget', () => {
    const result = parseCustomOrder(
      { ...form, eventDate: '2026-12-24', whatsapp: '12345', budget: '' },
      now,
    );
    expect(!result.ok && result.errors).toEqual({
      eventDate: 'Choose today or a later date',
      whatsapp: 'Enter a valid 10-digit Indian mobile number',
      budget: 'Choose a budget',
    });
    expect(parseCustomOrder({ ...form, eventDate: '2026-12-25' }, now).ok).toBe(true);
  });
});
