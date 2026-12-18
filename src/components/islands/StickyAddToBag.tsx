/**
 * Mobile sticky bar: the item's name, price and an add button (passed as children), shown
 * while the page's own button is scrolled out of view. Used by the product and bundle pages.
 */
import type { ReactNode } from 'react';
import { formatINR } from '@/lib/format';

interface Props {
  hidden: boolean;
  name: string;
  price: number;
  children: ReactNode;
}

export default function StickyAddToBag({ hidden, name, price, children }: Props) {
  return (
    <div
      aria-hidden={hidden}
      inert={hidden}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-champagne-gold bg-ivory px-base pt-sm pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-popover transition-transform duration-300 ease-brand lg:hidden ${hidden ? 'translate-y-full' : ''}`}
    >
      <div className="flex items-center gap-md">
        <div className="min-w-0">
          <p className="truncate font-body text-small text-charcoal">{name}</p>
          <p className="font-body text-body font-medium text-burgundy tabular-nums">
            {formatINR(price)}
          </p>
        </div>
        <div className="ml-auto shrink-0">{children}</div>
      </div>
    </div>
  );
}
