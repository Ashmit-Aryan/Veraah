/** 44 px quantity stepper shared by the bag drawer and the cart page. */
import { Minus, Plus } from '@/lib/icons';
import { maxQty, setQty } from '@/stores/cart';
import type { CartItem } from '@/lib/schemas';

const buttonClass =
  'inline-flex h-11 w-11 items-center justify-center text-burgundy transition-colors duration-200 ease-brand hover:text-rose-wax disabled:cursor-not-allowed disabled:opacity-40';

export default function QuantityStepper({ item }: { item: CartItem }) {
  return (
    <div className="inline-flex items-center rounded-xs border border-blush-mauve bg-parchment">
      <button
        type="button"
        className={buttonClass}
        aria-label={`Decrease quantity for ${item.name}`}
        disabled={item.qty <= 1}
        onClick={() => setQty(item.key, item.qty - 1)}
      >
        <Minus size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
      </button>
      <span
        className="min-w-7 text-center font-body text-small tabular-nums"
        aria-label={`Quantity ${item.qty}`}
      >
        {item.qty}
      </span>
      <button
        type="button"
        className={buttonClass}
        aria-label={`Increase quantity for ${item.name}`}
        disabled={item.qty >= maxQty(item)}
        onClick={() => setQty(item.key, item.qty + 1)}
      >
        <Plus size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
      </button>
    </div>
  );
}
