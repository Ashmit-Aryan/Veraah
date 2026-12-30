import { describe, expect, it } from 'vitest';
import { reviews } from '../src/data/reviews';
import { getProduct, getReviews, summarizeReviews } from '../src/lib/api';
import {
  budgetLabel,
  customLabel,
  customSteps,
  parseCustomOrder,
  type CustomOrderForm,
} from '../src/lib/custom-order';
import type { CustomOrder } from '../src/lib/schemas';
import {
  customOrderInputSchema,
  reviewInputSchema,
  reviewSchema,
  type Review,
} from '../src/lib/schemas';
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
  it('seeds only demo reviews of real products', async () => {
    for (const seed of reviews) {
      expect(reviewSchema.parse(seed).demo).toBe(true);
      const product = (await getProduct(seed.productSlug))!;
      expect(product.category).toBe('sets');
      expect(product.shapes).toContain(seed.shape);
      expect(product.lengths).toContain(seed.length);
      expect(product.sizeSets).toContain(seed.sizeSet);
    }
    expect(await getReviews()).toHaveLength(reviews.length);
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
    budget: '2500',
    eventDate: '',
    name: 'Ana Rao',
    email: 'ana@example.com',
    whatsapp: '+91 98765 43210',
  };
  const now = new Date('2026-12-24T20:00:00Z'); // already 25 December in India

  it('accepts no event date, tidies the WhatsApp number and asks for one', () => {
    const plain = parseCustomOrder(form, now);
    expect(plain.ok && plain.data).toMatchObject({ eventDate: undefined, whatsapp: '9876543210' });
    const without = parseCustomOrder({ ...form, whatsapp: '' }, now);
    expect(!without.ok && Object.keys(without.errors)).toEqual(['whatsapp']);
  });

  it('lets the box for anything else stay empty', () => {
    expect(parseCustomOrder({ ...form, designNotes: '' }, now).ok).toBe(true);
  });

  it('rejects a past event date (in India), a bad number and a budget that is too low', () => {
    const result = parseCustomOrder(
      { ...form, eventDate: '2026-12-24', whatsapp: '12345', budget: '400' },
      now,
    );
    expect(!result.ok && result.errors).toEqual({
      eventDate: 'Choose today or a later date',
      whatsapp: 'Enter a valid 10-digit Indian mobile number',
      budget: 'Our custom sets start at ₹500. Please choose a higher budget',
    });
    expect(parseCustomOrder({ ...form, eventDate: '2026-12-25' }, now).ok).toBe(true);
  });
});

describe('the budget of a custom order', () => {
  it('is whole rupees from ₹500 to ₹50,000', () => {
    const budget = customOrderInputSchema.shape.budget;
    for (const ok of [500, 2500, 50_000]) expect(budget.safeParse(ok).success).toBe(true);
    for (const bad of [0, 499, 50_001, 2500.5, '2500', '₹2,500–₹3,500', undefined, null, NaN]) {
      expect(budget.safeParse(bad).success, String(bad)).toBe(false);
    }
  });

  it('is shown in words, also when it was sent before the slider', () => {
    expect(budgetLabel(2500)).toBe('Up to ₹2,500');
    expect(budgetLabel('₹1,800–₹2,500')).toBe('₹1,800–₹2,500');
  });
});

describe('how far a custom order is', () => {
  const order = (
    status: NonNullable<CustomOrder['order']>['status'],
    paymentStatus: NonNullable<CustomOrder['order']>['paymentStatus'] = 'paid',
  ) => ({ status, paymentStatus }) as CustomOrder['order'];
  const doneIn = (request: Pick<CustomOrder, 'status' | 'order'>) =>
    customSteps(request).filter((step) => step.done).length;

  it('ticks a step only once it is reached', () => {
    expect(doneIn({ status: 'new' })).toBe(1);
    expect(doneIn({ status: 'quoted' })).toBe(2);
    expect(doneIn({ status: 'quoted', order: order('new', 'pending') })).toBe(2);
    expect(doneIn({ status: 'accepted', order: order('new') })).toBe(3);
    expect(doneIn({ status: 'accepted', order: order('packed') })).toBe(4);
    expect(doneIn({ status: 'accepted', order: order('shipped') })).toBe(5);
    expect(doneIn({ status: 'accepted', order: order('delivered') })).toBe(6);
  });

  it('shows no steps once it has ended early', () => {
    expect(customSteps({ status: 'declined' })).toEqual([]);
    expect(customSteps({ status: 'accepted', order: order('refunded', 'refunded') })).toEqual([]);
  });

  it('says "Paid" only when the money is there', () => {
    expect(customLabel({ status: 'accepted' })).toBe('Accepted'); // from before orders were made of them
    expect(customLabel({ status: 'quoted', order: order('new', 'pending') })).toBe(
      'Payment not confirmed',
    );
    const sent = { ...order('new', 'pending')!, utr: '412345678901' };
    expect(customLabel({ status: 'quoted', order: sent })).toBe('Check the payment');
    expect(customLabel({ status: 'accepted', order: order('new') })).toBe('Paid');
  });
});
