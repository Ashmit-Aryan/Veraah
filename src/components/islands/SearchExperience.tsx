/**
 * SearchExperience — /search/. The query lives in `?q=` (and `?sort=`), so a
 * search can be shared or reloaded. Results come from the pure `searchProducts`
 * over the catalog passed in by the page; typing is debounced 200 ms.
 */
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '@nanostores/react';
import { Search, X } from '@/lib/icons';
import {
  POPULAR_SEARCHES,
  SEARCH_SORTS,
  SEARCH_SORT_LABELS,
  searchProducts,
  suggestCollections,
  type SearchSort,
} from '@/lib/search';
import type { Collection, Product } from '@/lib/schemas';
import { clearRecentSearches, recentSearchesStore, rememberSearch } from '@/stores/search';
import ProductCard from './ProductCard';
import { setQuery, useUrlSearch } from './useUrlQuery';
import { useHydrated } from './useHydrated';

interface Props {
  products: Product[];
  collections: Collection[];
  /** Whether there are bundles to suggest. */
  bundles: boolean;
}

const chip =
  'inline-flex min-h-[44px] items-center rounded-full border border-blush-mauve bg-ivory px-md font-body text-small text-charcoal transition-colors duration-200 ease-brand hover:border-burgundy hover:text-burgundy';

export default function SearchExperience({ products, collections, bundles }: Props) {
  const search = useUrlSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const urlQuery = params.get('q') ?? '';
  const sortParam = params.get('sort');
  const sort: SearchSort = SEARCH_SORTS.find((s) => s === sortParam) ?? 'relevance';

  // `draft` is what the user is typing; null means "show the URL's query".
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? urlQuery;
  const hydrated = useHydrated();
  const recent = useStore(recentSearchesStore);

  // Debounce typing into the URL.
  useEffect(() => {
    if (draft === null || draft === urlQuery) return;
    const timer = setTimeout(() => {
      const next = new URLSearchParams(window.location.search);
      if (draft.trim())
        next.set('q', draft); // with the space at its end: another word may follow
      else next.delete('q');
      setQuery(next);
      setDraft(null);
    }, 200);
    return () => clearTimeout(timer);
  }, [draft, urlQuery]);

  // Only words that find something in the shop as it is today.
  const popular = useMemo(
    () => POPULAR_SEARCHES.filter((q) => searchProducts(products, collections, q).length > 0),
    [products, collections],
  );
  const term = urlQuery.trim();
  const results = useMemo(
    () => searchProducts(products, collections, term, sort),
    [products, collections, term, sort],
  );

  const run = (value: string) => {
    setDraft(null);
    const next = new URLSearchParams(window.location.search);
    if (value) next.set('q', value);
    else next.delete('q');
    setQuery(next);
    // Only searches the shopper chose (Enter or a chip) are remembered, not words typed on the way.
    if (value && searchProducts(products, collections, value, sort).length > 0)
      rememberSearch(value);
  };

  const changeSort = (value: SearchSort) => {
    const next = new URLSearchParams(window.location.search);
    if (value === 'relevance') next.delete('sort');
    else next.set('sort', value);
    setQuery(next);
  };

  return (
    <div>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          run(text.trim());
        }}
        className="relative"
      >
        <label htmlFor="search-input" className="sr-only">
          Search the catalog
        </label>
        <Search
          size={20}
          strokeWidth={1.5}
          aria-hidden="true"
          focusable="false"
          className="pointer-events-none absolute top-1/2 left-md -translate-y-1/2 text-charcoal-muted"
        />
        <input
          id="search-input"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Search sets, finishes, collections"
          value={text}
          onChange={(event) => setDraft(event.target.value)}
          className="field-input pr-14 pl-12"
        />
        {text && (
          <button
            type="button"
            className="btn-icon absolute top-1/2 right-xs -translate-y-1/2"
            aria-label="Clear search"
            onClick={() => run('')}
          >
            <X size={20} strokeWidth={1.5} aria-hidden="true" focusable="false" />
          </button>
        )}
      </form>

      {!term ? (
        <div className="mt-lg space-y-lg">
          {hydrated && recent.length > 0 && (
            <section aria-labelledby="recent-heading">
              <div className="flex items-center justify-between gap-md">
                <h2 id="recent-heading" className="font-body text-small font-medium text-charcoal">
                  Recent searches
                </h2>
                <button
                  type="button"
                  className="min-h-[44px] font-body text-small text-charcoal-muted underline underline-offset-4 hover:text-burgundy"
                  onClick={clearRecentSearches}
                >
                  Clear
                </button>
              </div>
              <ul className="flex flex-wrap gap-sm">
                {recent.map((q) => (
                  <li key={q}>
                    <button type="button" className={chip} onClick={() => run(q)}>
                      {q}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {popular.length > 0 && (
            <section aria-labelledby="popular-heading">
              <h2 id="popular-heading" className="font-body text-small font-medium text-charcoal">
                Popular
              </h2>
              <ul className="mt-xs flex flex-wrap gap-sm">
                {popular.map((q) => (
                  <li key={q}>
                    <button type="button" className={chip} onClick={() => run(q)}>
                      {q}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : (
        <div className="mt-lg">
          <div className="flex flex-wrap items-center justify-between gap-md">
            <p role="status" className="font-body text-body text-charcoal">
              {results.length} {results.length === 1 ? 'result' : 'results'} for &ldquo;{term}
              &rdquo;
            </p>
            {results.length > 1 && (
              <label className="flex items-center gap-sm font-body text-small text-charcoal">
                Sort by
                <select
                  className="field-input min-h-[44px] w-auto py-xs"
                  value={sort}
                  onChange={(event) => changeSort(event.target.value as SearchSort)}
                >
                  {SEARCH_SORTS.map((value) => (
                    <option key={value} value={value}>
                      {SEARCH_SORT_LABELS[value]}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {results.length > 0 ? (
            <ul className="mt-lg grid grid-cols-1 gap-lg sm:grid-cols-2 lg:grid-cols-3">
              {results.map((product, index) => (
                <li key={product.id}>
                  <ProductCard product={product} priority={index < 2} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-lg rounded-md border border-blush-mauve bg-ivory p-xl text-center">
              <h2 className="font-display text-h3-mobile text-burgundy sm:text-h3">
                No sets found
              </h2>
              <p className="mx-auto mt-sm max-w-prose font-body text-body text-charcoal-muted">
                {products.length > 0
                  ? 'Try a colour, a finish or a shape, or look at all sets.'
                  : 'New sets are on their way. Until then, we can make one only for you.'}
              </p>
              <ul className="mt-md flex flex-wrap justify-center gap-sm">
                {suggestCollections(collections, term).map((c) => (
                  <li key={c.slug}>
                    <a href={`/collections/${c.slug}/`} className={chip}>
                      {c.title}
                    </a>
                  </li>
                ))}
                {/* Search covers sets and tools only; bundles live on their own page. */}
                {bundles && (
                  <li>
                    <a href="/bundles/" className={chip}>
                      Bundles
                    </a>
                  </li>
                )}
              </ul>
              {products.length > 0 ? (
                <a href="/shop/" className="btn btn-primary mt-lg">
                  Show all sets
                </a>
              ) : (
                <a href="/custom-order/" className="btn btn-primary mt-lg">
                  Ask for a custom set
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
