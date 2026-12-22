/** Admin inventory (PLAN C-44): every variant, All / Low stock filter, search, its count and the history. */
import { useRef, useState } from 'react';
import { getAdminProducts, getStockLog, saveStock } from '@/lib/api';
import { storeConfig } from '@/lib/config';
import { formatDate } from '@/lib/format';
import { Minus, Plus } from '@/lib/icons';
import { formatVariantOptions } from '@/lib/product-card';
import type { Variant } from '@/lib/schemas';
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
  const loaded = useLoad('inventory', () => Promise.all([getAdminProducts(), getStockLog()]));
  const lowFirst = new URLSearchParams(useUrlSearch()).get('show') === 'low';
  const [onlyLow, setOnlyLow] = useState<boolean | null>(null);
  const [query, setQueryText] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const showLow = onlyLow ?? lowFirst;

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
                ? `Showing ${limit} of ${rows.length} variants`
                : `${rows.length} variants`}
            </p>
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
                          <span className="block text-charcoal-muted">
                            {product.category === 'sets' ? formatVariantOptions(variant) : 'Tool'}
                            <span className="sm:hidden"> · {variant.sku}</span>
                          </span>
                        </td>
                        <td className={`${td} hidden whitespace-nowrap sm:table-cell`}>
                          {variant.sku}
                        </td>
                        <td className={`${td} w-px whitespace-nowrap`}>
                          <StockCell variant={variant} onSaved={loaded.reload} />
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

/** The count of one variant. − and + only change the number; "Save" stores it, as one change. */
function StockCell({ variant, onSaved }: { variant: Variant; onSaved: () => void }) {
  const { save: send, saving } = useSave();
  const [typed, setTyped] = useState<string | null>(null); // null: follows the stock
  const input = useRef<HTMLInputElement>(null);
  const value = typed ?? String(variant.stock);
  const count = /^\d+$/.test(value.trim()) ? Number(value) : null;
  const change = (next: number) => setTyped(next === variant.stock ? null : String(next));

  const save = async () => {
    if (count === null) return;
    const failed = await send(
      () => saveStock(variant.id, count, variant.stock),
      `${variant.sku}: ${count} left`,
    );
    if (!failed) {
      setTyped(null);
      input.current?.focus(); // the Save button goes away
    }
    onSaved(); // after a refusal too: a sale may have changed the count
  };

  return (
    <form
      noValidate
      className="flex items-center justify-center gap-xs"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <button
        type="button"
        className="btn-icon"
        aria-label={`One fewer ${variant.sku}`}
        disabled={!count}
        onClick={() => change((count ?? variant.stock) - 1)}
      >
        <Minus size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
      </button>
      <input
        ref={input}
        aria-label={`Stock of ${variant.sku}`}
        aria-invalid={count === null ? true : undefined}
        inputMode="numeric"
        className="field-input w-16 px-xs text-center tabular-nums"
        value={value}
        onChange={(event) => setTyped(event.target.value)}
      />
      <button
        type="button"
        className="btn-icon"
        aria-label={`One more ${variant.sku}`}
        onClick={() => change((count ?? variant.stock) + 1)}
      >
        <Plus size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
      </button>
      {typed !== null && count !== variant.stock && (
        <button type="submit" className="btn btn-primary" disabled={saving || count === null}>
          Save<span className="sr-only"> {variant.sku}</span>
        </button>
      )}
    </form>
  );
}
