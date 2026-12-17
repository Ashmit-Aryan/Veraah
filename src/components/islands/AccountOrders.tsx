/**
 * AccountOrders — order history and detail for the signed-in shopper (mock sign-in). `?order=`
 * picks the order shown. Detail has a downloadable invoice, Reorder (current prices and stock) and
 * a way to ask for a return.
 */
import { useMemo } from 'react';
import { getProduct } from '@/lib/api';
import { ORDER_STATUS_LABELS } from '@/lib/account';
import { formatDate, formatINR } from '@/lib/format';
import { buildInvoiceHtml, invoiceFileName } from '@/lib/invoice';
import { getVariantAddData } from '@/lib/product-card';
import type { Order } from '@/lib/schemas';
import { addItem } from '@/stores/cart';
import { openCartDrawer, showToast } from '@/stores/ui';
import { setQuery, useUrlSearch } from './useUrlQuery';
import { useAccountOrders, useAccountUser } from './useAccount';
import { Check } from '@/lib/icons';

function downloadInvoice(order: Order) {
  const blob = new Blob([buildInvoiceHtml(order)], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = invoiceFileName(order);
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Put the same sets back in the bag at today's price and stock, then open the drawer. */
async function reorder(order: Order) {
  let added = 0;
  let missing = 0;
  for (const item of order.items) {
    const product = item.productSlug ? await getProduct(item.productSlug) : null;
    const variant = product?.variants.find((v) => v.id === item.variantId);
    if (!product || !variant || variant.stock <= 0) {
      missing += 1;
      continue;
    }
    const data = getVariantAddData(product, variant);
    const ok = addItem({
      key: `${data.productSlug}:${data.variantId}`,
      kind: 'variant',
      ...data,
      qty: item.qty,
    });
    if (ok) added += 1;
    else missing += 1;
  }
  if (added > 0) openCartDrawer();
  const text =
    added > 0
      ? `${added} ${added === 1 ? 'set' : 'sets'} added to your bag${missing ? `; ${missing} no longer available` : ''}`
      : 'Those sets are no longer available';
  showToast(text, added > 0 ? 'success' : 'error');
}

const chip =
  'inline-flex items-center rounded-full border border-blush-mauve bg-parchment px-sm py-xs font-body text-small text-charcoal';

export default function AccountOrders() {
  const user = useAccountUser();
  const orders = useAccountOrders(user?.email);
  const search = useUrlSearch();
  const selectedId = useMemo(() => new URLSearchParams(search).get('order'), [search]);

  if (!user || orders === null) return <div className="min-h-[24rem]" aria-busy="true" />;

  const heading = (
    <h1 className="font-display text-display-mobile text-burgundy sm:text-display">Your orders.</h1>
  );

  if (orders.length === 0) {
    return (
      <div>
        {heading}
        <div className="mt-xl max-w-[32rem] rounded-md border border-blush-mauve bg-ivory p-lg">
          <h2 className="font-display text-h3-mobile text-burgundy sm:text-h3">No orders yet</h2>
          <p className="mt-sm font-body text-body text-charcoal-muted">
            We can’t find an order for {user.email} on this device. Orders placed with another email
            are not shown here.
          </p>
          <a href="/shop/" className="btn btn-primary mt-lg">
            Shop all sets
          </a>
        </div>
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
            {order.codFee > 0 && (
              <>
                <dt>Cash on Delivery fee</dt>
                <dd className="tabular-nums">{formatINR(order.codFee)}</dd>
              </>
            )}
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
                {order.shippingAddress.firstName} {order.shippingAddress.lastName}
                <br />
                {order.shippingAddress.street}
                <br />
                {order.shippingAddress.city}, {order.shippingAddress.state}{' '}
                {order.shippingAddress.pin}
              </p>
              <p className="mt-xs font-body text-small text-charcoal-muted">
                Expected {order.etaLabel}
              </p>
            </section>
            <section aria-labelledby="pay-title">
              <h3 id="pay-title" className="font-display text-h3-mobile text-burgundy sm:text-h3">
                Payment
              </h3>
              <p className="mt-xs font-body text-body text-charcoal-muted">{order.paymentLabel}</p>
            </section>
          </div>

          <ol
            className="mt-lg flex flex-col gap-xs font-body text-body"
            aria-label="Order progress"
          >
            {order.timeline.map((step) => (
              <li
                key={step.step}
                className={`flex items-center gap-sm ${step.done ? 'text-charcoal' : 'text-charcoal-muted'}`}
              >
                {step.done ? (
                  <Check
                    size={16}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    focusable="false"
                    className="text-success"
                  />
                ) : (
                  <span
                    className="inline-block h-4 w-4 rounded-full border border-blush-mauve"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {step.label}
                  <span className="sr-only">{step.done ? ' (done)' : ' (not yet)'}</span>
                </span>
              </li>
            ))}
          </ol>

          <div className="mt-xl flex flex-col gap-sm sm:flex-row">
            <button
              type="button"
              onClick={() => downloadInvoice(order)}
              className="btn btn-secondary min-h-[48px]"
            >
              Download invoice
            </button>
            <button
              type="button"
              onClick={() => void reorder(order)}
              className="btn btn-primary min-h-[48px]"
            >
              Reorder
            </button>
            <a href="/contact/" className="btn btn-secondary min-h-[48px]">
              Request a return
            </a>
          </div>
          <p className="mt-sm font-body text-small text-charcoal-muted">
            To return a set, contact us with order number {order.id}.
          </p>
        </article>
      </div>
    </div>
  );
}
