/** Unit tests don't start the backend: its reads are answered from src/data, which also fills a new one. */
import { beforeEach, vi } from 'vitest';
import { bundles } from '@/data/bundles';
import { collections } from '@/data/collections';
import { discounts } from '@/data/discounts';
import { products } from '@/data/products';
import { reviews } from '@/data/reviews';
import { storeConfig } from '@/data/store-config';
import { calculateTotals, type TotalsInput } from '@/lib/pricing';
import { PAYMENT_METHODS, type Order, type ShopSettings } from '@/lib/schemas';

const { brand, policies } = storeConfig;
export const settings: ShopSettings = {
  shipping: policies.shipping,
  returns: policies.returns,
  contact: brand,
  seller: { name: '', address: '', phone: '' },
  announcement: { show: true, messages: [] },
  payments: { methods: [...PAYMENT_METHODS], demo: true, byHand: false, giftCards: true },
  booksParcels: true,
  whatsapp: false,
  has: {
    collections: true,
    bundles: true,
    bestsellers: true,
    sale: true,
    journal: true,
    lookbook: true,
    sizingKit: true,
  },
};
/** Settings nobody wrote in the code: a page that shows them has read them, not a copy. */
export const changedSettings: ShopSettings = {
  ...settings,
  shipping: {
    ...settings.shipping,
    freeShippingThreshold: 2345,
    standardFee: 121,
    dispatchDays: { min: 12, max: 14 },
    standardEtaDays: { min: 6, max: 9 },
    shipsFrom: 'our Pune studio',
  },
  returns: {
    ...settings.returns,
    cancelWindowHours: 11,
    damagedReportWindowHours: 37,
    refundTimeline: '2 weeks',
  },
};
export const paidOrder: Order = {
  id: 'VRH-2049',
  createdAt: '2026-12-14T09:00:00.000Z',
  status: 'new',
  paymentStatus: 'paid',
  paymentLabel: 'UPI (GPay)',
  customer: {
    name: 'Ananya Mehta',
    email: 'ananya@example.com',
    phone: '9876543210',
    city: 'Mumbai',
  },
  shippingAddress: {
    firstName: 'Ananya',
    lastName: 'Mehta',
    street: '14B Pali Hill Residences',
    city: 'Mumbai',
    state: 'Maharashtra',
    pin: '400050',
    phone: '9876543210',
  },
  items: [
    {
      key: 'k',
      kind: 'variant',
      productSlug: products[0]!.slug,
      variantId: products[0]!.variants[0]!.id,
      name: 'Velvet Oxblood',
      image: '/x.svg',
      unitPrice: 1299,
      qty: 1,
    },
  ],
  subtotal: 1299,
  discount: 0,
  shipping: 79,
  total: 1378,
  etaLabel: '21 Dec 2026 – 23 Dec 2026',
  timeline: [{ step: 'placed', label: 'Order placed', done: true }],
  billToken: 'b'.repeat(32),
};

const lists: Record<string, object[]> = { products, collections, bundles, reviews };

/** What POST /quote answers when no price has changed. */
export const quoteFor = (input: Omit<TotalsInput, 'rules'>) => ({
  items: input.items,
  changes: [],
  totals: calculateTotals({ ...input, rules: { discounts, shipping: settings.shipping } }),
});

async function backend(address: string, init: RequestInit = {}) {
  const [name = '', slug] = new URL(address).pathname.slice(1).split('/');
  if (name === 'quote') return Response.json(quoteFor(JSON.parse(String(init.body))));
  const answer =
    name === 'settings'
      ? settings
      : slug
        ? lists[name]?.find((record) => 'slug' in record && record.slug === slug)
        : lists[name];
  return Response.json(answer ?? { error: 'Not found.' }, { status: answer ? 200 : 404 });
}

vi.stubGlobal('fetch', backend); // for test files that read while loading
beforeEach(() => void vi.stubGlobal('fetch', backend));
