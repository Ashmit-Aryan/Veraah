/** Admin dashboard (PLAN C-42): takings, a 7/30-day chart, low stock, recent orders, best sellers. */
import { useMemo, useState } from 'react';
import type { AdminDemoOrder } from '@/lib/api';
import { lowStock, salesSummary, topProducts } from '@/lib/admin';
import { storeConfig } from '@/lib/config';
import { formatDate, formatINR } from '@/lib/format';
import type { Product } from '@/lib/schemas';
import AdminGate from './AdminGate';
import { card, cardTitle, link, Metric, StatusChip, td, th } from './parts';
import { useAdminOrders, useAdminProducts } from './useAdmin';

const RANGES = [7, 30] as const;
const dayLabel = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Kolkata',
});

export default function AdminDashboard({
  demoOrders,
  catalogue,
}: {
  demoOrders: AdminDemoOrder[];
  catalogue: Product[];
}) {
  const orders = useAdminOrders(demoOrders);
  const products = useAdminProducts(catalogue);
  const [days, setDays] = useState<(typeof RANGES)[number]>(7);
  const summary = useMemo(
    () => (orders ? salesSummary(orders, new Date(), days) : null),
    [orders, days],
  );

  return (
    <AdminGate>
      {() => {
        if (!orders || !products || !summary)
          return <p className="font-body text-body">Loading…</p>;
        const low = lowStock(products, storeConfig.admin.lowStockThreshold);
        const peak = Math.max(1, ...summary.series.map((day) => day.total));
        const best = topProducts(orders);
        return (
          <div className="flex flex-col gap-lg">
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <p className="font-body text-body text-charcoal-muted">{formatDate(new Date())}</p>
              <div className="flex gap-xs" role="group" aria-label="Period">
                {RANGES.map((range) => (
                  <button
                    key={range}
                    type="button"
                    className="chip"
                    aria-pressed={days === range}
                    onClick={() => setDays(range)}
                  >
                    Last {range} days
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-sm sm:gap-md xl:grid-cols-4">
              <Metric
                label="Takings"
                value={formatINR(summary.revenue)}
                note={`Last ${days} days`}
              />
              <Metric
                label="Orders"
                value={summary.orders}
                note="Not counting cancelled or refunded"
              />
              <Metric label="Average order" value={formatINR(summary.average)} />
              <Metric
                label="Low stock"
                value={low.length}
                note={`Variants with ${storeConfig.admin.lowStockThreshold} or fewer left`}
              />
            </div>

            <section className={card} aria-labelledby="sales-title">
              <h2 id="sales-title" className={cardTitle}>
                Takings per day
              </h2>
              <ol className="mt-md flex h-40 items-end gap-[2px]">
                {summary.series.map((day) => (
                  <li key={day.date} className="flex h-full flex-1 flex-col justify-end">
                    <span className="sr-only">
                      {dayLabel.format(new Date(day.date))}: {formatINR(day.total)}
                    </span>
                    <span
                      aria-hidden="true"
                      title={`${dayLabel.format(new Date(day.date))}: ${formatINR(day.total)}`}
                      className="block rounded-t-xs bg-burgundy"
                      style={{ height: `${Math.max(2, (day.total / peak) * 100)}%` }}
                    />
                  </li>
                ))}
              </ol>
              <div
                className="mt-xs flex justify-between font-body text-small text-charcoal-muted"
                aria-hidden="true"
              >
                <span>{dayLabel.format(new Date(summary.series[0]!.date))}</span>
                <span>Today</span>
              </div>
            </section>

            <div className="grid gap-lg lg:grid-cols-2">
              <section className={card} aria-labelledby="recent-title">
                <h2 id="recent-title" className={cardTitle}>
                  Recent orders
                </h2>
                <div className="mt-sm overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className={th}>Order</th>
                        <th className={th}>Customer</th>
                        <th className={th}>Status</th>
                        <th className={`${th} text-right`}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.slice(0, 5).map((order) => (
                        <tr key={order.id}>
                          <td className={td}>
                            <a className={link} href={`/admin/orders/?order=${order.id}`}>
                              {order.id}
                            </a>
                          </td>
                          <td className={td}>{order.customer.name}</td>
                          <td className={td}>
                            <StatusChip status={order.status} />
                          </td>
                          <td className={`${td} text-right`}>{formatINR(order.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <a className={link} href="/admin/orders/">
                  All orders
                </a>
              </section>

              <section className={card} aria-labelledby="low-title">
                <h2 id="low-title" className={cardTitle}>
                  Low stock
                </h2>
                {low.length === 0 ? (
                  <p className="mt-sm font-body text-body text-charcoal-muted">
                    Everything is well stocked.
                  </p>
                ) : (
                  <ul className="mt-sm divide-y divide-blush-mauve/60">
                    {low.slice(0, 5).map(({ product, variant }) => (
                      <li
                        key={variant.id}
                        className="flex items-center justify-between gap-sm py-sm font-body text-small"
                      >
                        <span>
                          {product.name}
                          <span className="block text-charcoal-muted">{variant.sku}</span>
                        </span>
                        <span
                          className={`badge ${variant.stock === 0 ? 'badge-error' : 'badge-soft'}`}
                        >
                          {variant.stock === 0 ? 'Sold out' : `${variant.stock} left`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <a className={link} href="/admin/inventory/?show=low">
                  Inventory ({low.length} low)
                </a>
              </section>
            </div>

            <section className={card} aria-labelledby="top-title">
              <h2 id="top-title" className={cardTitle}>
                Best sellers
              </h2>
              <ol className="mt-sm divide-y divide-blush-mauve/60">
                {best.map((item, index) => (
                  <li
                    key={item.name}
                    className="flex justify-between gap-sm py-sm font-body text-small"
                  >
                    <span>
                      {index + 1}. {item.name}
                    </span>
                    <span className="text-charcoal-muted">{item.units} sold</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        );
      }}
    </AdminGate>
  );
}
