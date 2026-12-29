/**
 * Pure cart maths: promo codes, shipping, totals and delivery
 * estimates. No I/O, so it runs identically in the drawer, cart, checkout and
 * order service, and is unit-tested. Prices are whole rupees.
 * The backend prices every bag and order with these rules; the shop uses them to show a sum at once,
 * until the backend's answer arrives. The codes and shipping settings are passed in, never imported.
 */
import { formatDate, formatINR, toIsoDate } from '@/lib/format';
import type { CartItem, Discount, PaymentMethod } from '@/lib/schemas';

/** The shipping settings the rules read: rupees and business days. */
export interface ShippingSettings {
  freeShippingThreshold: number;
  standardFee: number;
  dispatchDays: { min: number; max: number };
  standardEtaDays: { min: number; max: number };
}

/** What prices a bag: the promo codes and the shipping settings. */
export interface PricingRules {
  discounts: Discount[];
  shipping: ShippingSettings;
}

/** The ways to pay at checkout, in the order shown. */
export const PAYMENT_OPTIONS: Array<{ id: PaymentMethod; label: string; note: string }> = [
  { id: 'upi', label: 'UPI (GPay, PhonePe, Paytm)', note: 'Instant' },
  { id: 'card', label: 'Credit / Debit card', note: 'Visa · Mastercard · RuPay' },
  { id: 'wallet', label: 'Wallet', note: 'Paytm · PhonePe · Amazon Pay' },
];

export type DiscountResult =
  { ok: true; code: string; label: string; discount: number } | { ok: false; error: string };

export interface Totals {
  subtotal: number;
  discount: number;
  discountCode: string | null;
  discountLabel: string | null;
  /** Set when the saved promo code no longer applies (e.g. cart dropped below the minimum). */
  promoError: string | null;
  shipping: number;
  total: number;
  freeShippingRemaining: number;
  itemCount: number;
}

const sum = (items: CartItem[], include: (item: CartItem) => boolean = () => true) =>
  items.reduce((total, item) => (include(item) ? total + item.unitPrice * item.qty : total), 0);

/** The most one order can hold, gift cards not counted. The backend refuses more. */
export const MAX_ITEMS_PER_ORDER = 10;
export const itemsInOrder = (items: Pick<CartItem, 'kind' | 'qty'>[]) =>
  items.reduce((count, item) => count + (item.kind === 'gift-card' ? 0 : item.qty), 0);

/** Gift cards are delivered by email, so they don't count towards shipping. */
const isShippable = (item: CartItem) => item.kind !== 'gift-card';

export function evaluateDiscount(
  rawCode: string,
  items: CartItem[],
  discounts: Discount[],
  orderedBefore = false,
  now = new Date(),
  usedCodes: string[] = [],
): DiscountResult {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { ok: false, error: 'Enter a promo code.' };

  const discount = discounts.find((d) => d.code === code);
  if (!discount) return { ok: false, error: `“${code}” isn’t a valid code.` };
  if (discount.status !== 'active') return { ok: false, error: `${code} isn’t active right now.` };

  const today = toIsoDate(now); // India's calendar date, like every other date in the shop
  if (
    (discount.startsAt && today < discount.startsAt) ||
    (discount.endsAt && today > discount.endsAt)
  ) {
    return { ok: false, error: `${code} isn’t active right now.` };
  }

  if (discount.firstOrder && orderedBefore) {
    return { ok: false, error: `${code} is only for your first order.` };
  }
  if (usedCodes.includes(code)) {
    return {
      ok: false,
      error: `You have already used ${code}. Each code works once per customer.`,
    };
  }

  // Gift cards are money, not merchandise: no discount on them, and they don't count to a minimum.
  const subtotal = sum(items, isShippable);
  if (subtotal < discount.minOrder) {
    return {
      ok: false,
      error: `Add ${formatINR(discount.minOrder - subtotal)} more to use ${code} (minimum order ${formatINR(discount.minOrder)}).`,
    };
  }

  const base = discount.appliesTo === 'bundles' ? sum(items, (i) => i.kind === 'bundle') : subtotal;
  if (base === 0) return { ok: false, error: `${code} only applies to bundles.` };

  const amount =
    discount.type === 'percent'
      ? Math.round((base * discount.value) / 100)
      : Math.min(discount.value, base);
  const label =
    discount.type === 'percent' ? `${discount.value}% off` : `${formatINR(discount.value)} off`;
  return { ok: true, code, label, discount: amount };
}

