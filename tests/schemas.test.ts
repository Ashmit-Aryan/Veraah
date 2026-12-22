import { describe, expect, it } from 'vitest';
import {
  addressSchema,
  cartItemSchema,
  checkoutInputSchema,
  contactInputSchema,
  giftCardDetailsSchema,
  orderSchema,
  productSchema,
  newsletterInputSchema,
  reviewInputSchema,
  reviewSchema,
  trackOrderInputSchema,
} from '../src/lib/schemas';
import { storeConfig } from '../src/data/store-config';
import { readJson, writeJson, removeKey } from '../src/lib/storage';
import { z } from 'zod';

const validAddress = {
  firstName: 'Ananya',
  lastName: 'Sharma',
  street: '14 Linking Road, Bandra West',
  city: 'Mumbai',
  state: 'Maharashtra',
  pin: '400050',
  phone: '9876543210',
};

const validVariant = {
  id: 'champagne-silk:coffin:medium:24-Nail Full Set',
  sku: 'VRH-CS-CFM',
  shape: 'coffin',
  length: 'medium',
  sizeSet: '24-Nail Full Set',
  price: 1399,
  stock: 12,
};

const validProduct = {
  id: 'champagne-silk',
  slug: 'champagne-silk',
  name: 'Champagne Silk',
  category: 'sets',
  collectionSlugs: ['swan-lake-pearl'],
  eyebrow: 'Swan Lake Pearl',
  shortDescription: 'A pearl-glaze set with a soft champagne lustre.',
  description:
    'A reusable set of 24 hand-finished press-on nails in a pearl-glaze champagne finish.',
  price: 1399,
  currency: 'INR',
  colorFamily: 'champagne',
  finish: 'pearl-glaze',
  shapes: ['coffin', 'almond'],
  lengths: ['medium', 'long'],
  sizeSets: ['24-Nail Full Set'],
  images: [{ src: '/illustrations/empty/empty-wishlist.svg', alt: 'Champagne Silk placeholder' }],
  tags: ['new'],
  details: {
    inTheBox: '24 nails, adhesive tabs, cuticle stick, mini file.',
    howToApply: 'Buff, wipe, size, press and hold.',
    howToRemove: 'Soak in warm soapy water and lift gently.',
    shipping: 'Dispatched within 48 hours.',
  },
  variants: [validVariant],
};

