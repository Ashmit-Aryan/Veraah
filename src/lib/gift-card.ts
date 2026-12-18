/** Gift card form rules: amount presets, the custom range, delivery from today, and the bag line. */
import { formatDate, formatINR, toIsoDate } from './format';
import { giftCardDetailsSchema, type CartItem, type GiftCardDetails } from './schemas';

export const GIFT_CARD_AMOUNTS = [500, 1000, 2000, 3500] as const;
export const GIFT_CARD_MIN = 500;
export const GIFT_CARD_MAX = 10000;

export interface GiftCardForm {
  /** A preset amount as text, or 'custom'. */
  amount: string;
  customAmount: string;
  recipientName: string;
  recipientEmail: string;
  note: string;
  deliveryDate: string;
}

export type GiftCardField =
  'customAmount' | 'recipientName' | 'recipientEmail' | 'note' | 'deliveryDate';
export type GiftCardErrors = Partial<Record<GiftCardField, string>>;

/** The amount the form shows, or null while the custom amount isn't a whole number in range. */
export function giftCardAmount(form: Pick<GiftCardForm, 'amount' | 'customAmount'>): number | null {
  const text = form.amount === 'custom' ? form.customAmount.trim() : form.amount;
  const value = Number(text);
  return /^\d+$/.test(text) && value >= GIFT_CARD_MIN && value <= GIFT_CARD_MAX ? value : null;
}

/** Validate the form. `now` decides "today" in India, the earliest delivery date. */
export function parseGiftCard(
  form: GiftCardForm,
  now = new Date(),
): { ok: true; details: GiftCardDetails } | { ok: false; errors: GiftCardErrors } {
  const errors: GiftCardErrors = {};
  const amount = giftCardAmount(form);
  if (amount === null) {
    errors.customAmount = `Enter a whole amount from ${formatINR(GIFT_CARD_MIN)} to ${formatINR(GIFT_CARD_MAX)}`;
  }
  const parsed = giftCardDetailsSchema.safeParse({
    amount: amount ?? GIFT_CARD_MIN,
    recipientName: form.recipientName.trim(),
    recipientEmail: form.recipientEmail.trim(),
    note: form.note.trim() || undefined,
    deliveryDate: form.deliveryDate,
  });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as GiftCardField;
      errors[field] ??= field === 'deliveryDate' ? 'Choose a delivery date' : issue.message;
    }
  }
  if (!errors.deliveryDate && form.deliveryDate < toIsoDate(now)) {
    errors.deliveryDate = 'Choose today or a later date';
  }
  if (Object.keys(errors).length > 0 || !parsed.success) return { ok: false, errors };
  return { ok: true, details: { ...parsed.data, amount: amount! } };
}

/** One bag line per card (its own key), so two cards never merge into one. */
export function giftCardLine(details: GiftCardDetails, id: string): CartItem {
  return {
    key: `giftcard:${id}`,
    kind: 'gift-card',
    name: 'Veraah gift card',
    image: '/images/gift-card.svg',
    optionsLabel: `For ${details.recipientName} · ${formatDate(details.deliveryDate)}`,
    unitPrice: details.amount,
    qty: 1,
    stock: 1, // each card is for one person; send another by adding another card
    giftCard: details,
  };
}
