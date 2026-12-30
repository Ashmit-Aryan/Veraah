/**
 * AccountOrders — order history and detail for the signed-in shopper `?order=`
 * picks the order shown. Detail has a link to the bill, Reorder (current prices and stock) and
 * a way to ask for a return.
 */
import { useMemo } from 'react';
import { ORDER_STATUS_LABELS, paymentText } from '@/lib/account';
import { getMyCustomOrders, getMyOrders, messageOf } from '@/lib/api';
import { whileBusy } from '@/lib/busy-button';
import { customLabel } from '@/lib/custom-order';
import { formatDate, formatINR } from '@/lib/format';
import { rememberOrder } from '@/lib/order-handoff';
import type { AccountCustomOrder, AccountOrder } from '@/lib/schemas';
import { reorderItems, reorderMessage } from '@/stores/reorder';
import { openCartDrawer, showToast } from '@/stores/ui';
import { setQuery, useUrlSearch } from './useUrlQuery';
import { useAccountUser } from './useAccount';
import { LoadFailed, useLoad } from './useLoad';
import { box, ItemShape, Line, Lines, Loading, Shape } from './Skeleton';
import OrderTimeline from './OrderTimeline';

async function reorder(order: AccountOrder) {
  try {
    const result = await reorderItems(order.items);
    if (result.added + result.inBag > 0) openCartDrawer();
    const { text, tone } = reorderMessage(result);
    showToast(text, tone);
  } catch (error) {
    showToast(messageOf(error), 'error');
  }
}

const chip =
  'inline-flex items-center rounded-full border border-blush-mauve bg-parchment px-sm py-xs font-body text-small text-charcoal';

