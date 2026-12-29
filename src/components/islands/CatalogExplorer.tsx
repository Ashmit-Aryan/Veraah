/**
 * CatalogExplorer — filterable, sortable product grid for /shop/ and the
 * collection pages. Filters/sort/category live in the URL query so a reload (or
 * shared link) restores them: the first render matches the prerendered HTML,
 * then the query is applied on the client. All products arrive as props (the
 * catalogue is small and static), so filtering is instant and client-side.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Filter, X } from '@/lib/icons';
import {
  PAGE_SIZE,
  SORTS,
  SORT_LABELS,
  activeFilterCount,
  emptyFilters,
  filterProducts,
  filtersFromParams,
  filtersToParams,
  type CatalogFilters,
  shapesOf,
  type SortKey,
} from '@/lib/catalog-filter';
import { pluralize } from '@/lib/format';
import type { PriceRange } from '@/lib/price-scale';
import { LENGTHS, type Product } from '@/lib/schemas';
import CatalogFilterPanel, { type FilterOptions } from './CatalogFilterPanel';
import ProductCard from './ProductCard';
import { useDialog } from './useDialog';
import { setQuery, useUrlSearch } from './useUrlQuery';

interface Props {
  products: Product[];
  /** Show the Sets / Tools switch (the Shop page); collection pages are sets only. */
  allowTools?: boolean;
}

function EmptyCatalogue({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-lg py-2xl text-center">
      <img
        src="/illustrations/empty/empty-search.svg"
        alt=""
        width="200"
        height="160"
        aria-hidden="true"
        className="h-32 w-auto"
      />
      <h2 className="mt-md font-display text-h3-mobile text-burgundy sm:text-h3">{title}</h2>
      {children}
    </div>
  );
}