describe('catalogue schemas', () => {
  it('accepts a valid product with variants', () => {
    const parsed = productSchema.parse(validProduct);
    expect(parsed.slug).toBe('champagne-silk');
    expect(parsed.variants[0]?.price).toBe(1399);
  });

  it('rejects a sale price that is not a positive whole rupee amount', () => {
    const bad = {
      ...validProduct,
      variants: [{ ...validVariant, price: -100 }],
    };
    expect(productSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects unknown shape, currency and slug formats', () => {
    expect(productSchema.safeParse({ ...validProduct, shapes: ['stiletto'] }).success).toBe(false);
    expect(productSchema.safeParse({ ...validProduct, currency: 'USD' }).success).toBe(false);
    expect(productSchema.safeParse({ ...validProduct, slug: 'Champagne Silk' }).success).toBe(
      false,
    );
  });
});

const validVariantCartItem = {
  key: 'variant:champagne-silk:coffin:medium:full',
  kind: 'variant',
  productSlug: 'champagne-silk',
  variantId: validVariant.id,
  name: 'Champagne Silk — Coffin / Medium',
  image: '/illustrations/empty/empty-wishlist.svg',
  optionsLabel: 'Coffin · Medium · 24-Nail Full Set',
  sku: 'VRH-CS-CFM',
  unitPrice: 1399,
  qty: 1,
};

describe('checkout & order schemas', () => {
  it('accepts a valid address and rejects invalid PIN codes and phone numbers', () => {
    expect(addressSchema.parse(validAddress).pin).toBe('400050');
    expect(addressSchema.safeParse({ ...validAddress, pin: '12345' }).success).toBe(false);
    expect(addressSchema.safeParse({ ...validAddress, phone: '1234567890' }).success).toBe(false);
  });

  it('accepts a valid checkout payload', () => {
    const result = checkoutInputSchema.safeParse({
      email: 'ananya@example.com',
      phone: '9876543210',
      shippingAddress: validAddress,
      shippingMethod: 'standard',
      paymentMethod: 'upi',
      items: [validVariantCartItem],
    });
    expect(result.success).toBe(true);
  });

  it('rejects checkout with an empty bag or invalid email', () => {
    const base = {
      email: 'ananya@example.com',
      phone: '9876543210',
      shippingAddress: validAddress,
      shippingMethod: 'standard',
      paymentMethod: 'cod',
      items: [validVariantCartItem],
    };
    expect(checkoutInputSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(checkoutInputSchema.safeParse({ ...base, email: 'not-an-email' }).success).toBe(false);
  });

  it('requires gift-card details on gift-card cart lines', () => {
    const giftLine = {
      key: 'gift-card:demo',
      kind: 'gift-card',
      name: 'Veraah gift card',
      image: '/illustrations/empty/empty-wishlist.svg',
      unitPrice: 1000,
      qty: 1,
    };
    expect(cartItemSchema.safeParse(giftLine).success).toBe(false);
    expect(
      cartItemSchema.safeParse({
        ...giftLine,
        giftCard: {
          amount: 1000,
          recipientName: 'Meera',
          recipientEmail: 'meera@example.com',
          deliveryDate: '2026-12-20',
        },
      }).success,
    ).toBe(true);
  });

  it('validates gift-card amounts between ₹500 and ₹10,000', () => {
    const details = {
      amount: 500,
      recipientName: 'Meera',
      recipientEmail: 'meera@example.com',
      deliveryDate: '2026-12-20',
    };
    expect(giftCardDetailsSchema.safeParse(details).success).toBe(true);
    expect(giftCardDetailsSchema.safeParse({ ...details, amount: 499 }).success).toBe(false);
    expect(giftCardDetailsSchema.safeParse({ ...details, amount: 10001 }).success).toBe(false);
  });

  it('accepts a complete order with matching whole-rupee totals', () => {
    const order = {
      id: 'VRH-2048',
      createdAt: '2026-12-16T10:00:00.000Z',
      status: 'new',
      paymentStatus: 'paid',
      paymentLabel: 'UPI · Demo',
      customer: {
        name: 'Ananya Sharma',
        email: 'ananya@example.com',
        phone: '9876543210',
        city: 'Mumbai',
      },
      shippingAddress: validAddress,
      shippingMethod: 'standard',
      items: [validVariantCartItem],
      subtotal: 1399,
      discount: 0,
      shipping: 79,
      codFee: 0,
      total: 1478,
      etaLabel: '3–5 business days after dispatch',
      timeline: [{ step: 'placed', label: 'Order placed', done: true }],
    };
    expect(orderSchema.parse(order).id).toBe('VRH-2048');
    expect(orderSchema.safeParse({ ...order, id: 'VRH-20' }).success).toBe(false);
    expect(orderSchema.safeParse({ ...order, total: 1478.5 }).success).toBe(false);
  });

  it('validates mock order tracking input', () => {
    expect(
      trackOrderInputSchema.safeParse({ orderNumber: 'VRH-2048', email: 'a@b.co' }).success,
    ).toBe(true);
    expect(trackOrderInputSchema.safeParse({ orderNumber: '2048', email: 'a@b.co' }).success).toBe(
      false,
    );
  });
});

describe('form schemas', () => {
  it('validates contact messages', () => {
    expect(
      contactInputSchema.safeParse({
        name: 'Ananya',
        email: 'ananya@example.com',
        orderNumber: 'VRH-2048',
        message: 'I would like help choosing a size for my set.',
      }).success,
    ).toBe(true);
    expect(
      contactInputSchema.safeParse({
        name: 'A',
        email: 'ananya@example.com',
        message: 'too short',
      }).success,
    ).toBe(false);
  });

  it('validates review submissions and stored reviews', () => {
    const input = {
      productSlug: 'champagne-silk',
      author: 'Ananya',
      city: 'Mumbai',
      rating: 5,
      title: 'Beautiful finish',
      body: 'The pearl glaze looks like a salon manicure and lasted a week.',
    };
    expect(reviewInputSchema.safeParse(input).success).toBe(true);
    expect(reviewInputSchema.safeParse({ ...input, rating: 6 }).success).toBe(false);
    for (const field of ['author', 'city']) {
      const long = { ...input, [field]: 'x'.repeat(81) };
      expect(reviewInputSchema.safeParse(long).success, field).toBe(false);
    }
    const email = `${'a'.repeat(250)}@example.com`;
    expect(newsletterInputSchema.safeParse({ email }).success).toBe(false);

    const stored = reviewSchema.parse({
      id: 'rv-1',
      productSlug: 'champagne-silk',
      author: 'Ananya',
      city: 'Mumbai',
      rating: 5,
      body: input.body,
      createdAt: '2026-12-01',
    });
    expect(stored.verified).toBe(false);
    expect(stored.status).toBe('published');
  });
});

describe('store config', () => {
  it('centralises brand placeholders, site URL and policy numbers', () => {
    expect(storeConfig.brand.supportEmail).toBe('care@veraah.in');
    expect(storeConfig.brand.instagramHandle).toBe('@veraahh');
    expect(storeConfig.site.url).toBe('https://veraah.in');
    expect(storeConfig.policies.shipping.freeShippingThreshold).toBe(1499);
    expect(storeConfig.policies.shipping.standardFee).toBe(79);
    expect(storeConfig.policies.shipping.expressFee).toBe(149);
    expect(storeConfig.policies.shipping.codFee).toBe(50);
    expect(storeConfig.policies.shipping.dispatchWindowHours).toBe(48);
    expect(storeConfig.policies.returns.windowDays).toBe(7);
    expect(storeConfig.policies.returns.damagedReportWindowHours).toBe(48);
    expect(storeConfig.taxes.gstPercent).toBe(18);
    expect(storeConfig.taxes.pricesIncludeGst).toBe(true);
  });
});

describe('storage helpers (SSR / Node fallback)', () => {
  it('falls back to in-memory storage when localStorage is unavailable', () => {
    const schema = z.object({ count: z.number().int() });
    expect(readJson('veraah:test:v1', schema, { count: 0 })).toEqual({ count: 0 });
    expect(writeJson('veraah:test:v1', { count: 3 })).toBe(false);
    expect(readJson('veraah:test:v1', schema, { count: 0 })).toEqual({ count: 3 });
    removeKey('veraah:test:v1');
    expect(readJson('veraah:test:v1', schema, { count: 0 })).toEqual({ count: 0 });
  });

  it('returns the fallback when stored data fails validation', () => {
    const schema = z.object({ count: z.number().int() });
    writeJson('veraah:test-bad:v1', { count: 'three' });
    expect(readJson('veraah:test-bad:v1', schema, { count: 7 })).toEqual({ count: 7 });
    removeKey('veraah:test-bad:v1');
  });
});
