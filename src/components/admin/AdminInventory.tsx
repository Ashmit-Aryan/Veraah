/**
 * Admin inventory (PLAN C-44): every tool, All / Low stock filter, search, its count and the
 * history. Nail sets are made to order, so they have no count. Any number of counts can be changed first and then saved with one button.
 */
import { useEffect, useState, type SyntheticEvent } from 'react';
import { getAdminProducts, getStockLog, messageOf, saveStock } from '@/lib/api';
import { storeConfig } from '@/lib/config';
import { formatDate, pluralize } from '@/lib/format';
import { Minus, Plus } from '@/lib/icons';
import type { Variant } from '@/lib/schemas';
import { ErrorText } from '../islands/formKit';
import { useLoad } from '../islands/useLoad';
import { useUrlSearch } from '../islands/useUrlQuery';
import AdminGate from './AdminGate';
import { card, cardTitle, Loaded, td, th } from './parts';
import { useSave } from './useSave';

const PAGE = 50;
const threshold = storeConfig.admin.lowStockThreshold;

export default function AdminInventory() {
  return (
    <AdminGate>
      <Inventory />
    </AdminGate>
  );
}

function Inventory() {
  const loaded = useLoad('inventory', () =>
    Promise.all([
      getAdminProducts().then((products) => products.filter((p) => p.category === 'tools')),
      getStockLog(),
    ]),
  );
  const lowFirst = new URLSearchParams(useUrlSearch()).get('show') === 'low';
  const [onlyLow, setOnlyLow] = useState<boolean | null>(null);
  const [query, setQueryText] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const showLow = onlyLow ?? lowFirst;
  // What was typed for each variant and isn't saved. Kept here, so a search doesn't lose it.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [refused, setRefused] = useState<string[]>([]);
  const { save: send, saving } = useSave();

  const variants = loaded.data?.[0].flatMap((product) => product.variants) ?? [];
  const changes = variants.filter((v) => typed[v.id] !== undefined && typed[v.id] !== `${v.stock}`);
  useWarnBeforeLeaving(changes.length > 0);

  const saveAll = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const wrong = changes.filter((v) => countOf(typed[v.id]!) === null);
    if (wrong.length > 0) {
      setRefused(wrong.map((v) => `${v.sku}: enter a whole number, 0 or more`));
      return;
    }
    if (changes.length === 0) return;
    const problems: string[] = [];
    const saved = new Map<string, string>();
    await send(
      async () => {
        const failures = await Promise.all(
          changes.map((v) =>
            saveStock(v.id, Number(typed[v.id]), v.stock).then(
              () => void saved.set(v.id, typed[v.id]!),
              (error: unknown) => {
                problems.push(`${v.sku}: ${messageOf(error)}`);
                return error;
              },
            ),
          ),
        );
        const failure = failures.find(Boolean);
        if (failure) throw failure;
      },
      `Saved ${pluralize(changes.length, 'change')}`,
    );
    setRefused(problems);
    // Kept: what was refused, and what was typed while saving.
    setTyped((now) =>
      Object.fromEntries(Object.entries(now).filter(([id, text]) => saved.get(id) !== text)),
    );
    loaded.reload();
  };

  return (
    <Loaded from={loaded}>
      {([products, stockLog]) => {
        const all = products.flatMap((product) =>
          product.variants.map((variant) => ({ product, variant })),
        );
        const low = all
          .filter(
            ({ product, variant }) => product.status === 'active' && variant.stock <= threshold,
          )
          .sort((a, b) => a.variant.stock - b.variant.stock);
        const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const rows = (showLow ? low : all).filter((row) => {
          const text = `${row.product.name} ${row.variant.sku}`.toLowerCase();
          return words.every((word) => text.includes(word));
        });
        return (
          <div className="flex flex-col gap-lg">
            <div className="flex flex-wrap items-end gap-md">
              <div className="flex gap-xs" role="group" aria-label="Show">
                <button
                  type="button"
                  className="chip"
                  aria-pressed={!showLow}
                  onClick={() => setOnlyLow(false)}
                >
                  All SKUs
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={showLow}
                  onClick={() => setOnlyLow(true)}
                >
                  Low stock ({low.length})
                </button>
              </div>
              <div className="min-w-[14rem] flex-1">
                <label htmlFor="inventory-search" className="field-label">
                  Search by product or SKU
                </label>
                <input
                  id="inventory-search"
                  type="search"
                  className="field-input"
                  value={query}
                  onChange={(event) => {
                    setQueryText(event.target.value);
                    setLimit(PAGE);
                  }}
                />
              </div>
            </div>
            <p role="status" className="font-body text-small text-charcoal-muted">
              {rows.length > limit
                ? `Showing ${limit} of ${rows.length} tools`
                : pluralize(rows.length, 'tool')}
            </p>
            <p className="font-body text-small text-charcoal-muted">
              Nail sets are made to order, so they have no count. To stop selling one, mark it Sold
              out on the{' '}
              <a className="text-burgundy underline" href="/admin/products/">
                Products
              </a>{' '}
              page.
            </p>
            <form noValidate className="contents" onSubmit={(event) => void saveAll(event)}>
              <div className={`${card} overflow-x-auto p-0 sm:p-0`}>
                <table className="w-full">
                  <thead>
                    <tr>
                      <th className={th}>Product</th>
                      <th className={`${th} hidden sm:table-cell`}>SKU</th>
                      <th className={`${th} w-px text-center whitespace-nowrap`}>In stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, limit).map((row) => {
                      const { product, variant } = row;
                      return (
                        <tr key={variant.id}>
                          <td className={`${td} w-full`}>
                            {product.name}
                            {variant.stock <= threshold && (
                              <span
                                className={`badge ml-xs ${variant.stock === 0 ? 'badge-error' : 'badge-soft'}`}
                              >
                                {variant.stock === 0 ? 'Sold out' : 'Low'}
                              </span>
                            )}
                            <span className="block text-charcoal-muted sm:hidden">
                              {variant.sku}
                            </span>
                          </td>
                          <td className={`${td} hidden whitespace-nowrap sm:table-cell`}>
                            {variant.sku}
                          </td>
                          <td className={`${td} w-px whitespace-nowrap`}>
                            <StockCell
                              variant={variant}
                              typed={typed[variant.id]}
                              onType={(text) => setTyped((now) => ({ ...now, [variant.id]: text }))}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {rows.length > limit && (
                <button
                  type="button"
                  className="btn btn-secondary self-start"
                  onClick={() => setLimit(limit + PAGE)}
                >
                  Show {Math.min(PAGE, rows.length - limit)} more
                </button>
              )}
              <div
                className={`${card} sticky bottom-20 z-20 shadow-popover lg:bottom-base`}
                role="group"
                aria-label="Unsaved changes"
              >
                <div className="flex flex-wrap items-center justify-between gap-sm">
                  <p role="status" className="font-body text-small text-charcoal">
                    {changes.length > 0
                      ? `${pluralize(changes.length, 'change')} not saved yet`
                      : 'Change any counts, then save them together.'}
                  </p>
                  <div className="flex flex-wrap gap-sm">
                    {changes.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-text"
                        onClick={() => {
                          setTyped({});
                          setRefused([]);
                        }}
                      >
                        Undo all
                      </button>
                    )}
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={saving || changes.length === 0}
                    >
                      Save all changes
                    </button>
                  </div>
                </div>
                {refused.map((problem) => (
                  <ErrorText key={problem} alert message={problem} />
                ))}
              </div>
            </form>

            <section className={card} aria-labelledby="history-title">
              <h2 id="history-title" className={cardTitle}>
                Stock changes
              </h2>
              {stockLog.length === 0 ? (
                <p className="mt-sm font-body text-body text-charcoal-muted">No changes yet.</p>
              ) : (
                <ul className="mt-sm divide-y divide-blush-mauve/60">
                  {stockLog.slice(0, 10).map((entry) => (
                    <li
                      key={`${entry.at}-${entry.variantId}`}
                      className="py-sm font-body text-small"
                    >
                      {entry.label}: {entry.from} → {entry.to}
                      <span className="block text-charcoal-muted">{formatDate(entry.at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        );
      }}
    </Loaded>
  );
}

const countOf = (typed: string) => (/^\d+$/.test(typed.trim()) ? Number(typed) : null);

/** The count of one variant. It only changes the number on the screen; "Save all changes" stores it. */
function StockCell({
  variant,
  typed,
  onType,
}: {
  variant: Variant;
  typed: string | undefined;
  onType: (typed: string) => void;
}) {
  const value = typed ?? String(variant.stock);
  const count = countOf(value);
  const step = (by: number) => onType(String((count ?? variant.stock) + by));

  return (
    <div className="flex items-center justify-center gap-xs">
      <button
        type="button"
        className="btn-icon"
        aria-label={`One fewer ${variant.sku}`}
        disabled={!count}
        onClick={() => step(-1)}
      >
        <Minus size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
      </button>
      <input
        aria-label={`Stock of ${variant.sku}`}
        aria-invalid={count === null ? true : undefined}
        inputMode="numeric"
        className={`field-input w-16 px-xs text-center tabular-nums ${count === variant.stock ? '' : 'border-burgundy font-medium text-burgundy'}`}
        value={value}
        onChange={(event) => onType(event.target.value)}
      />
      <button
        type="button"
        className="btn-icon"
        aria-label={`One more ${variant.sku}`}
        onClick={() => step(1)}
      >
        <Plus size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
      </button>
    </div>
  );
}

/** Asks before the page is left while there is something to lose. */
function useWarnBeforeLeaving(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);
}
