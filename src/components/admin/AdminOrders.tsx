/**
 * Admin orders (PLAN C-45): status tabs with counts, search, a date filter, and a detail panel to
 * change status, add tracking, refund and keep notes.
 */
import { useState } from 'react';
import { ORDER_STATUS_LABELS, paymentText } from '@/lib/account';
import {
  askPickup,
  bookParcel,
  decidePayment,
  getAdminOrders,
  getParcelLabel,
  patchOrder,
  type AdminOrder,
  type OrderEdit,
} from '@/lib/api';
import {
  filterOrders,
  needsPaymentCheck,
  PARCEL_GRAMS,
  statusCounts,
  statusError,
  type StatusFilter,
} from '@/lib/admin';
import { formatDate, formatINR } from '@/lib/format';
import { ORDER_STATUSES } from '@/lib/schemas';
import { ErrorText, focusFirstInvalid } from '../islands/formKit';
import Modal from '../islands/Modal';
import { useLoad } from '../islands/useLoad';
import { setQuery, useUrlSearch } from '../islands/useUrlQuery';
import AdminGate from './AdminGate';
import { AdminSkeleton } from './AdminSkeleton';
import { card, cardTitle, Loaded, StatusChip } from './parts';
import { useSave } from './useSave';

const COURIERS = ['Delhivery', 'BlueDart', 'India Post', 'Shiprocket'];

/** `booksParcels`: a courier is connected (Delhivery). */
export default function AdminOrders({ booksParcels }: { booksParcels: boolean }) {
  return (
    <AdminGate loading="split">
      <Orders booksParcels={booksParcels} />
    </AdminGate>
  );
}

function Orders({ booksParcels }: { booksParcels: boolean }) {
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
    <Loaded from={loaded} shapes={<AdminSkeleton kind="split" />}>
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
                        {needsPaymentCheck(order) ? (
                          <span className="block font-medium text-error">Check the payment</span>
                        ) : (
                          order.paymentStatus === 'pending' && (
                            <span className="block">{paymentText(order)}</span>
                          )
                        )}
                        {order.parcel.problem && (
                          <span className="block font-medium text-error">Parcel problem</span>
                        )}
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
                booksParcels={booksParcels}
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
  booksParcels,
  onClose,
  onSaved,
}: {
  order: AdminOrder;
  booksParcels: boolean;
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
  const [grams, setGrams] = useState(String(PARCEL_GRAMS));
  const [gramsError, setGramsError] = useState('');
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
    const problems = await send(() => patchOrder(order.id, edit).then(showTracking), message);
    if (problems) {
      focusFirstInvalid(() => {
        setTrackingError(problems.awb ?? '');
        setStatusMessage(problems.status ?? '');
        setGramsError(problems.grams ?? '');
      });
      return;
    }
    setPicked(null);
    setGramsError('');
    onSaved();
  };
  /** A booking fills in the number, and a cancelled parcel takes it away. What was typed stays. */
  const showTracking = ({ tracking }: AdminOrder) => {
    if (!tracking) return setAwb((typed) => (typed === order.tracking?.awb ? '' : typed));
    setCourier(tracking.courier);
    setAwb(tracking.awb);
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
    else if (picked === 'packed' && (bookable || here)) pack();
    else void store({ ...typed, ...(picked && { status: picked }) }, `${order.id} saved`);
  };
  const markShipped = () => {
    if (blocked('shipped')) return;
    void store({ ...typed, status: 'shipped' }, `${order.id} marked as shipped`);
  };
  const bookable =
    booksParcels &&
    order.paymentStatus === 'paid' &&
    (order.status === 'new' || order.status === 'packed') &&
    !order.tracking &&
    order.items.some((item) => item.kind !== 'gift-card');
  const { booked } = order.parcel;
  /** Booked, and still in the shop. */
  const here = booked && (order.status === 'new' || order.status === 'packed');
  const bookNow = () => void ask(() => bookParcel(order.id, Number(grams)));
  const pack = () =>
    void store(
      { ...typed, status: 'packed', grams: Number(grams) },
      `${order.id} marked as packed`,
    );
  /** What went wrong with the courier is on the order then, not in the message. */
  const ask = async (question: () => Promise<AdminOrder>) => {
    const problems = await send(
      () => question().then(showTracking),
      `Delhivery was asked about ${order.id}`,
    );
    setGramsError(problems?.grams ?? '');
    if (problems?.grams) document.getElementById('order-grams')?.focus();
    if (!problems) onSaved();
  };
  const printLabel = () => {
    // Opened at once: browsers block a tab that opens by itself later.
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    void send(async () => {
      try {
        const { url } = await getParcelLabel(order.id);
        if (tab) tab.location.replace(url);
        else window.location.assign(url);
      } catch (error) {
        tab?.close();
        throw error;
      }
    }, `Label of ${order.id} opened`);
  };
  const refund = () => {
    setRefunding(false);
    void store({ ...typed, status: 'refunded' }, `${order.id} refunded`);
  };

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

      {order.paymentStatus === 'pending' && (order.status === 'new' || order.utr) && (
        // A number the customer has corrected fills the field again.
        <PaymentCheck key={order.utr} order={order} onSaved={onSaved} />
      )}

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
                  <span className="block text-charcoal-muted">
                    {item.kind === 'custom' ? (
                      <a
                        className="underline underline-offset-4"
                        href={`/admin/custom-orders/?request=${item.optionsLabel}`}
                      >
                        {item.optionsLabel}
                      </a>
                    ) : (
                      item.optionsLabel
                    )}
                  </span>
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
        {order.parcel.problem && (
          <p role="alert" className="field-error sm:col-span-2">
            {order.parcel.problem}
          </p>
        )}
        {here && (
          <div className="flex flex-col gap-sm font-body text-small text-charcoal-muted sm:col-span-2">
            <p>
              {order.status === 'new'
                ? 'The parcel is booked with Delhivery. Print the label, and press “Packed” once the box is ready: that asks for the pickup.'
                : `${order.parcel.pickup ?? ''} Print the label and stick it on the box. The order is marked as shipped by itself once Delhivery has fetched it.`}
            </p>
            <div className="flex flex-wrap gap-sm">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={printLabel}
                disabled={saving}
              >
                Print the label
              </button>
              {order.status === 'packed' && (
                <button
                  type="button"
                  className="btn btn-text"
                  onClick={() => void ask(() => askPickup(order.id))}
                  disabled={saving}
                >
                  Ask for a pickup again
                </button>
              )}
            </div>
          </div>
        )}
        {(bookable || (here && order.status === 'new')) && (
          <div className="sm:col-span-2">
            <label htmlFor="order-grams" className="field-label">
              Weight of the packed box, in grams
            </label>
            <div className="flex flex-wrap gap-sm">
              <input
                id="order-grams"
                className="field-input min-w-0 flex-1"
                inputMode="numeric"
                value={grams}
                aria-invalid={gramsError ? true : undefined}
                aria-describedby={gramsError ? 'order-grams-error' : 'order-grams-help'}
                onChange={(event) => setGrams(event.target.value.replace(/\D/g, ''))}
              />
              {order.status === 'new' && (
                <button
                  type="button"
                  className="btn btn-primary shrink-0"
                  onClick={pack}
                  disabled={saving}
                >
                  Packed
                </button>
              )}
              {bookable && (
                <button
                  type="button"
                  className="btn btn-secondary shrink-0"
                  onClick={bookNow}
                  disabled={saving}
                >
                  Book the parcel
                </button>
              )}
            </div>
            {gramsError ? (
              <p id="order-grams-error" className="field-error">
                {gramsError}
              </p>
            ) : (
              <p id="order-grams-help" className="mt-xs text-small text-charcoal-muted">
                {here
                  ? 'Correct the weight if the box is lighter or heavier.'
                  : 'The shop books the parcel by itself once the order is paid. To send it another way, type the tracking number below and press “Mark as shipped” once it has left.'}
              </p>
            )}
          </div>
        )}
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
        {/* A new tab, so what was typed here isn't lost. */}
        <a className="btn btn-text" href={`/bill/#${order.billToken}`} target="_blank">
          Open bill
        </a>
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
              {order.utr ? 'I have sent it back' : `Refund ${formatINR(order.total)}`}
            </button>
          </>
        }
      >
        {order.utr
          ? `First send ${formatINR(order.total)} back to ${order.customer.name} from your UPI or bank app: the shop can’t do that. Then this marks the order as refunded and emails them.`
          : `This sends ${formatINR(order.total)} back to ${order.customer.name} and emails them.`}{' '}
        It can’t be undone.
        {here && ' Its parcel is cancelled with Delhivery too.'}
        {booked &&
          !here &&
          ' Its parcel has left: look in Delhivery One whether it can still be sent back.'}
      </Modal>
    </section>
  );
}