export default function AccountOrders() {
  const me = useAccountUser();
  const { data, error, reload } = useLoad(me.data ? 'orders' : null, () =>
    Promise.all([getMyOrders(), getMyCustomOrders()]),
  );
  const search = useUrlSearch();
  const selectedId = useMemo(() => new URLSearchParams(search).get('order'), [search]);

  if (me.error) return <LoadFailed error={me.error} onRetry={me.reload} />;
  if (error) return <LoadFailed error={error} onRetry={reload} />;

  const heading = (
    <h1 className="font-display text-display-mobile text-burgundy sm:text-display">Your orders.</h1>
  );
  if (!data) {
    return (
      <div>
        {heading}
        <OrdersShapes />
      </div>
    );
  }

  const [orders, requests] = data;
  const customSets = requests.length > 0 && <CustomSets requests={requests} />;

  if (orders.length === 0) {
    return (
      <div>
        {heading}
        <div className="mt-xl max-w-[32rem] rounded-md border border-blush-mauve bg-ivory p-lg">
          <h2 className="font-display text-h3-mobile text-burgundy sm:text-h3">No orders yet</h2>
          <p className="mt-sm font-body text-body text-charcoal-muted">
            Every order with the email address {me.data?.email} is shown here. If you ordered with
            another one, you can{' '}
            <a
              href="/track-order/"
              className="underline decoration-champagne-gold underline-offset-4 hover:text-burgundy"
            >
              track that order
            </a>{' '}
            with its number.
          </p>
          <a href="/shop/" className="btn btn-primary mt-lg">
            Shop all sets
          </a>
        </div>
        {customSets}
      </div>
    );
  }

  const order = orders.find((o) => o.id === selectedId) ?? orders[0];

  return (
    <div>
      {heading}
      <div className="mt-xl grid gap-xl lg:grid-cols-[18rem_1fr]">
        <nav aria-label="Your orders">
          <ul className="flex flex-col gap-sm">
            {orders.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  aria-current={o.id === order.id ? 'true' : undefined}
                  onClick={() => setQuery(new URLSearchParams({ order: o.id }))}
                  className={`flex min-h-[56px] w-full flex-col items-start rounded-md border p-md text-left font-body text-small transition-colors duration-200 ease-brand ${
                    o.id === order.id
                      ? 'border-burgundy bg-ivory'
                      : 'border-blush-mauve bg-parchment hover:border-burgundy'
                  }`}
                >
                  <span className="font-medium text-charcoal">{o.id}</span>
                  <span className="text-charcoal-muted">
                    {formatDate(o.createdAt)} · {formatINR(o.total)} ·{' '}
                    {ORDER_STATUS_LABELS[o.status]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <article
          aria-labelledby="order-title"
          className="rounded-md border border-blush-mauve bg-ivory p-lg"
        >
          <header className="flex flex-wrap items-center justify-between gap-sm">
            <div>
              <h2 id="order-title" className="font-display text-h2-mobile text-burgundy sm:text-h2">
                Order {order.id}
              </h2>
              <p className="font-body text-small text-charcoal-muted">
                Placed {formatDate(order.createdAt)}
              </p>
            </div>
            <span className={chip}>{ORDER_STATUS_LABELS[order.status]}</span>
          </header>

          <ul className="mt-lg divide-y divide-blush-mauve">
            {order.items.map((item) => (
              <li key={item.key} className="flex items-center gap-md py-md">
                <img
                  src={item.image}
                  alt=""
                  width="56"
                  height="70"
                  className="h-[70px] w-14 rounded-xs object-cover"
                />
                <div className="min-w-0 flex-1 font-body text-body">
                  <p className="font-medium text-charcoal">{item.name}</p>
                  {item.optionsLabel && (
                    <p className="text-small text-charcoal-muted">{item.optionsLabel}</p>
                  )}
                  <p className="text-small text-charcoal-muted">Qty {item.qty}</p>
                </div>
                <p className="font-body text-body tabular-nums">
                  {formatINR(item.unitPrice * item.qty)}
                </p>
              </li>
            ))}
          </ul>

          <dl className="mt-md grid grid-cols-[1fr_auto] gap-x-lg gap-y-xs font-body text-body text-charcoal-muted">
            <dt>Subtotal</dt>
            <dd className="tabular-nums">{formatINR(order.subtotal)}</dd>
            {order.discount > 0 && (
              <>
                <dt>Discount{order.promoCode ? ` (${order.promoCode})` : ''}</dt>
                <dd className="tabular-nums">−{formatINR(order.discount)}</dd>
              </>
            )}
            <dt>Shipping</dt>
            <dd className="tabular-nums">
              {order.shipping > 0 ? formatINR(order.shipping) : 'Free'}
            </dd>
            <dt className="font-medium text-charcoal">Total</dt>
            <dd className="font-medium text-charcoal tabular-nums">{formatINR(order.total)}</dd>
          </dl>

          <div className="mt-lg grid gap-lg sm:grid-cols-2">
            <section aria-labelledby="deliver-title">
              <h3
                id="deliver-title"
                className="font-display text-h3-mobile text-burgundy sm:text-h3"
              >
                Delivery
              </h3>
              <p className="mt-xs font-body text-body text-charcoal-muted">
                {order.shippingAddress ? (
                  <>
                    {order.shippingAddress.firstName} {order.shippingAddress.lastName}
                    <br />
                    {order.shippingAddress.street}
                    <br />
                    {order.shippingAddress.city}, {order.shippingAddress.state}{' '}
                    {order.shippingAddress.pin}
                  </>
                ) : (
                  'You weren’t signed in when you placed this order. To keep it private, the address and the bill are only in the emails about it.'
                )}
              </p>
              <p className="mt-xs font-body text-small text-charcoal-muted">
                Expected {order.etaLabel}
              </p>
            </section>
            <section aria-labelledby="pay-title">
              <h3 id="pay-title" className="font-display text-h3-mobile text-burgundy sm:text-h3">
                Payment
              </h3>
              <p className="mt-xs font-body text-body text-charcoal-muted">
                {order.paymentLabel} · {paymentText(order)}
              </p>
            </section>
          </div>

          <OrderTimeline steps={order.timeline} />

          <div className="mt-xl flex flex-col gap-sm sm:flex-row">
            {order.billToken && order.paymentStatus === 'pending' && order.status === 'new' && (
              <a href={`/pay/#${order.billToken}`} className="btn btn-primary min-h-[48px]">
                {order.utr ? 'See your payment' : `Pay ${formatINR(order.total)}`}
              </a>
            )}
            {order.billToken && (
              <a href={`/bill/#${order.billToken}`} className="btn btn-secondary min-h-[48px]">
                Download bill
              </a>
            )}
            {order.items.some((item) => item.kind !== 'custom') && (
              <button
                type="button"
                onClick={() => void whileBusy(() => reorder(order))}
                className="btn btn-primary min-h-[48px]"
              >
                Reorder
              </button>
            )}
            {order.status !== 'cancelled' && order.status !== 'refunded' && (
              <a
                href={`/returns/?order=${order.id}`}
                onClick={() =>
                  rememberOrder(order.id, order.customer?.email ?? me.data?.email ?? '')
                }
                className="btn btn-secondary min-h-[48px]"
              >
                Cancel or report a problem
              </a>
            )}
          </div>
        </article>
      </div>
      {customSets}
    </div>
  );
}

function CustomSets({ requests }: { requests: AccountCustomOrder[] }) {
  return (
    <section aria-labelledby="custom-title" className="mt-2xl">
      <h2 id="custom-title" className="font-display text-h2-mobile text-burgundy sm:text-h2">
        Your custom sets
      </h2>
      <ul className="mt-lg flex max-w-[44rem] flex-col gap-sm">
        {requests.map((request) => (
          <li
            key={request.id}
            className="flex flex-wrap items-center justify-between gap-sm rounded-md border border-blush-mauve bg-ivory p-md font-body text-small"
          >
            <span>
              <span className="font-medium text-charcoal">{request.id}</span>
              <span className="block text-charcoal-muted">
                {formatDate(request.createdAt)} · {customLabel(request)}
                {request.order && ` · Order ${request.order.id}`}
              </span>
            </span>
            {request.token ? (
              <a href={`/my-custom-order/#${request.token}`} className="btn btn-secondary">
                Open<span className="sr-only"> {request.id}</span>
              </a>
            ) : (
              <span className="text-charcoal-muted">Open it with the link in our email.</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

const OrdersShapes = () => (
  <Loading className="mt-xl grid gap-xl lg:grid-cols-[18rem_1fr]">
    <div className="flex flex-col gap-sm">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="rounded-md border border-blush-mauve bg-parchment p-md font-body text-small"
        >
          <Line className="w-1/3" />
          <Line className="w-4/5" />
        </div>
      ))}
    </div>
    <div className={box}>
      <Shape className="h-7 w-40" />
      <div className="my-lg flex flex-col gap-lg">
        <ItemShape picture="h-[70px] w-14" />
        <ItemShape picture="h-[70px] w-14" />
      </div>
      <Lines widths={['w-full', 'w-full', 'w-1/2', 'w-2/3', 'w-1/2']} />
    </div>
  </Loading>
);
