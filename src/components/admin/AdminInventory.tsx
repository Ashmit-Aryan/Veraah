/** Admin inventory (PLAN C-44): every variant, All / Low stock filter, search, − / + stock and history. */
import { useState } from 'react';
import { useStore } from '@nanostores/react';
import { lowStock, setStock, stockRows, type StockRow } from '@/lib/admin';
import { storeConfig } from '@/lib/config';
import { formatDate } from '@/lib/format';
import { Minus, Plus } from '@/lib/icons';
import type { Product } from '@/lib/schemas';
import { adminStore, updateAdmin } from '@/stores/admin';
import { showToast } from '@/stores/ui';
import { formatVariantOptions } from '@/lib/product-card';
import { useUrlSearch } from '../islands/useUrlQuery';
import AdminGate from './AdminGate';
import { card, cardTitle, td, th } from './parts';
import { useAdminProducts } from './useAdmin';

const PAGE = 50;
const threshold = storeConfig.admin.lowStockThreshold;

export default function AdminInventory({ catalogue }: { catalogue: Product[] }) {
  const products = useAdminProducts(catalogue);
  const { stockLog } = useStore(adminStore);
  const lowFirst = new URLSearchParams(useUrlSearch()).get('show') === 'low';
  const [onlyLow, setOnlyLow] = useState<boolean | null>(null);
  const [query, setQueryText] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const showLow = onlyLow ?? lowFirst;

  const adjust = ({ product, variant }: StockRow, next: number) => {
    const label = `${product.name} · ${variant.sku}`;
    updateAdmin((state) => setStock(state, variant, label, next));
    showToast(`${variant.sku}: ${Math.max(0, next)} left`);
  };

  return (
    <AdminGate>
      {() => {
        if (!products) return <p className="font-body text-body">Loading…</p>;
        const low = lowStock(products, threshold);
        const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const rows = (showLow ? low : stockRows(products)).filter((row) => {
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
                          <div className="flex items-center justify-center gap-xs">
                            <button
                              type="button"
                              className="btn-icon"
                              aria-label={`One fewer ${variant.sku}`}
                              disabled={variant.stock === 0}
                              onClick={() => adjust(row, variant.stock - 1)}
                            >
                              <Minus
                                size={18}
                                strokeWidth={1.5}
                                aria-hidden="true"
                                focusable="false"
                              />
                            </button>
                            <span className="w-8 text-center font-medium tabular-nums">
                              {variant.stock}
                            </span>
                            <button
                              type="button"
                              className="btn-icon"
                              aria-label={`One more ${variant.sku}`}
                              onClick={() => adjust(row, variant.stock + 1)}
                            >
                              <Plus
                                size={18}
                                strokeWidth={1.5}
                                aria-hidden="true"
                                focusable="false"
                              />
                            </button>
                          </div>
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
    </AdminGate>
  );
}