/** For an order paid by hand: only the owner can see whether the money came. */
function PaymentCheck({ order, onSaved }: { order: AdminOrder; onSaved: () => void }) {
  const { save, saving } = useSave();
  const [utr, setUtr] = useState(order.utr ?? '');
  const [error, setError] = useState('');
  const decide = async (received: boolean) => {
    const problems = await save(
      // "Not received" is about the number the customer sent.
      () => decidePayment(order.id, received, received ? utr : order.utr!),
      received ? `${order.id} is paid` : `${order.customer.name} gets an email about the UTR`,
    );
    if (problems) focusFirstInvalid(() => setError(problems.utr ?? ''));
    onSaved();
  };
  return (
    <section
      aria-labelledby="payment-check-title"
      className="flex flex-col gap-sm rounded-md border border-champagne-gold p-md font-body text-small"
    >
      <h3 id="payment-check-title" className="font-medium text-burgundy">
        {order.utr ? 'Did this payment arrive?' : 'Not paid yet'}
      </h3>
      <p>
        {order.utr
          ? `Look in your bank app for exactly ${formatINR(order.total)} with this UTR. Never trust a screenshot, an SMS or a call.`
          : `The customer hasn’t sent a UTR. The shop cancels the order after 24 hours. If you see ${formatINR(order.total)} for ${order.id} in your bank app, type its UTR here.`}
        {order.status === 'cancelled' &&
          ' This order was already cancelled. If the money is there, press “Payment received” and then “Issue refund”.'}
      </p>
      <div>
        <label htmlFor="payment-utr" className="field-label">
          UTR
        </label>
        <input
          id="payment-utr"
          className="field-input"
          inputMode="numeric"
          autoComplete="off"
          value={utr}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'payment-utr-error' : undefined}
          onChange={(event) => {
            setUtr(event.target.value);
            setError('');
          }}
        />
        <ErrorText id="payment-utr-error" message={error} />
      </div>
      <div className="flex flex-wrap gap-sm">
        <button
          type="button"
          className="btn btn-primary"
          disabled={saving}
          onClick={() => void decide(true)}
        >
          Payment received
        </button>
        {order.utr && (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={saving}
            onClick={() => void decide(false)}
          >
            Not received
          </button>
        )}
      </div>
    </section>
  );
}
