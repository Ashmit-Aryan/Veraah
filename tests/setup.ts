/** Unit tests don't start the backend: its reads are answered from src/data, which also fills a new one. */
import { beforeEach, vi } from 'vitest';
import { bundles } from '@/data/bundles';
import { collections } from '@/data/collections';
import { discounts } from '@/data/discounts';
import { products } from '@/data/products';
import { reviews } from '@/data/reviews';
import { storeConfig } from '@/data/store-config';
import { calculateTotals, type TotalsInput } from '@/lib/pricing';
import { PAYMENT_METHODS, type ShopSettings } from '@/lib/schemas';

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