export interface TotalsInput {
  items: CartItem[];
  promoCode?: string | null;
  /**
   * Whether this shopper has ordered before, and the codes they ordered with. Known when they are
   * signed in, or once they give their details.
   */
  orderedBefore?: boolean;
  usedCodes?: string[];
  rules: PricingRules;
}

export function calculateTotals({
  items,
  promoCode,
  orderedBefore,
  usedCodes,
  rules,
}: TotalsInput): Totals {
  const { shipping: shippingPolicy } = rules;
  const subtotal = sum(items);
  const shippable = sum(items, isShippable);
  const promo = promoCode
    ? evaluateDiscount(promoCode, items, rules.discounts, orderedBefore, undefined, usedCodes)
    : null;
  const discount = promo?.ok ? promo.discount : 0;

  const shipping =
    shippable > 0 && shippable < shippingPolicy.freeShippingThreshold
      ? shippingPolicy.standardFee
      : 0;

  return {
    subtotal,
    discount,
    discountCode: promo?.ok ? promo.code : null,
    discountLabel: promo?.ok ? promo.label : null,
    promoError: promo && !promo.ok ? promo.error : null,
    shipping,
    total: subtotal - discount + shipping,
    // Progress counts shippable merchandise before any discount (gift cards don't ship, so they don't
    // count); a bag of only gift cards already ships free.
    freeShippingRemaining:
      items.length > 0 && shippable === 0
        ? 0
        : Math.max(0, shippingPolicy.freeShippingThreshold - shippable),
    itemCount: items.reduce((count, item) => count + item.qty, 0),
  };
}

/* Delivery ------------------------------------------------------------- */

const IST_OFFSET_MS = 5.5 * 3_600_000;

/** Add whole business days (Mon–Fri, India time); holidays are ignored. */
export function addBusinessDays(from: Date, days: number): Date {
  // Shift so the UTC getters read India's calendar, then shift back.
  const result = new Date(from.getTime() + IST_OFFSET_MS);
  let remaining = days;
  while (remaining > 0) {
    result.setUTCDate(result.getUTCDate() + 1);
    const day = result.getUTCDay();
    if (day !== 0 && day !== 6) remaining -= 1;
  }
  return new Date(result.getTime() - IST_OFFSET_MS);
}

/** "22 Dec 2026 – 28 Dec 2026": the days to make it, then the courier's days. */
export function deliveryWindowLabel(
  orderedAt: Date,
  { dispatchDays, standardEtaDays }: ShippingSettings,
): string {
  const after = (end: 'min' | 'max') =>
    formatDate(addBusinessDays(orderedAt, dispatchDays[end] + standardEtaDays[end]));
  return `${after('min')} – ${after('max')}`;
}

export interface Place {
  city: string;
  state: string;
}

/** `place` is missing for a PIN code the shop doesn't know. */
export type DeliveryEstimate =
  | { ok: true; serviceable: boolean; etaLabel: string; place?: Place }
  | { ok: false; error: string };

/** `served` is the courier's answer. Without one it is a guess: Indian PIN codes start 1–8. */
export function estimateDeliveryForPin(
  pin: string,
  shippingPolicy: ShippingSettings,
  served = /^[1-8]/.test(pin),
): DeliveryEstimate {
  if (!/^\d{6}$/.test(pin)) return { ok: false, error: 'Enter a valid 6-digit PIN code.' };
  if (!served) {
    return {
      ok: true,
      serviceable: false,
      etaLabel: 'We don’t deliver to this PIN code yet.',
    };
  }
  const { standardEtaDays: eta, dispatchDays: make } = shippingPolicy;
  return {
    ok: true,
    serviceable: true,
    etaLabel: `We make and send your order in ${make.min}–${make.max} business days. Delivery then takes ${eta.min}–${eta.max} business days.`,
  };
}
