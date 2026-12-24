/** Promo codes (PLAN.md §8.2). Edit here; rules live in src/lib/pricing.ts. */
import type { Discount } from '@/lib/schemas';

export const discounts: Discount[] = [
  {
    code: 'VERAAH10',
    type: 'percent',
    value: 10,
    minOrder: 599,
    appliesTo: 'all',
    firstOrder: true,
    status: 'active',
    description: '10% off your first order, from ₹599',
  },
  {
    code: 'VELVET250',
    type: 'fixed',
    value: 250,
    minOrder: 1999,
    appliesTo: 'all',
    firstOrder: false,
    status: 'active',
    description: '₹250 off orders from ₹1,999',
  },
  {
    code: 'BRIDAL20',
    type: 'percent',
    value: 20,
    minOrder: 0,
    appliesTo: 'bundles',
    firstOrder: false,
    status: 'paused',
    description: '20% off bundles',
  },
];
