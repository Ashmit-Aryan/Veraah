/** Mock cart services: async so a real backend can replace them. Rules live in src/lib/pricing.ts. */
import { discounts } from '@/data/discounts';
import {
  estimateDeliveryForPin,
  evaluateDiscount,
  type DeliveryEstimate,
  type DiscountResult,
  type PricingRules,
} from '@/lib/pricing';
import type { CartItem } from '@/lib/schemas';
import { getSettings } from './settings';

export { calculateTotals } from '@/lib/pricing';
export type { DeliveryEstimate, DiscountResult, PricingRules, Totals } from '@/lib/pricing';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The promo codes and shipping settings that price a bag. Pages pass them to the cart islands. */
export async function getPricingRules(): Promise<PricingRules> {
  return { discounts, shipping: (await getSettings()).shipping };
}

export async function validateDiscount(code: string, items: CartItem[]): Promise<DiscountResult> {
  await wait(300);
  return evaluateDiscount(code, items, (await getPricingRules()).discounts);
}

export async function estimateDelivery(pin: string): Promise<DeliveryEstimate> {
  await wait(300);
  return estimateDeliveryForPin(pin, (await getPricingRules()).shipping);
}
