/**
 * AddToBagButton — adds the product card's default variant to the cart store,
 * opens the cart drawer and shows a success toast. Hydrated `client:idle` on
 * Astro cards (used directly inside the React ProductCard parity component).
 */
import { ShoppingBag } from '@/lib/icons';
import { lineKey } from '@/lib/product-card';
import type { NailSizes } from '@/lib/schemas';
import { addItem, limitMessage } from '@/stores/cart';
import { openCartDrawer, showToast } from '@/stores/ui';

export interface AddToBagButtonProps {
  productSlug: string;
  variantId: string;
  sku: string;
  name: string;
  image: string;
  optionsLabel: string;
  unitPrice: number;
  compareAtPrice?: number;
  stock: number;
  nailSizes?: NailSizes;
  /** Units to add (default 1). */
  qty?: number;
  /** Button text (default "Add to bag"). */
  label?: string;
  className?: string;
}

export default function AddToBagButton({
  productSlug,
  variantId,
  sku,
  name,
  image,
  optionsLabel,
  unitPrice,
  compareAtPrice,
  stock,
  nailSizes,
  qty = 1,
  label = 'Add to bag',
  className = '',
}: AddToBagButtonProps) {
  const soldOut = stock <= 0;

  function handleAdd() {
    if (soldOut) return;
    const added = addItem({
      key: lineKey({ productSlug, variantId, nailSizes }),
      kind: 'variant',
      productSlug,
      variantId,
      name,
      image,
      optionsLabel,
      sku,
      unitPrice,
      compareAtPrice,
      qty,
      stock,
      ...(nailSizes && { nailSizes }),
    });
    openCartDrawer();
    showToast(
      added ? `${name} added to your bag` : limitMessage(name),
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
      {soldOut ? 'Sold out' : label}
      {/* The visible words come first so voice users can say them (WCAG 2.5.3, Label in Name). */}
      <span className="sr-only">, {name}</span>
    </button>
  );
}
