/** Admin dashboard (PLAN C-42): what is waiting, takings, a 7/30-day chart, low stock, recent orders, best sellers. */
import { useState } from 'react';
import { getAdminOrders, getAdminSummary } from '@/lib/api';
import { needsPaymentCheck, salesSummary, topProducts } from '@/lib/admin';
import { storeConfig } from '@/lib/config';
import { formatDate, formatINR } from '@/lib/format';
import { useLoad } from '../islands/useLoad';
import AdminGate from './AdminGate';
import { AdminSkeleton } from './AdminSkeleton';
import { card, cardTitle, link, Loaded, Metric, StatusChip, td, th } from './parts';

const RANGES = [7, 30] as const;
const dayLabel = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Kolkata',
});

export default function AdminDashboard() {
  return (
    <AdminGate loading="dashboard">
      <Dashboard />
    </AdminGate>
  );
}

function Dashboard() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(7);
  const loaded = useLoad('dashboard', () => Promise.all([getAdminSummary(), getAdminOrders()]));

  return (
    <Loaded from={loaded} shapes={<AdminSkeleton kind="dashboard" />}>
      {([summary, orders]) => {
        const low = summary.lowStock;
        const best = topProducts(orders);
        const sales = salesSummary(orders, new Date(), days);
        const waiting = [
          {
            count: orders.filter(needsPaymentCheck).length,
            one: 'payment to check',
            many: 'payments to check',
            href: '/admin/orders/',
          },
          {
            count: orders.filter((o) => o.status === 'new' && o.paymentStatus === 'paid').length,
            one: 'new order',
            href: '/admin/orders/',
          },
          {
            count: summary.pendingReviews,
            one: 'review to read',
            many: 'reviews to read',
            href: '/admin/reviews/',
          },
          {
            count: summary.newCustomRequests,
            one: 'custom request',
            href: '/admin/custom-orders/',
          },
          { count: summary.openMessages, one: 'open message', href: '/admin/messages/' },
        ].filter(({ count }) => count > 0);
        const peak = Math.max(1, ...sales.series.map((day) => day.total));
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

            <section className={card} aria-labelledby="waiting-title">
              <h2 id="waiting-title" className={cardTitle}>
                Waiting for you
              </h2>
              {waiting.length === 0 ? (
                <p className="mt-sm font-body text-body text-charcoal-muted">Nothing right now.</p>
              ) : (
                <ul className="mt-xs flex flex-wrap gap-x-lg">
                  {waiting.map(({ count, one, many = `${one}s`, href }) => (
                    <li key={href}>
                      <a className={link} href={href}>
                        {count} {count === 1 ? one : many}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="grid grid-cols-2 gap-sm sm:gap-md xl:grid-cols-4">
              <Metric label="Takings" value={formatINR(sales.revenue)} note={`Last ${days} days`} />
              <Metric
                label="Orders"
                value={sales.orders}
                note="Paid, and not cancelled or refunded"
              />
              <Metric label="Average order" value={formatINR(sales.average)} />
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
                {sales.series.map((day) => (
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
                <span>{dayLabel.format(new Date(sales.series[0]!.date))}</span>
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
                    {low.slice(0, 5).map((variant) => (
                      <li
                        key={variant.variantId}
                        className="flex items-center justify-between gap-sm py-sm font-body text-small"
                      >
                        <span>
                          {variant.name}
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
    </Loaded>
  );
}
