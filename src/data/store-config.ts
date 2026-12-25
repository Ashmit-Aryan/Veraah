/**
 * The brand and the site's address, read by the code, and the starting values for the settings.
 *
 * Contact details, `policies.shipping` and `policies.returns` only fill a new database.
 * After that the admin changes them, and editing them here does nothing.
 */

const DEFAULT_SITE_URL = 'https://veraah.in';

export const storeConfig = {
  brand: {
    name: 'Veraah',
    wordmark: 'VERAAH',
    tagline: 'Salon artistry, kept in a jewel box',
    instagramHandle: '@veraahh',
    instagramUrl: 'https://www.instagram.com/veraahh/',
    supportEmail: 'care@veraah.in',
    /** Said on the contact and custom order pages, and after a form is sent. */
    replyTime: 'within 24 hours, Monday to Saturday',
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

  policies: {
    /** Shown as "Last updated" on the four policy pages. Read from here: change it with their text. */
    lastUpdated: '2026-12-25',
    /** The backend deletes what is older, for good, and the privacy policy says so. */
    keep: { orderYears: 8, messageYears: 1 },
    shipping: {
      freeShippingThreshold: 1499, // ₹ — standard shipping is complimentary at/above this merchandise subtotal
      standardFee: 100, // ₹ — flat standard shipping below the threshold
      dispatchDays: { min: 3, max: 5 }, // business days to make and pack an order
      standardEtaDays: { min: 3, max: 5 }, // business days after dispatch
      shipsFrom: 'our atelier in Noida',
      courier: 'Delhivery',
    },
    returns: {
      cancelWindowHours: 24, // an order can be cancelled this long after it was placed
      damagedReportWindowHours: 48, // report a damaged or wrong parcel within 48 hours of delivery
      refundTimeline: '7–10 business days',
    },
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
