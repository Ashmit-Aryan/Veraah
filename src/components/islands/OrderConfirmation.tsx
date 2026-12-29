/** OrderConfirmation — reads the order stored by checkout; direct visits get an empty fallback. */
import { useEffect, useState } from 'react';
import { useStore } from '@nanostores/react';
import { formatDate, formatINR } from '@/lib/format';
import type { Product, ShopSettings } from '@/lib/schemas';
import { isRecentOrder, lastOrderStore, msUntilOrderExpires } from '@/stores/orders';
import ProductCard from './ProductCard';
import { box, Lines, Loading, Shape } from './Skeleton';
import { useHydrated } from './useHydrated';

interface Props extends Pick<ShopSettings, 'shipping' | 'returns'> {
  suggestions: Product[];
  instagramHandle: string;
}

export default function OrderConfirmation({
  suggestions,
  shipping: { dispatchDays, standardEtaDays },
  returns,
  instagramHandle,
}: Props) {
  const hydrated = useHydrated();
  const stored = useStore(lastOrderStore);
  const [now, setNow] = useState(Date.now);
  const order = isRecentOrder(stored, now) ? stored : null;

  // Timers are slowed or paused in background tabs, so also re-read the clock when the page
  // comes back into view. Without this the old `now` keeps an expired order on screen.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') setNow(Date.now());
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, []);

  // An order past its hour is forgotten, so its name and address don't linger in the browser.
  useEffect(() => {
    if (!hydrated || !stored) return;
    if (!order) {
      lastOrderStore.set(null);
      return;
    }
    // Wake up exactly when it expires; the next render then sees it as stale and clears it.
    const timer = setTimeout(() => setNow(Date.now()), msUntilOrderExpires(order, Date.now()));
    return () => clearTimeout(timer);
  }, [hydrated, stored, order]);

  if (!hydrated) {
    return (
      <Loading className="mx-auto block max-w-[44rem]">
        <Shape className="mx-auto h-24 w-24 rounded-full" />
        <Shape className="mx-auto mt-lg h-3 w-32" />
        <Shape className="mx-auto mt-md h-10 w-3/4 max-w-[24rem] sm:h-14" />
        <Shape className="mx-auto mt-md h-4 w-full max-w-[30rem]" />
        <div className="mt-xl grid gap-lg sm:grid-cols-2">
          {[1, 2].map((i) => (
            <div key={i} className={box}>
              <Shape className="h-5 w-36" />
              <div className="mt-sm">
                <Lines widths={['w-2/3', 'w-full', 'w-1/2', 'w-3/4']} />
              </div>
            </div>
          ))}
        </div>
      </Loading>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-[32rem] py-xl text-center">
        <h1 className="font-display text-h2-mobile text-burgundy sm:text-h2">No recent order</h1>
        <p className="mt-sm font-body text-body text-charcoal-muted">
          We couldn&rsquo;t find an order on this device. Place an order and it will appear here.
        </p>
        <a href="/shop/" className="btn btn-primary mt-lg">
          Shop all sets
        </a>
      </div>
    );
  }

  const { shippingAddress: a } = order;
  return (
    <div className="mx-auto max-w-[44rem]">
      <div className="text-center">
        <img
          src="/illustrations/wax-seal-rose.svg"
          alt=""
          width="120"
          height="120"
          aria-hidden="true"
          className="mx-auto h-24 w-24"
        />
        <p className="mt-lg font-body text-small tracking-button text-charcoal-muted uppercase">
          Order #{order.id}
        </p>
        <h1 className="mt-sm font-display text-display-mobile text-burgundy sm:text-display">
          Thank you, {a.firstName}
        </h1>
        <p className="mx-auto mt-md max-w-prose font-body text-body-lg text-charcoal-muted">
          We have your order. We’ll email the details to {order.customer.email}.
        </p>
      </div>

      <div className="mt-xl grid gap-lg sm:grid-cols-2">
        <section
          className="rounded-md border border-blush-mauve bg-ivory p-lg"
          aria-labelledby="delivery-heading"
        >
          <h2 id="delivery-heading" className="font-display text-h3-mobile text-burgundy">
            Delivery details
          </h2>
          <p className="mt-sm font-body text-body text-charcoal">
            {a.firstName} {a.lastName}
            <br />
            {a.street}, {a.city}, {a.state} {a.pin}
          </p>
          <p className="mt-sm font-body text-small text-charcoal-muted">
            Estimated arrival: {order.etaLabel}
            <br />
            Ordered {formatDate(order.createdAt)}
          </p>
        </section>

        <section
          className="rounded-md border border-blush-mauve bg-ivory p-lg"
          aria-labelledby="payment-heading"
        >
          <h2 id="payment-heading" className="font-display text-h3-mobile text-burgundy">
            Payment summary
          </h2>
          <dl className="mt-sm space-y-xs font-body text-small text-charcoal">
            {order.items.map((item) => (
              <div key={item.key} className="flex justify-between gap-md">
                <dt>
                  {item.name} × {item.qty}
                  {item.optionsLabel && (
                    <span className="block text-charcoal-muted">{item.optionsLabel}</span>
                  )}
                </dt>
                <dd className="tabular-nums">{formatINR(item.unitPrice * item.qty)}</dd>
              </div>
            ))}
            {order.discount > 0 && (
              <div className="flex justify-between gap-md">
                <dt>Discount ({order.promoCode})</dt>
                <dd className="tabular-nums">−{formatINR(order.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-md">
              <dt>Shipping</dt>
              <dd>{order.shipping === 0 ? 'Complimentary' : formatINR(order.shipping)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-md border-t border-blush-mauve pt-sm">
              <dt>{order.paymentLabel}</dt>
              <dd className="font-display text-h3 text-burgundy tabular-nums">
                {formatINR(order.total)}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="mt-xl" aria-labelledby="next-heading">
        <h2 id="next-heading" className="font-display text-h3-mobile text-burgundy sm:text-h3">
          What happens next
        </h2>
        <ol className="mt-md space-y-md font-body text-body text-charcoal">
          <li>
            <strong>
              The first {dispatchDays.min}–{dispatchDays.max} business days.
            </strong>{' '}
            We make your order by hand and pack it. To cancel it, tell us within{' '}
            {returns.cancelWindowHours} hours.
          </li>
          <li>
            <strong>Then on its way.</strong> We email you the tracking number. Delivery takes{' '}
            {standardEtaDays.min}–{standardEtaDays.max} business days.
          </li>
          <li>
            <strong>When it arrives.</strong> Film yourself opening the parcel. If something is
            damaged or wrong, we need the video and photos within {returns.damagedReportWindowHours}{' '}
            hours. If all is well, tag {instagramHandle} to share your look.
          </li>
        </ol>
      </section>

      <div className="mt-xl flex flex-wrap justify-center gap-sm">
        <a href="/shop/" className="btn btn-primary">
          Continue shopping
        </a>
        <a href={`/bill/#${order.billToken}`} className="btn btn-secondary">
          Download bill
        </a>
        <a href={`/track-order/?order=${order.id}`} className="btn btn-secondary">
          Track order
        </a>
        <a href="/account/login/" className="btn btn-secondary">
          Create an account
        </a>
      </div>

      {suggestions.length > 0 && (
        <section className="mt-2xl" aria-labelledby="more-heading">
          <h2 id="more-heading" className="font-display text-h3-mobile text-burgundy sm:text-h3">
            You may also like
          </h2>
          <ul className="mt-lg grid grid-cols-1 gap-lg sm:grid-cols-2">
            {suggestions.slice(0, 2).map((product) => (
              <li key={product.id}>
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
