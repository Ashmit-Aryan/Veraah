/** Admin customers (PLAN C-46): search, a list built from orders, and a profile with notes. */
import { useState } from 'react';
import { forgetCustomer, getAdminCustomers, saveCustomerNote, type AdminCustomer } from '@/lib/api';
import { formatDate, formatINR } from '@/lib/format';
import { useLoad } from '../islands/useLoad';
import { setQuery, useUrlSearch } from '../islands/useUrlQuery';
import AdminGate from './AdminGate';
import { AdminSkeleton } from './AdminSkeleton';
import DeleteButton from './DeleteButton';
import { card, cardTitle, link, Loaded, StatusChip } from './parts';
import { useSave } from './useSave';

export default function AdminCustomers() {
  return (
    <AdminGate loading="split">
      <Customers />
    </AdminGate>
  );
}

function Customers() {
  const loaded = useLoad('customers', getAdminCustomers);
  const selected = new URLSearchParams(useUrlSearch()).get('customer');
  const [query, setQueryText] = useState('');

  const select = (email: string | null) => {
    setQuery(new URLSearchParams(email ? { customer: email } : {}));
    if (email) requestAnimationFrame(() => document.getElementById('customer-profile')?.focus());
  };

  return (
    <Loaded from={loaded} shapes={<AdminSkeleton kind="split" />}>
      {(customers) => {
        const typed = query.trim().toLowerCase();
        const words = typed.split(/\s+/).filter(Boolean);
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
              {/^\S+@\S+\.\S+$/.test(typed) && !customers.some((c) => c.email === typed) && (
                <div className="font-body text-small">
                  <p>
                    Nobody with this address has ordered. If its owner asks you to delete an account
                    or messages, do it here.
                  </p>
                  <ForgetButton email={typed} onDeleted={() => setQueryText('')} />
                </div>
              )}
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
              <Profile
                key={customer.email}
                customer={customer}
                onClose={() => select(null)}
                onSaved={loaded.reload}
                onDeleted={() => {
                  select(null);
                  loaded.reload();
                }}
              />
            ) : (
              <p className={`${card} h-fit font-body text-body text-charcoal-muted`}>
                Choose a customer to see their orders, sizes and notes.
              </p>
            )}
          </div>
        );
      }}
    </Loaded>
  );
}

/** For when a customer asks for it. */
function ForgetButton({ email, onDeleted }: { email: string; onDeleted: () => void }) {
  return (
    <DeleteButton
      name={`the account and messages of ${email}`}
      action={() => forgetCustomer(email)}
      onDeleted={onDeleted}
    >
      Only do this when the request came from this address. It deletes their account, messages,
      newsletter sign-up and your notes. Their orders and accepted custom orders stay complete: they
      are your sales records.
    </DeleteButton>
  );
}

function Profile({
  customer,
  onClose,
  onSaved,
  onDeleted,
}: {
  customer: AdminCustomer;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const [notes, setNotes] = useState(customer.note);
  const { save: send, saving } = useSave();
  const save = async () => {
    const done = `Notes saved for ${customer.name}`;
    if (!(await send(() => saveCustomerNote(customer.email, notes), done))) onSaved();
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
      <div className="flex flex-wrap gap-sm">
        <button
          type="button"
          className="btn btn-primary"
          disabled={saving}
          onClick={() => void save()}
        >
          Save notes
        </button>
        <ForgetButton email={customer.email} onDeleted={onDeleted} />
      </div>
    </section>
  );
}
