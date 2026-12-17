/** Mock cart services: async so a real backend can replace them. Rules live in src/lib/pricing.ts. */
import {
  estimateDeliveryForPin,
  evaluateDiscount,
  type DeliveryEstimate,
  type DiscountResult,
} from '@/lib/pricing';
import type { CartItem } from '@/lib/schemas';

export { calculateTotals } from '@/lib/pricing';
export type { DeliveryEstimate, DiscountResult, Totals } from '@/lib/pricing';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function validateDiscount(code: string, items: CartItem[]): Promise<DiscountResult> {
  await wait(300);
  return evaluateDiscount(code, items);
}

export async function estimateDelivery(pin: string): Promise<DeliveryEstimate> {
  await wait(300);
  return estimateDeliveryForPin(pin);
}