export default function CatalogExplorer({ products, allowTools = false }: Props) {
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeSheetRef = useRef<HTMLButtonElement>(null);
  const closeSheet = () => setSheetOpen(false);
  useDialog(sheetOpen, closeSheet, sheetRef, closeSheetRef);

  const search = useUrlSearch();
  // The price being dragged. The list follows it at once, the URL a moment after the last move:
  // Safari allows only so many URL changes.
  const [dragged, setDragged] = useState<{ price: PriceRange | null } | null>(null);
  const filters: CatalogFilters = useMemo(() => {
    const fromUrl = filtersFromParams(new URLSearchParams(search), products);
    return { ...fromUrl, ...(!allowTools && { category: 'sets' }), ...dragged };
  }, [search, allowTools, products, dragged]);

  const update = (next: CatalogFilters) => {
    setDragged(null);
    setQuery(filtersToParams(next));
    setVisible(PAGE_SIZE);
  };
  const dragPrice = (price: PriceRange | null) => {
    setDragged({ price });
    setVisible(PAGE_SIZE);
  };
  useEffect(() => {
    if (!dragged) return;
    const timer = setTimeout(() => {
      setQuery(filtersToParams(filters));
      setDragged(null);
    }, 200);
    return () => clearTimeout(timer);
  }, [dragged, filters]);

  const inCategory = useMemo(
    () => products.filter((product) => product.category === filters.category),
    [products, filters.category],
  );
  const options: FilterOptions = useMemo(
    () => ({
      shapes: shapesOf(inCategory),
      lengths: LENGTHS.filter((v) => inCategory.some((p) => p.lengths.includes(v))),
      colours: [...new Set(inCategory.map((p) => p.colorFamily))],
      finishes: [...new Set(inCategory.map((p) => p.finish))],
    }),
    [inCategory],
  );

  const matches = useMemo(() => filterProducts(products, filters), [products, filters]);
  const shown = matches.slice(0, visible);
  const others = products.filter((product) => !shown.includes(product));
  const activeCount = activeFilterCount(filters);
  const noun = filters.category === 'tools' ? 'tool' : 'set';
  const showAttributes = filters.category === 'sets';
  const nothingYet = inCategory.length === 0; // no filter to blame

  const switcher = allowTools && products.length > 0 && (
    <div className="mb-md flex gap-sm" role="group" aria-label="Product type">
      {(['sets', 'tools'] as const).map((category) => (
        <button
          key={category}
          type="button"
          className="chip"
          aria-pressed={filters.category === category}
          onClick={() => update(emptyFilters(category))}
        >
          {category === 'sets' ? 'Nail sets' : 'Tools'}
        </button>
      ))}
    </div>
  );
  // Nothing to filter or sort: only what the shopper can do instead.
  if (nothingYet) {
    return (
      <div>
        {switcher}
        <EmptyCatalogue title="New ones are on their way">
          <p className="mt-sm max-w-prose font-body text-body text-charcoal-muted">
            There are no {noun}s here yet.
            {noun === 'set' && ' Until then, we can paint one only for you.'}
          </p>
          {noun === 'set' ? (
            <a href="/custom-order/" className="btn btn-primary mt-lg">
              Ask for a custom set
            </a>
          ) : (
            <button
              type="button"
              className="btn btn-primary mt-lg"
              onClick={() => update(emptyFilters('sets'))}
            >
              See the nail sets
            </button>
          )}
        </EmptyCatalogue>
      </div>
    );
  }

  const panel = (
    <CatalogFilterPanel
      filters={filters}
      options={options}
      showAttributes={showAttributes}
      onChange={update}
      onPrice={dragPrice}
    />
  );
  const clearFilters = () => update({ ...emptyFilters(filters.category), sort: filters.sort });

  return (
    <div className="lg:grid lg:grid-cols-[16rem_1fr] lg:gap-xl">
      <aside className="hidden lg:block" aria-label="Filters">
        <div className="sticky top-[6rem] max-h-[calc(100dvh-7rem)] overflow-y-auto pr-xs">
          <div className="mb-md flex items-center justify-between">
            <h2 className="font-display text-h3 text-burgundy">Filters</h2>
            {activeCount > 0 && (
              <button type="button" className="btn btn-text min-h-[44px]" onClick={clearFilters}>
                Clear all
              </button>
            )}
          </div>
          {panel}
        </div>
      </aside>

      <div>
        {switcher}

        <div className="flex flex-wrap items-center justify-between gap-md border-b border-blush-mauve pb-md">
          <p aria-live="polite" className="font-body text-small text-charcoal-muted">
            Showing {shown.length} of {pluralize(matches.length, noun)}
          </p>
          <div className="flex max-w-full items-center gap-sm">
            <button
              type="button"
              className="btn btn-secondary min-h-[44px] shrink-0 lg:hidden"
              aria-haspopup="dialog"
              onClick={() => setSheetOpen(true)}
            >
              <Filter size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
              Filters{activeCount > 0 ? ` (${activeCount})` : ''}
            </button>
            <label className="sr-only" htmlFor="catalog-sort">
              Sort products
            </label>
            <select
              id="catalog-sort"
              className="field-input w-auto min-w-0"
              value={filters.sort}
              onChange={(event) => update({ ...filters, sort: event.target.value as SortKey })}
            >
              {SORTS.map((sort) => (
                <option key={sort} value={sort}>
                  Sort: {SORT_LABELS[sort]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {matches.length === 0 ? (
          <EmptyCatalogue title={`No ${noun}s match those filters`}>
            <p className="mt-sm max-w-prose font-body text-body text-charcoal-muted">
              Try clearing a filter to explore the full hand-painted range.
            </p>
            <button type="button" className="btn btn-primary mt-lg" onClick={clearFilters}>
              Clear filters
            </button>
          </EmptyCatalogue>
        ) : (
          <>
            <h2 className="sr-only">Products</h2>
            <ul className="mt-lg grid grid-cols-2 gap-x-base gap-y-xl lg:grid-cols-3 lg:gap-lg">
              {shown.map((product, index) => (
                <li key={product.slug}>
                  {/* The first row on a phone is the largest thing on screen: fetch it first. */}
                  <ProductCard product={product} priority={index < 2} />
                </li>
              ))}
            </ul>
          </>
        )}

        {/* Search engines follow links and press no buttons: these lead them to every product. */}
        <ul hidden>
          {others.map(({ slug, name }) => (
            <li key={slug}>
              <a href={`/products/${slug}/`}>{name}</a>
            </li>
          ))}
        </ul>

        {matches.length > shown.length && (
          <div className="mt-xl flex justify-center">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setVisible((count) => count + PAGE_SIZE)}
            >
              Load more {noun}s
            </button>
          </div>
        )}
      </div>

      {sheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end lg:hidden">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Close filters"
            className="absolute inset-0 cursor-default bg-deep-oxblood/60"
            onClick={closeSheet}
          />
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="filter-sheet-title"
            tabIndex={-1}
            className="relative flex max-h-[85dvh] w-full animate-fade-up flex-col rounded-t-lg border-t border-champagne-gold bg-ivory focus:outline-none"
          >
            <header className="flex items-center justify-between border-b border-blush-mauve px-lg py-md">
              <h2 id="filter-sheet-title" className="font-display text-h3-mobile text-burgundy">
                Filter {noun}s
              </h2>
              <button
                ref={closeSheetRef}
                type="button"
                className="btn-icon -mr-sm"
                aria-label="Close filters"
                onClick={closeSheet}
              >
                <X size={24} strokeWidth={1.5} aria-hidden="true" focusable="false" />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto px-lg py-md">{panel}</div>
            <footer className="flex gap-sm border-t border-blush-mauve p-lg">
              <button
                type="button"
                className="btn btn-secondary flex-1"
                disabled={activeCount === 0}
                onClick={clearFilters}
              >
                Reset
              </button>
              <button type="button" className="btn btn-primary flex-1" onClick={closeSheet}>
                Show {pluralize(matches.length, noun)}
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
