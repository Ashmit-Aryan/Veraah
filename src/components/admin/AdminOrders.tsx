/**
 * Admin orders (PLAN C-45): status tabs with counts, search, a date filter, and a detail panel to
 * change status, add tracking, refund and keep notes.
 */
import { useState } from 'react';
import { ORDER_STATUS_LABELS } from '@/lib/account';
import { getAdminOrders, patchOrder, type AdminOrder, type OrderEdit } from '@/lib/api';
import { filterOrders, statusCounts, statusError, type StatusFilter } from '@/lib/admin';
import { formatDate, formatINR } from '@/lib/format';
import { ORDER_STATUSES } from '@/lib/schemas';
import { focusFirstInvalid } from '../islands/formKit';
import Modal from '../islands/Modal';
import { useLoad } from '../islands/useLoad';
import { setQuery, useUrlSearch } from '../islands/useUrlQuery';
import AdminGate from './AdminGate';
import { card, cardTitle, Loaded, StatusChip } from './parts';
import { useSave } from './useSave';

const COURIERS = ['Delhivery', 'BlueDart', 'India Post', 'Shiprocket'];

/** Cash is due at the door; anything else unpaid is a payment the provider hasn't confirmed. */
function paymentText({ status, paymentStatus, paymentLabel }: AdminOrder): string {
  if (paymentStatus === 'paid') return 'Paid';
  if (paymentStatus === 'refunded') return 'Refunded';
  if (status === 'cancelled') return 'Not paid';
  return /^cash/i.test(paymentLabel) ? 'Payment due on delivery' : 'Payment not confirmed';
}

export default function AdminOrders() {
  return (
    <AdminGate>
      <Orders />
    </AdminGate>
  );
}

