/** Admin customers (PLAN C-46): search, a list built from orders, and a profile with notes. */
import { useState } from 'react';
import { useStore } from '@nanostores/react';
import type { AdminDemoOrder } from '@/lib/api';
import { customersFrom, type Customer } from '@/lib/admin';
import { formatDate, formatINR } from '@/lib/format';
import { adminStore, updateAdmin } from '@/stores/admin';
import { showToast } from '@/stores/ui';
import { setQuery, useUrlSearch } from '../islands/useUrlQuery';
import AdminGate from './AdminGate';
import { card, cardTitle, link, StatusChip } from './parts';
import { useAdminOrders } from './useAdmin';

export default function AdminCustomers({ demoOrders }: { demoOrders: AdminDemoOrder[] }) {
  const orders = useAdminOrders(demoOrders);
  const selected = new URLSearchParams(useUrlSearch()).get('customer');
  const [query, setQueryText] = useState('');

  const select = (email: string | null) => {
    setQuery(new URLSearchParams(email ? { customer: email } : {}));
    if (email) requestAnimationFrame(() => document.getElementById('customer-profile')?.focus());
  };

  return (
    <AdminGate>
      {() => {
        if (!orders) return <p className="font-body text-body">Loading…</p>;
        const customers = customersFrom(orders);
        const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const shown = customers.filter((c) =>
          words.every((w) => `${c.name} ${c.email} ${c.city} ${c.phone}`.toLowerCase().includes(w)),
        );
        const customer = customers.find((c) => c.email === selected);
        return (
          <div className="grid gap-lg lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
            <div className="flex min-w-0 flex-col gap-md">
              <div>
                <label htmlFor="customers-search" className="field-label">
                  Search customers
                </label>
                <input
                  id="customers-search"
                  type="search"
                  className="field-input"
                  placeholder="Name, email, city or phone"
                  value={query}
                  onChange={(event) => setQueryText(event.target.value)}
                />
              </div>
              <p role="status" className="font-body text-small text-charcoal-muted">
                {shown.length} {shown.length === 1 ? 'customer' : 'customers'}
              </p>
              <ul className="flex flex-col gap-sm">
                {shown.map((c) => (
                  <li key={c.email}>
                    <button
                      type="button"
                      onClick={() => select(c.email)}
                      aria-current={c.email === selected ? 'true' : undefined}
                      className="flex w-full flex-wrap items-center justify-between gap-sm rounded-md border border-blush-mauve bg-ivory p-base text-left hover:border-burgundy aria-[current=true]:border-burgundy"
                    >
                      <span className="font-body text-small">
                        <span className="font-medium text-burgundy">{c.name}</span>
                        <span className="block text-charcoal-muted">
                          {c.email} · {c.city}
                        </span>
                      </span>
                      <span className="flex items-center gap-sm font-body text-small">
                        {c.orders.length > 1 && <span className="badge badge-new">Repeat</span>}
                        <span>
                          {c.orders.length} {c.orders.length === 1 ? 'order' : 'orders'} ·{' '}
                          <span className="font-medium">{formatINR(c.spend)}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {customer ? (
              <Profile key={customer.email} customer={customer} onClose={() => select(null)} />
            ) : (
              <p className={`${card} h-fit font-body text-body text-charcoal-muted`}>
                Choose a customer to see their orders, sizes and notes.
              </p>
            )}
          </div>
        );
      }}
    </AdminGate>
  );
}

function Profile({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const saved = useStore(adminStore).customerNotes[customer.email] ?? '';
  const [notes, setNotes] = useState(saved);
  const save = () => {
    updateAdmin((state) => ({
      ...state,
      customerNotes: { ...state.customerNotes, [customer.email]: notes },
    }));
    showToast(`Notes saved for ${customer.name}`, 'success');
  };
  return (
    <section
      id="customer-profile"
      tabIndex={-1}
      aria-labelledby="customer-title"
      className={`${card} flex h-fit flex-col gap-md focus:outline-none`}
    >
      <div className="flex items-start justify-between gap-sm">
        <div>
          <h2 id="customer-title" className={cardTitle}>
            {customer.name}
          </h2>
          <p className="font-body text-small text-charcoal-muted">
            {customer.email} · {customer.phone} · {customer.city}
          </p>
        </div>
        <button type="button" className="btn btn-text" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="font-body text-small">
        Spent <strong className="font-medium">{formatINR(customer.spend)}</strong> across{' '}
        {customer.orders.length} {customer.orders.length === 1 ? 'order' : 'orders'}.
      </p>
      <div className="font-body text-small">
        <h3 className="font-medium text-burgundy">Orders</h3>
        <ul>
          {customer.orders.map((order) => (
            <li key={order.id} className="flex flex-wrap items-center justify-between gap-sm">
              <a className={link} href={`/admin/orders/?order=${order.id}`}>
                {order.id}
              </a>
              <span className="text-charcoal-muted">{formatDate(order.createdAt)}</span>
              <StatusChip status={order.status} />
              <span>{formatINR(order.total)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="font-body text-small">
        <h3 className="font-medium text-burgundy">Sizes ordered</h3>
        {customer.sizes.length ? (
          <ul className="mt-xs flex flex-wrap gap-xs">
            {customer.sizes.map((size) => (
              <li key={size} className="badge badge-soft">
                {size}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-charcoal-muted">No nail sets yet.</p>
        )}
      </div>
      <div>
        <label htmlFor="customer-notes" className="field-label">
          Notes (only the team sees these)
        </label>
        <textarea
          id="customer-notes"
          rows={3}
          maxLength={1000}
          className="field-input"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>
      <button type="button" className="btn btn-primary self-start" onClick={save}>
        Save notes
      </button>
    </section>
  );
}
