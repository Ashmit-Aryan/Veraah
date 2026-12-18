/** Adds a bundle (one bag line, built from the catalogue at build time), opens the bag and says so. */
import { ShoppingBag } from '@/lib/icons';
import type { CartItem } from '@/lib/schemas';
import { addItem } from '@/stores/cart';
import { openCartDrawer, showToast } from '@/stores/ui';

interface Props {
  line: CartItem;
  className?: string;
}

export default function AddBundleButton({ line, className = '' }: Props) {
  const soldOut = (line.stock ?? 1) <= 0;

  function handleAdd() {
    const added = addItem({ ...line, qty: 1 });
    openCartDrawer();
    showToast(
      added ? `${line.name} added to your bag` : `You've reached the limit for ${line.name}`,
      added ? 'success' : 'default',
    );
  }

  return (
    <button
      type="button"
      className={`btn btn-primary min-h-[44px] w-full ${className}`.trim()}
      disabled={soldOut}
      onClick={handleAdd}
    >
      <ShoppingBag size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
      {soldOut ? 'Sold out' : 'Add bundle to bag'}
      {/* Visible words first, for voice users (WCAG 2.5.3, Label in Name). */}
      <span className="sr-only">, {line.name}</span>
    </button>
  );
}