function Orders() {
  const loaded = useLoad('orders', getAdminOrders);
  const search = useUrlSearch();
  const [status, setStatus] = useState<StatusFilter>('all');
  const [query, setQueryText] = useState('');
  const [from, setFrom] = useState('');
  const selectedId = new URLSearchParams(search).get('order');

  const select = (id: string | null) => {
    const params = new URLSearchParams(window.location.search);
    if (id) params.set('order', id);
    else params.delete('order');
    setQuery(params);
    if (id) requestAnimationFrame(() => document.getElementById('order-detail')?.focus());
  };

  return (
    <Loaded from={loaded}>
      {(orders) => {
        const counts = statusCounts(orders);
        const shown = filterOrders(orders, { status, query, from });
        const selected = orders.find((order) => order.id === selectedId);
        return (
          <div className="grid gap-lg lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
            <div className="flex min-w-0 flex-col gap-md">
              <div className="flex flex-wrap gap-xs" role="group" aria-label="Order status">
                {(['all', ...ORDER_STATUSES] as StatusFilter[]).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="chip"
                    aria-pressed={status === value}
                    onClick={() => setStatus(value)}
                  >
                    {value === 'all' ? 'All' : ORDER_STATUS_LABELS[value]} ({counts[value]})
                  </button>
                ))}
              </div>
              <div className="grid gap-sm sm:grid-cols-[minmax(0,1fr)_auto]">
                <div>
                  <label htmlFor="orders-search" className="field-label">
                    Search orders
                  </label>
                  <input
                    id="orders-search"
                    type="search"
                    className="field-input"
                    placeholder="Order number, name, email or city"
                    value={query}
                    onChange={(event) => setQueryText(event.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="orders-from" className="field-label">
                    Placed on or after
                  </label>
                  <input
                    id="orders-from"
                    type="date"
                    className="field-input"
                    value={from}
                    onChange={(event) => setFrom(event.target.value)}
                  />
                </div>
              </div>
              <p role="status" className="font-body text-small text-charcoal-muted">
                {shown.length} {shown.length === 1 ? 'order' : 'orders'}
              </p>
              <ul className="flex flex-col gap-sm">
                {shown.map((order) => (
                  <li key={order.id}>
                    <button
                      type="button"
                      onClick={() => select(order.id)}
                      aria-current={order.id === selectedId ? 'true' : undefined}
                      className="flex w-full flex-wrap items-center justify-between gap-sm rounded-md border border-blush-mauve bg-ivory p-base text-left transition-colors hover:border-burgundy aria-[current=true]:border-burgundy"
                    >
                      <span className="font-body text-small">
                        <span className="font-medium text-burgundy">{order.id}</span> ·{' '}
                        {order.customer.name}
                        <span className="block text-charcoal-muted">
                          {formatDate(order.createdAt)} · {order.customer.city}
                        </span>
                      </span>
                      <span className="flex items-center gap-sm">
                        <StatusChip status={order.status} />
                        <span className="font-body text-small font-medium">
                          {formatINR(order.total)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {selected ? (
              <OrderDetail
                key={selected.id}
                order={selected}
                onClose={() => select(null)}
                onSaved={loaded.reload}
              />
            ) : (
              <p className={`${card} h-fit font-body text-body text-charcoal-muted`}>
                Choose an order to see its details.
              </p>
            )}
          </div>
        );
      }}
    </Loaded>
  );
}

function OrderDetail({
  order,
  onClose,
  onSaved,
}: {
  order: AdminOrder;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { save: send, saving } = useSave();
  const [picked, setPicked] = useState<AdminOrder['status'] | null>(null); // null: as it is saved
  const status = picked ?? order.status;
  const [courier, setCourier] = useState(order.tracking?.courier ?? COURIERS[0]!);
  const [awb, setAwb] = useState(order.tracking?.awb ?? '');
  const [notes, setNotes] = useState(order.notes);
  const [refunding, setRefunding] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const a = order.shippingAddress;
  const closed = order.status === 'cancelled' || order.status === 'refunded';

  /** Shows the reason a status can't be saved, next to the field to fix; true when blocked. */
  const blocked = (to: AdminOrder['status']) => {
    const problem = statusError(order, to, awb);
    setTrackingError(problem?.field === 'awb' ? problem.message : '');
    setStatusMessage(problem?.field === 'status' ? problem.message : '');
    if (problem) document.getElementById(`order-${problem.field}`)?.focus();
    return problem !== null;
  };
  const store = async (edit: OrderEdit, message: string) => {
    const problems = await send(() => patchOrder(order.id, edit), message);
    if (problems) {
      focusFirstInvalid(() => {
        setTrackingError(problems.awb ?? '');
        setStatusMessage(problems.status ?? '');
      });
      return;
    }
    setPicked(null);
    onSaved();
  };
  const tracking = { courier, awb: awb.trim() };
  // Only what was changed here is sent: this page may be older than a change made somewhere else.
  const typed: OrderEdit = {
    ...(notes !== order.notes && { notes }),
    ...(tracking.awb &&
      (tracking.awb !== order.tracking?.awb || courier !== order.tracking.courier) &&
      tracking),
  };
  const save = () => {
    if (blocked(status)) return;
    // Refunding sends money back, so it is always asked twice.
    if (status === 'refunded' && order.status !== 'refunded') setRefunding(true);
    else void store({ ...typed, ...(picked && { status: picked }) }, `${order.id} saved`);
  };
  const markShipped = () => {
    if (blocked('shipped')) return;
    void store({ ...typed, status: 'shipped' }, `${order.id} marked as shipped`);
  };
  const refund = () => {
    setRefunding(false);
    void store({ ...typed, status: 'refunded' }, `${order.id} refunded`);
  };
  const cash = /^cash/i.test(order.paymentLabel);

  return (
    <section
      id="order-detail"
      tabIndex={-1}
      aria-labelledby="order-detail-title"
      className={`${card} flex h-fit flex-col gap-md focus:outline-none`}
    >
      <div className="flex items-start justify-between gap-sm">
        <div>
          <h2 id="order-detail-title" className={cardTitle}>
            {order.id}
          </h2>
          <p className="font-body text-small text-charcoal-muted">
            {formatDate(order.createdAt)} · {order.paymentLabel} · {paymentText(order)}
          </p>
        </div>
        <button type="button" className="btn btn-text" onClick={onClose}>
          Close
        </button>
      </div>

      <div>
        <label htmlFor="order-status" className="field-label">
          Status
        </label>
        <select
          id="order-status"
          className="field-input"
          value={status}
          aria-invalid={statusMessage ? true : undefined}
          aria-describedby={statusMessage ? 'order-status-error' : undefined}
          onChange={(event) => {
            const next = event.target.value as AdminOrder['status'];
            setPicked(next === order.status ? null : next);
          }}
        >
          {ORDER_STATUSES.map((value) => (
            <option key={value} value={value}>
              {ORDER_STATUS_LABELS[value]}
            </option>
          ))}
        </select>
        {statusMessage && (
          <p id="order-status-error" className="field-error">
            {statusMessage}
          </p>
        )}
      </div>

      <div className="font-body text-small">
        <h3 className="font-medium text-burgundy">Customer</h3>
        <p>
          {order.customer.name} · {order.customer.email} · {order.customer.phone}
        </p>
        <p className="text-charcoal-muted">
          {a.street}, {a.city}, {a.state} {a.pin}
        </p>
      </div>

      <div className="font-body text-small">
        <h3 className="font-medium text-burgundy">Items</h3>
        <ul>
          {order.items.map((item) => (
            <li key={item.key} className="flex justify-between gap-sm py-xs">
              <span>
                {item.qty} × {item.name}
                {item.optionsLabel && (
                  <span className="block text-charcoal-muted">{item.optionsLabel}</span>
                )}
              </span>
              <span>{formatINR(item.unitPrice * item.qty)}</span>
            </li>
          ))}
        </ul>
        <p className="flex justify-between border-t border-blush-mauve/60 pt-xs font-medium">
          <span>Total</span>
          <span>{formatINR(order.total)}</span>
        </p>
      </div>

      <fieldset className="grid gap-sm sm:grid-cols-2">
        <legend className="mb-xs font-body text-small font-medium text-burgundy">Tracking</legend>
        <div>
          <label htmlFor="order-courier" className="field-label">
            Courier
          </label>
          <select
            id="order-courier"
            className="field-input"
            value={courier}
            onChange={(event) => setCourier(event.target.value)}
          >
            {COURIERS.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="order-awb" className="field-label">
            Tracking number
          </label>
          <input
            id="order-awb"
            className="field-input"
            value={awb}
            aria-invalid={trackingError ? true : undefined}
            aria-describedby={trackingError ? 'order-awb-error' : undefined}
            onChange={(event) => setAwb(event.target.value)}
          />
          {trackingError && (
            <p id="order-awb-error" className="field-error">
              {trackingError}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-sm sm:col-span-2">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={markShipped}
            disabled={closed || saving}
          >
            Mark as shipped
          </button>
        </div>
      </fieldset>

      <div>
        <label htmlFor="order-notes" className="field-label">
          Internal notes
        </label>
        <textarea
          id="order-notes"
          rows={3}
          className="field-input"
          value={notes}
          maxLength={1000}
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>

      <div className="flex flex-wrap gap-sm">
        <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
          Save changes
        </button>
        {order.paymentStatus === 'paid' && (
          <button type="button" className="btn btn-text" onClick={() => setRefunding(true)}>
            Issue refund
          </button>
        )}
      </div>

      <Modal
        open={refunding}
        onClose={() => setRefunding(false)}
        title={`Refund ${order.id}?`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setRefunding(false)}>
              Keep the order
            </button>
            <button type="button" className="btn btn-primary" onClick={refund}>
              Refund {formatINR(order.total)}
            </button>
          </>
        }
      >
        {cash
          ? `This order was paid in cash, so you return ${formatINR(order.total)} to ${order.customer.name} yourself. They are emailed that you will write to arrange it.`
          : `This sends ${formatINR(order.total)} back to ${order.customer.name} and emails them.`}{' '}
        It can’t be undone.
      </Modal>
    </section>
  );
}
