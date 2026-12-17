/**
 * Mobile sticky bar: mirrors the selected variant's price and Add to bag while
 * the panel's own button is scrolled out of view. Rendered by
 * ProductPurchasePanel so it always shows the current selection.
 */
import { formatINR } from '@/lib/format';
import AddToBagButton, { type AddToBagButtonProps } from './AddToBagButton';

interface Props extends AddToBagButtonProps {
  hidden: boolean;
}

export default function StickyAddToBag({ hidden, ...bag }: Props) {
  return (
    <div
      aria-hidden={hidden}
      inert={hidden}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-champagne-gold bg-ivory px-base pt-sm pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-popover transition-transform duration-300 ease-brand lg:hidden ${hidden ? 'translate-y-full' : ''}`}
    >
      <div className="flex items-center gap-md">
        <div className="min-w-0">
          <p className="truncate font-body text-small text-charcoal">{bag.name}</p>
          <p className="font-body text-body font-medium text-burgundy tabular-nums">
            {formatINR(bag.unitPrice * (bag.qty ?? 1))}
          </p>
        </div>
        <AddToBagButton {...bag} className="ml-auto !w-auto shrink-0 px-lg" />
      </div>
    </div>
  );
}
