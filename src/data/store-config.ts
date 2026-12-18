/**
 * Veraah store configuration — the single place to edit brand placeholders,
 * contact details and policy numbers (shipping fees, thresholds, windows, taxes).
 *
 * Everything transactional is a front-end mock: no real payments, email or auth.
 */

const DEFAULT_SITE_URL = 'https://veraah.in';

export const storeConfig = {
  brand: {
    name: 'Veraah Atelier',
    wordmark: 'VERAAH',
    tagline: 'Salon artistry, kept in a jewel box',
    instagramHandle: '@veraahh',
    instagramUrl: 'https://www.instagram.com/veraahh/',
    supportEmail: 'care@veraah.in',
    currency: 'INR',
    locale: 'en-IN',
  },

  site: {
    /** Set PUBLIC_SITE_URL in the environment or .env to override. */
    url: (import.meta.env?.PUBLIC_SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, ''),
    defaultTitle: 'Veraah — Reusable press-on nails, kept in a jewel box',
    defaultDescription:
      'Premium, reusable press-on nail sets, hand-finished in small batches and delivered across India. Salon artistry, sealed for keeps.',
    ogImage: '/og-default.jpg',
    twitterCard: 'summary_large_image',
  },

  /** Policy numbers and wording inputs. Edit here, then update policy Markdown copy if needed. */
  policies: {
    /** Shown as "Last updated" on the four policy pages. */
    lastUpdated: '2026-12-01',
    shipping: {
      freeShippingThreshold: 1499, // ₹ — standard shipping is complimentary at/above this merchandise subtotal
      standardFee: 79, // ₹ — flat standard shipping below the threshold
      expressFee: 149, // ₹ — express shipping replaces standard
      codFee: 50, // ₹ — extra fee for Cash on Delivery
      dispatchWindowHours: 48, // orders are packed and handed to the courier within 48 hours
      standardEtaDays: { min: 3, max: 5 }, // business days after dispatch
      expressEtaDays: { min: 1, max: 2 }, // business days after dispatch
      shipsFrom: 'our Mumbai atelier',
      courier: 'Delhivery / BlueDart',
    },
    returns: {
      windowDays: 7, // return/exchange window from delivery for unopened sets
      damagedReportWindowHours: 48, // report transit damage within 48 hours of delivery
      waxSealIntact: true,
      refundTimeline: '5–7 business days after inspection',
      pickupWindowHours: 48, // reverse pickup scheduled within 48 hours of an approved request
    },
  },

  taxes: {
    gstPercent: 18,
    /** All displayed prices are GST-inclusive. */
    pricesIncludeGst: true,
    taxLabel: 'Inclusive of all taxes',
  },

  admin: {
    lowStockThreshold: 5, // variants at or below this count show as low stock
  },

  order: {
    numberPrefix: 'VRH', // VRH-2048
    returnPrefix: 'RET', // RET-412
    customRequestPrefix: 'CUS', // CUS-108
    invoicePrefix: 'INV',
    maxQtyPerLine: 10,
    maxPromoPerOrder: 1,
  },
} as const;

export type StoreConfig = typeof storeConfig;
