/**
 * What the bag costs, for the bag page and the checkout. A sum worked out here shows at once; the
 * backend's answer replaces it, and corrects old prices and stock in the bag. Promo codes are only
 * checked there, so until it answers the sum has no discount.
 */
import { useEffect, useState } from 'react';
import { useStore } from '@nanostores/react';
import { calculateTotals, getQuote, messageOf, type PriceChange, type Quote } from '@/lib/api';
import { formatINR } from '@/lib/format';
import type { ShippingSettings, Totals } from '@/lib/pricing';
import type { CartItem, PaymentMethod, ShippingMethod } from '@/lib/schemas';
import { cartStore, replaceItems } from '@/stores/cart';

interface Answer {
  /** The question it answers. A late answer to an older question is never shown. */
  key: string;
  totals: Totals | null;
  changes: PriceChange[];
  error: string;
}

export function useQuote(
  shipping: ShippingSettings,
  shippingMethod: ShippingMethod = 'standard',
  paymentMethod?: PaymentMethod,
) {
  const { items, promoCode } = useStore(cartStore);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const keyOf = (lines: CartItem[]) =>
    JSON.stringify([lines, promoCode, shippingMethod, paymentMethod]);
  const key = keyOf(items);
  const known = answer?.key === key;

  /** Take over the backend's prices, stock and total. */
  function accept(quote: Quote) {
    if (JSON.stringify(quote.items) !== JSON.stringify(cartStore.get().items)) {
      replaceItems(quote.items);
    }
    setAnswer({
      key: keyOf(quote.items),
      totals: quote.totals,
      changes: quote.changes,
      error: '',
    });
  }

  useEffect(() => {
    if (items.length === 0 || known) return;
    let current = true;
    const stillAsked = () => current && cartStore.get().items === items;
    getQuote({ items, promoCode, shippingMethod, paymentMethod }).then(
      (quote) => {
        if (stillAsked()) accept(quote);
      },
      (error: unknown) => {
        if (stillAsked()) setAnswer({ key, totals: null, changes: [], error: messageOf(error) });
      },
    );
    return () => {
      current = false;
    };
    // `key` holds everything that is asked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const now = known ? answer : null;
  return {
    totals:
      now?.totals ??
      calculateTotals({ items, shippingMethod, paymentMethod, rules: { discounts: [], shipping } }),
    /** Prices that were different from the ones in the bag. */
    changes: now?.changes ?? [],
    /** Why the bag can't be ordered as it is, or that the backend can't be reached. */
    error: now?.error ?? '',
    accept,
  };
}

export function PriceChanges({ changes }: { changes: PriceChange[] }) {
  if (changes.length === 0) return null;
  return (
    <ul className="w-full font-body text-small text-charcoal">
      {changes.map((change) => (
        <li key={change.label}>
          {change.label}: {formatINR(change.from)} → {formatINR(change.to)}
        </li>
      ))}
    </ul>
  );
}
