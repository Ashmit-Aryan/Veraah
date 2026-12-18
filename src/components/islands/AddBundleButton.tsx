/**
 * Adds a bundle (one bag line, built from the catalogue at build time), opens the bag and says
 * so. With `sticky`, a phone also gets the bottom bar while this button is scrolled away.
 */
import { ShoppingBag } from '@/lib/icons';
import type { CartItem } from '@/lib/schemas';
import { addItem } from '@/stores/cart';
import { openCartDrawer, showToast } from '@/stores/ui';
import StickyAddToBag from './StickyAddToBag';
import { useCtaVisible } from './useCtaVisible';

interface Props {
  line: CartItem;
  sticky?: boolean;
}

export default function AddBundleButton({ line, sticky = false }: Props) {
  const soldOut = (line.stock ?? 1) <= 0;
  const [ref, onScreen] = useCtaVisible<HTMLDivElement>();

  function handleAdd() {
    const added = addItem({ ...line, qty: 1 });
    openCartDrawer();
    showToast(
      added ? `${line.name} added to your bag` : `You've reached the limit for ${line.name}`,
      added ? 'success' : 'default',
    );
  }

  const button = (className: string) => (
    <button
      type="button"
      className={`btn btn-primary min-h-[44px] ${className}`}
      disabled={soldOut}
      onClick={handleAdd}
    >
      <ShoppingBag size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
      {soldOut ? 'Sold out' : 'Add bundle to bag'}
      {/* Visible words first, for voice users (WCAG 2.5.3, Label in Name). */}
      <span className="sr-only">, {line.name}</span>
    </button>
  );

  return (
    <div ref={ref}>
      {button('w-full')}
      {sticky && !soldOut && (
        <StickyAddToBag hidden={onScreen} name={line.name} price={line.unitPrice}>
          {button('px-lg')}
        </StickyAddToBag>
      )}
    </div>
  );
}
