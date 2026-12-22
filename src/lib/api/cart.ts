/** Pricing a bag. The backend decides; promo codes are only ever checked there. */
import { z } from 'zod';
import type { DiscountResult, Totals } from '@/lib/pricing';
import {
  cartItemSchema,
  type CartItem,
  type PaymentMethod,
  type ShippingMethod,
} from '@/lib/schemas';
import { request } from './http';

export { calculateTotals } from '@/lib/pricing';
export type { ShippingSettings } from '@/lib/pricing';

const totalsSchema: z.ZodType<Totals> = z.object({
  subtotal: z.number(),
  discount: z.number(),
  discountCode: z.string().nullable(),
  discountLabel: z.string().nullable(),
  promoError: z.string().nullable(),
  shipping: z.number(),
  codFee: z.number(),
  total: z.number(),
  freeShippingRemaining: z.number(),
  itemCount: z.number(),
});
const priceChangeSchema = z.object({ label: z.string(), from: z.number(), to: z.number() });
export type PriceChange = z.infer<typeof priceChangeSchema>;
export const quoteSchema = z.object({
  /** The bag's lines at today's prices and stock. */
  items: z.array(cartItemSchema),
  /** Which prices differ from the ones sent. */
  changes: z.array(priceChangeSchema),
  totals: totalsSchema,
});

export type Quote = z.infer<typeof quoteSchema>;

export interface QuoteInput {
  items: CartItem[];
  promoCode?: string | null;
  shippingMethod?: ShippingMethod;
  paymentMethod?: PaymentMethod;
}

export const getQuote = (input: QuoteInput) =>
  request('quote', quoteSchema, { method: 'POST', body: input });

export async function validateDiscount(
  promoCode: string,
  items: CartItem[],
): Promise<DiscountResult> {
  if (!promoCode.trim()) return { ok: false, error: 'Enter a promo code.' };
  const { totals } = await getQuote({ items, promoCode });
  return totals.discountCode && totals.discountLabel
    ? {
        ok: true,
        code: totals.discountCode,
        label: totals.discountLabel,
        discount: totals.discount,
      }
    : { ok: false, error: totals.promoError ?? 'That code doesn’t apply to this bag.' };
}
