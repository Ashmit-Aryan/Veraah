/** AccountOverview — the signed-in dashboard. Signed-out visitors are sent to sign in. */
import { formatDate, formatINR } from '@/lib/format';
import { ORDER_STATUS_LABELS } from '@/lib/account';
import { getMyOrders } from '@/lib/api';
import { whileBusy } from '@/lib/busy-button';
import AccountPhone from './AccountPhone';
import { box, Line, Lines, Loading, Shape } from './Skeleton';
import { signOut, useAccountUser } from './useAccount';
import { LoadFailed, useLoad } from './useLoad';

const link =
  'underline decoration-champagne-gold underline-offset-4 hover:text-burgundy inline-flex min-h-[44px] items-center';

export default function AccountOverview() {
  const me = useAccountUser();
  const user = me.data;
  const { data: orders, error, reload } = useLoad(user ? 'orders' : null, getMyOrders);

  if (me.error) return <LoadFailed error={me.error} onRetry={me.reload} />;
  if (!user) {
    return (
      <Loading>
        <Shape className="h-10 w-4/5 max-w-[28rem] sm:h-[3.85rem]" />
        <span className="mt-sm block font-body text-body-lg">
          <Line className="w-3/5 max-w-[20rem]" />
        </span>
        <div className="mt-xl grid gap-lg sm:grid-cols-2">
          {[1, 2].map((i) => (
            <div key={i} className={`${box} min-h-[14rem]`}>
              <Shape className="h-6 w-32" />
              <div className="mt-md">
                <Lines widths={['w-full', 'w-3/4', 'w-1/2']} />
              </div>
            </div>
          ))}
        </div>
      </Loading>
    );
  }
  const latest = orders?.[0];

  return (
    <div>
      <h1 className="font-display text-display-mobile text-burgundy sm:text-display">
        Welcome back, {user.name.split(' ')[0]}.
      </h1>
      <p className="mt-sm font-body text-body-lg text-charcoal-muted">Signed in as {user.email}.</p>

      <div className="mt-xl grid gap-lg sm:grid-cols-2">
        <section
          aria-labelledby="orders-card"
          className="rounded-md border border-blush-mauve bg-ivory p-lg"
        >
          <h2 id="orders-card" className="font-display text-h3-mobile text-burgundy sm:text-h3">
            Your orders
          </h2>
          {error ? (
            <LoadFailed error={error} onRetry={reload} />
          ) : !orders ? (
            <Loading className="mt-sm">
              <Lines widths={['w-full', 'w-1/2']} />
            </Loading>
          ) : latest ? (
            <p className="mt-sm font-body text-body text-charcoal-muted">
              {orders.length} {orders.length === 1 ? 'order' : 'orders'}. Latest: {latest.id},{' '}
              {formatDate(latest.createdAt)}, {formatINR(latest.total)} (
              {ORDER_STATUS_LABELS[latest.status]}).
            </p>
          ) : (
            <p className="mt-sm font-body text-body text-charcoal-muted">
              No orders with this email address yet.
            </p>
          )}
          <a href="/account/orders/" className={`${link} mt-sm`}>
            {latest ? 'View order history' : 'Order history'}
          </a>
        </section>

        <section
          aria-labelledby="phone-card"
          className="rounded-md border border-blush-mauve bg-ivory p-lg"
        >
          <h2 id="phone-card" className="font-display text-h3-mobile text-burgundy sm:text-h3">
            Mobile number
          </h2>
          <AccountPhone phone={user.phone} onSaved={me.reload} />
        </section>

        <section
          aria-labelledby="links-card"
          className="rounded-md border border-blush-mauve bg-ivory p-lg"
        >
          <h2 id="links-card" className="font-display text-h3-mobile text-burgundy sm:text-h3">
            Quick links
          </h2>
          <ul className="mt-sm flex flex-col font-body text-body text-charcoal-muted">
            <li>
              <a href="/wishlist/" className={link}>
                Your wishlist
              </a>
            </li>
            <li>
              <a href="/sizing-guide/" className={link}>
                Sizing guide
              </a>
            </li>
            <li>
              <a href="/contact/" className={link}>
                Contact the atelier
              </a>
            </li>
          </ul>
        </section>
      </div>

      <button
        type="button"
        onClick={() => void whileBusy(signOut)}
        className="btn btn-secondary mt-xl min-h-[48px]"
      >
        Sign out
      </button>
    </div>
  );
}
