/**
 * The bill of one order, for whoever has its private link. A cash memo, not a tax invoice: it shows no
 * tax, so add that before calling it one. The browser prints it or saves it as a PDF.
 */
import { getBill } from '@/lib/api';
import { paymentText } from '@/lib/account';
import { formatDate, formatINR, formatTime } from '@/lib/format';
import type { ShopSettings } from '@/lib/schemas';
import { Lines, Loading, Shape } from './Skeleton';
import { LoadFailed, useLoad } from './useLoad';
import { useHydrated } from './useHydrated';

interface Props {
  seller: ShopSettings['seller'];
  supportEmail: string;
}

const cell = 'border-b border-blush-mauve px-xs py-sm text-right sm:px-sm align-top tabular-nums';
const title = 'font-medium text-burgundy';

export default function Bill({ seller, supportEmail }: Props) {
  const hydrated = useHydrated();
  // After "#", so it never reaches a server's log.
  const token = hydrated ? window.location.hash.slice(1) : null;
  const { data, error, reload } = useLoad(token || null, () => getBill(token!));

  if (!data) {
    return (
      <div className="mx-auto flex min-h-[24rem] max-w-[44rem] flex-col gap-md font-body text-body">
        <h1 className="font-display text-h2-mobile text-burgundy sm:text-h2">Your bill</h1>
        {error ? (
          <LoadFailed error={error} onRetry={reload} />
        ) : token === '' ? (
          <p>
            Open the link to your bill in your order email. Or{' '}
            <a className="text-burgundy underline" href="/contact/">
              write to us
            </a>
            .
          </p>
        ) : (
          <Loading className="bg-ivory p-base sm:p-xl">
            <Shape className="h-8 w-32" />
            <div className="mt-lg grid gap-lg sm:grid-cols-2">
              <Lines widths={['w-1/2', 'w-3/4', 'w-2/3']} />
              <Lines widths={['w-1/2', 'w-3/4', 'w-2/3']} />
            </div>
            <div className="mt-xl">
              <Lines widths={['w-full', 'w-full', 'w-full', 'w-1/2']} />
            </div>
          </Loading>
        )}
      </div>
    );
  }

  const { order, signature } = data;
  const a = order.shippingAddress;
  return (
    <div className="mx-auto max-w-[44rem] font-body text-small text-charcoal">
      <button
        type="button"
        className="btn btn-primary mb-lg print:hidden"
        onClick={() => window.print()}
      >
        Print or save as PDF
      </button>
      <article className="bg-ivory p-base sm:p-xl print:p-0">
        <div className="flex flex-wrap justify-between gap-md border-b-2 border-burgundy pb-md">
          <div>
            <p className="font-display text-h2-mobile text-burgundy">Veraah</p>
            {/* India's consumer rules of 2020 (rule 5) ask for the seller's name, address and contact. */}
            <address className="break-words whitespace-pre-line not-italic">
              {[seller.name, seller.address, seller.phone, supportEmail].filter(Boolean).join('\n')}
            </address>
          </div>
          <div className="sm:text-right">
            <h1 className="text-body font-medium text-burgundy">Bill (cash memo)</h1>
            <p>No. {order.invoiceNumber ?? order.id}</p>
            <p>Order {order.id}</p>
            <p>
              {formatDate(order.createdAt)}, {formatTime(order.createdAt)}
            </p>
          </div>
        </div>

        <div className="mt-md grid gap-md sm:grid-cols-2">
          <div>
            <h2 className={title}>Customer</h2>
            <p className="break-words">
              {order.customer.name}
              <br />
              {order.customer.phone}
            </p>
          </div>
          <div>
            <h2 className={title}>Address</h2>
            <p className="break-words">
              {a.street}
              <br />
              {a.city}, {a.state} {a.pin}
            </p>
          </div>
        </div>

        <table className="mt-lg w-full border-collapse">
          <thead>
            <tr className="text-charcoal-muted">
              <th scope="col" className={`${cell} text-left! font-normal`}>
                No.
              </th>
              <th scope="col" className={`${cell} w-full text-left! font-normal`}>
                Item
              </th>
              <th scope="col" className={`${cell} font-normal`}>
                Qty
              </th>
              <th scope="col" className={`${cell} font-normal`}>
                Price
              </th>
              <th scope="col" className={`${cell} font-normal`}>
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, i) => (
              <tr key={item.key} className="break-inside-avoid">
                <td className={`${cell} text-left!`}>{i + 1}</td>
                <td className={`${cell} text-left! break-words`}>
                  {item.name}
                  {item.optionsLabel && (
                    <span className="block text-charcoal-muted">{item.optionsLabel}</span>
                  )}
                </td>
                <td className={cell}>{item.qty}</td>
                <td className={cell}>{formatINR(item.unitPrice)}</td>
                <td className={cell}>{formatINR(item.unitPrice * item.qty)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-md break-inside-avoid">
          <dl className="ml-auto grid max-w-[20rem] grid-cols-[1fr_auto] gap-x-md gap-y-xs px-xs text-right tabular-nums sm:px-sm">
            <dt>Subtotal</dt>
            <dd>{formatINR(order.subtotal)}</dd>
            <dt>Discount{order.promoCode && ` (${order.promoCode})`}</dt>
            <dd>
              {order.discount > 0 && '−'}
              {formatINR(order.discount)}
            </dd>
            <dt>Shipping</dt>
            <dd>{formatINR(order.shipping)}</dd>
            <dt className="text-body font-medium">Total</dt>
            <dd className="text-body font-medium">{formatINR(order.total)}</dd>
          </dl>

          <div className="mt-lg flex flex-wrap items-end justify-between gap-md">
            <p>
              {paymentText(order)}
              <br />
              {order.paymentLabel}
            </p>
            {signature && (
              <div className="text-center">
                {/* Lighter and with more contrast, so the paper in the photo doesn't show as a grey box. */}
                <img
                  src={signature}
                  alt="Signature"
                  className="mx-auto max-h-20 max-w-48 mix-blend-multiply brightness-125 contrast-150"
                />
                <p>For Veraah</p>
              </div>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}
