/**
 * FaqExplorer — searchable, filterable FAQ. The category (`?category=`) and search text (`?q=`)
 * live in the URL, so a filtered view can be shared or reloaded. Answers are native <details>
 * elements, so they work and are crawlable without JavaScript.
 */
import { useMemo } from 'react';
import { ChevronDown, Search, X } from '@/lib/icons';
import {
  FAQ_CATEGORY_LABELS,
  filterFaq,
  parseFaqCategory,
  type FaqCategory,
  type FaqEntry,
} from '@/lib/faq';
import { FAQ_CATEGORIES } from '@/lib/schemas';
import { setQuery, useUrlSearch } from './useUrlQuery';

const chip =
  'inline-flex min-h-[44px] min-w-[44px] justify-center items-center rounded-full border px-md font-body text-small transition-colors duration-200 ease-brand';

export default function FaqExplorer({ entries }: { entries: FaqEntry[] }) {
  const search = useUrlSearch();
  const { category, query } = useMemo(() => {
    const params = new URLSearchParams(search);
    return { category: parseFaqCategory(params.get('category')), query: params.get('q') ?? '' };
  }, [search]);
  const results = useMemo(
    () => filterFaq(entries, { category, query }),
    [entries, category, query],
  );

  function update(next: { category?: FaqCategory | null; query?: string }) {
    const params = new URLSearchParams(window.location.search);
    const nextCategory = next.category === undefined ? category : next.category;
    const nextQuery = next.query === undefined ? query : next.query;
    if (nextCategory) params.set('category', nextCategory);
    else params.delete('category');
    if (nextQuery.trim()) params.set('q', nextQuery);
    else params.delete('q');
    setQuery(params);
  }

  const filtered = category !== null || query.trim() !== '';

  return (
    <div>
      <div className="relative max-w-[36rem]">
        <label htmlFor="faq-search" className="field-label">
          Search the FAQ
        </label>
        <Search
          size={18}
          strokeWidth={1.5}
          aria-hidden="true"
          focusable="false"
          className="pointer-events-none absolute bottom-[15px] left-md text-charcoal-muted"
        />
        <input
          id="faq-search"
          type="search"
          value={query}
          autoComplete="off"
          placeholder="Try “size”, “refund” or “glue”"
          onChange={(event) => update({ query: event.target.value })}
          className="field-input pl-[2.75rem]"
        />
      </div>

      <div className="mt-lg flex flex-wrap gap-sm" role="group" aria-label="Question categories">
        {[null, ...FAQ_CATEGORIES].map((value) => {
          const selected = category === value;
          return (
            <button
              key={value ?? 'all'}
              type="button"
              aria-pressed={selected}
              onClick={() => update({ category: value })}
              className={`${chip} ${
                selected
                  ? 'border-burgundy bg-burgundy text-parchment'
                  : 'border-blush-mauve bg-ivory text-charcoal hover:border-burgundy hover:text-burgundy'
              }`}
            >
              {value ? FAQ_CATEGORY_LABELS[value] : 'All'}
            </button>
          );
        })}
      </div>

      <p role="status" className="mt-lg font-body text-small text-charcoal-muted">
        {results.length} {results.length === 1 ? 'question' : 'questions'}
        {filtered && (
          <>
            {' · '}
            <button
              type="button"
              onClick={() => update({ category: null, query: '' })}
              className="inline-flex min-h-[44px] items-center underline decoration-champagne-gold underline-offset-4 hover:text-burgundy"
            >
              <X
                size={14}
                strokeWidth={1.5}
                aria-hidden="true"
                focusable="false"
                className="mr-xs"
              />
              Clear filters
            </button>
          </>
        )}
      </p>

      {results.length === 0 ? (
        <div className="mt-md rounded-md border border-blush-mauve bg-ivory p-lg">
          <h2 className="font-display text-h3-mobile text-burgundy sm:text-h3">
            No questions match that
          </h2>
          <p className="mt-sm font-body text-body text-charcoal-muted">
            Try fewer words, or{' '}
            <a
              href="/contact/"
              className="underline decoration-champagne-gold underline-offset-4 hover:text-burgundy"
            >
              write to us
            </a>{' '}
            and we will help.
          </p>
        </div>
      ) : (
        <div className="mt-md max-w-[48rem]">
          {results.map((entry) => (
            <details key={entry.id} className="group border-b border-champagne-gold/60">
              <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-md py-md font-body text-body font-medium text-charcoal transition-colors duration-200 ease-brand hover:text-burgundy [&::-webkit-details-marker]:hidden">
                <span>{entry.question}</span>
                <ChevronDown
                  size={20}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  focusable="false"
                  className="shrink-0 text-burgundy transition-transform duration-300 ease-brand group-open:rotate-180"
                />
              </summary>
              <p className="pr-lg pb-lg font-body text-body text-charcoal-muted">{entry.answer}</p>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
