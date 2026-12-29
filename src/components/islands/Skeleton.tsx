/**
 * What a page shows while its data is on the way: grey shapes of what is coming, in the same size and
 * place, so nothing jumps when it arrives. Screen readers hear “Loading…” once instead of the shapes.
 */
import type { ReactNode } from 'react';

/** One grey shape. Give it the size of what it stands for. */
export const Shape = ({ className = '' }: { className?: string }) => (
  <span className={`skeleton block ${className}`} />
);

/** A line of text: as tall as one, with a thinner shape in it. */
export const Line = ({ className = 'w-full' }: { className?: string }) => (
  <span className="flex h-[1.7em] items-center">
    <Shape className={`h-[0.8em] ${className}`} />
  </span>
);

export const Lines = ({ widths }: { widths: string[] }) => (
  <span className="block font-body text-body">
    {widths.map((width, i) => (
      <Line key={i} className={width} />
    ))}
  </span>
);

/** Holds the shapes of one page or part. */
export const Loading = ({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) => (
  <div role="status" className={className}>
    <span className="sr-only">Loading…</span>
    <div aria-hidden="true" className="contents">
      {children}
    </div>
  </div>
);

export const box = 'rounded-md border border-blush-mauve bg-ivory p-lg';

/** The size of ProductCard. */
export const ProductCardShape = () => (
  <div className="flex h-full flex-col rounded-md border border-blush-mauve bg-ivory p-md">
    <Shape className="aspect-[4/5] w-full" />
    <div className="flex flex-col gap-xs pt-md font-body text-small">
      <Line className="w-2/3" />
      <span className="flex min-h-[44px] items-center">
        <Shape className="h-[0.8em] w-4/5" />
      </span>
      <Line className="w-1/3" />
    </div>
    <Shape className="mt-md h-12 w-full lg:h-13" />
  </div>
);

/** A label with its field. */
export const FieldShape = () => (
  <div>
    <Shape className="mb-2.5 h-2.5 w-24" />
    <Shape className="h-12 w-full" />
  </div>
);

/** One line of a bag or an order: the picture, the name and options, the price. */
export const ItemShape = ({ picture }: { picture: string }) => (
  <div className="flex gap-md">
    <Shape className={`shrink-0 ${picture}`} />
    <div className="min-w-0 flex-1 font-body text-small">
      <Line className="w-3/4" />
      <Line className="w-1/2" />
      <Line className="w-1/4" />
    </div>
    <Shape className="h-4 w-14 shrink-0" />
  </div>
);
