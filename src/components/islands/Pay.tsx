/**
 * Paying for an order by hand: the QR code, the UPI app, the UPI ID, and the UTR of the payment. The owner
 * checks it in the bank, so this page never says "paid" by itself. Whoever has its link sees it.
 */
import { useState, type SyntheticEvent } from 'react';
import { encode } from 'uqr';
import { ApiError, getPayPage, messageOf, sendUtr } from '@/lib/api';
import { storeConfig } from '@/lib/config';
import { formatDate, formatINR, formatTime } from '@/lib/format';
import { utrSchema, type PayPage } from '@/lib/schemas';
import { upiLink } from '@/lib/upi';
import { ErrorText, focusFirstInvalid } from './formKit';
import { WhyByHand } from './payForm';
import { FieldShape, Lines, Loading, Shape } from './Skeleton';
import { LoadFailed, useLoad } from './useLoad';
import { useHydrated } from './useHydrated';

const box = 'rounded-md border border-blush-mauve bg-ivory p-md sm:p-lg';
const boxTitle = 'font-display text-h3-mobile text-burgundy sm:text-h3';

function newsOf({ id, status, paymentStatus, total, utr, payBy }: PayPage) {
  if (paymentStatus === 'refunded') return ['We refunded this order', `Order ${id} has ended.`];
  if (paymentStatus === 'paid') {
    return status === 'cancelled'
      ? ['This order was cancelled', 'Your payment has arrived, so we are sending it back to you.']
      : ['Your payment has arrived', `Thank you. Order ${id} is confirmed.`];
  }
  if (utr) {
    return [
      'Thank you. We are checking your payment',
      `We look for it in our bank account and email you ${storeConfig.brand.replyTime}. Please don’t pay again.`,
    ];
  }
  if (status === 'cancelled') {
    return [
      'This order was cancelled',
      'Your payment didn’t reach us in time. Please don’t pay for it now. If you already did, send us the UTR below, and we find your money.',
    ];
  }
  return [
    `Pay ${formatINR(total)}`,
    `For order ${id}.${payBy ? ` We keep it for you until ${formatDate(payBy)}, ${formatTime(payBy)}.` : ''}`,
  ];
}

export default function Pay() {
  const hydrated = useHydrated();
  // After "#", so it never reaches a server's log.
  const token = hydrated ? window.location.hash.slice(1) : null;
  const loaded = useLoad(token || null, () => getPayPage(token!));
  const [saved, setSaved] = useState<PayPage | null>(null);
  const page = saved ?? loaded.data;

  if (!page || !token) {
    return (
      <div className="mx-auto flex min-h-[24rem] max-w-[44rem] flex-col gap-md font-body text-body">
        <h1 className="font-display text-h2-mobile text-burgundy sm:text-h2">Pay for your order</h1>
        {loaded.error ? (
          <LoadFailed error={loaded.error} onRetry={loaded.reload} />
        ) : token === '' ? (
          <p>
            Open the link in our email about your order. Or{' '}
            <a className="text-burgundy underline" href="/contact/">
              write to us
            </a>
            .
          </p>
        ) : (
          <Loading>
            <Lines widths={['w-full', 'w-2/3']} />
            <div className={`${box} mt-lg grid gap-lg sm:grid-cols-[auto_1fr] sm:items-center`}>
              <Shape className="mx-auto size-[15rem]" />
              <Lines widths={['w-full', 'w-full', 'w-3/4', 'w-1/2', 'w-2/3']} />
            </div>
            <div className={`${box} mt-lg`}>
              <FieldShape />
            </div>
          </Loading>
        )}
      </div>
    );
  }

  const [title, text] = newsOf(page);
  const pending = page.paymentStatus === 'pending';
  const toPay = pending && !page.utr && page.status !== 'cancelled';
  const onSaved = (next: PayPage) => {
    setSaved(next);
    window.scrollTo({ top: 0 });
  };
  return (
    <div className="mx-auto flex max-w-[44rem] flex-col gap-lg">
      <div role="status">
        <h1 className="font-display text-h2-mobile text-burgundy sm:text-h2">{title}</h1>
        <p className="mt-sm font-body text-body text-charcoal">{text}</p>
      </div>

      {pending && !page.utr && page.refusedUtr && (
        <p
          role="alert"
          className="rounded-md border border-error bg-ivory p-md font-body text-body"
        >
          We couldn’t find a payment with the UTR {page.refusedUtr}. If the money left your account,
          please don’t pay again: check the number and send it once more.
        </p>
      )}

      {toPay &&
        (page.upi ? (
          <HowToPay page={page} upi={page.upi} />
        ) : (
          <p className="font-body text-body">
            You can’t pay here any more. Please{' '}
            <a className="text-burgundy underline" href="/contact/">
              write to us
            </a>
            .
          </p>
        ))}

      {pending && !page.utr && (
        <section aria-labelledby="utr-title" className={box}>
          <h2 id="utr-title" className={boxTitle}>
            {toPay ? '2. Send us your UTR' : 'Did you pay?'}
          </h2>
          <UtrForm token={token} onSaved={onSaved} />
        </section>
      )}

      {pending && page.utr && (
        <section className={box}>
          <p className="font-body text-body">
            Order {page.id}, {formatINR(page.total)}. Your UTR:{' '}
            <strong className="font-medium">{page.utr}</strong>
          </p>
          <details className="mt-sm font-body text-body">
            <summary className="flex min-h-[44px] cursor-pointer items-center text-burgundy underline underline-offset-4">
              Typed it wrong? Correct it
            </summary>
            <UtrForm token={token} onSaved={onSaved} />
          </details>
        </section>
      )}

      {toPay ? (
        <WhyByHand />
      ) : (
        <div className="flex flex-wrap gap-sm">
          <a href="/shop/" className="btn btn-primary">
            Continue shopping
          </a>
          {page.paymentStatus === 'paid' && (
            <a href={`/bill/#${page.billToken}`} className="btn btn-secondary">
              Open your bill
            </a>
          )}
        </div>
      )}
    </div>
  );
}

function HowToPay({ page, upi }: { page: PayPage; upi: NonNullable<PayPage['upi']> }) {
  const [copied, setCopied] = useState('');
  const link = upiLink(upi, page);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(upi.id);
      setCopied('Copied');
    } catch {
      setCopied('Press and hold the UPI ID to copy it'); // blocked, or a page without https
    }
  };
  return (
    <section aria-labelledby="pay-title" className={box}>
      <h2 id="pay-title" className={boxTitle}>
        1. Pay with any UPI app
      </h2>
      <div className="mt-md grid gap-lg sm:grid-cols-[auto_1fr] sm:items-center">
        <QrCode text={link} />
        <div className="flex flex-col gap-md font-body text-body text-charcoal">
          <p>
            Use GPay, PhonePe, Paytm or another UPI app. Scan the code
            <span className="lg:hidden">, or press the button on your phone</span>. The amount is
            filled in.
          </p>
          <a href={link} className="btn btn-primary lg:hidden">
            Open my UPI app
          </a>
          <div>
            <p>
              Or send exactly <strong className="font-medium">{formatINR(page.total)}</strong> to
              this UPI ID, with {page.id} as the note:
            </p>
            <p className="mt-xs font-medium break-all text-burgundy select-all">{upi.id}</p>
            <p className="text-small text-charcoal-muted">
              Your app shows the name {upi.name}. If it shows another name, please stop and write to
              us.
            </p>
            <button type="button" className="btn btn-secondary mt-sm" onClick={() => void copy()}>
              Copy the UPI ID
            </button>
            <span role="status" className="ml-sm text-small text-charcoal-muted">
              {copied}
            </span>
          </div>
        </div>
      </div>
      <p className="mt-md font-body text-small text-charcoal-muted">
        Type your UPI PIN only in your own UPI app. We never ask for it.
      </p>
    </section>
  );
}

/** Drawn here, so no other service learns about the payment. White around it, or scanners miss it. */
function QrCode({ text }: { text: string }) {
  const { data, size } = encode(text, { ecc: 'M', border: 4 });
  const dots = data.flatMap((row, y) =>
    row.flatMap((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : [])),
  );
  return (
    <svg
      role="img"
      aria-label="QR code to pay with a UPI app"
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="mx-auto w-full max-w-[15rem] rounded-xs max-sm:order-last sm:w-[15rem]"
    >
      <rect width={size} height={size} className="fill-ivory" />
      <path d={dots.join('')} className="fill-charcoal" />
    </svg>
  );
}

function UtrForm({ token, onSaved }: { token: string; onSaved: (page: PayPage) => void }) {
  const [utr, setUtr] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  async function send(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const parsed = utrSchema.safeParse(utr);
    if (!parsed.success) {
      focusFirstInvalid(() => setError(parsed.error.issues[0]!.message));
      return;
    }
    setSending(true);
    try {
      onSaved(await sendUtr(token, parsed.data));
    } catch (failure) {
      const message = (failure instanceof ApiError && failure.fields.utr) || messageOf(failure);
      focusFirstInvalid(() => setError(message));
    }
    setSending(false);
  }

  return (
    <form noValidate onSubmit={(event) => void send(event)} className="mt-sm flex flex-col gap-sm">
      <label htmlFor="utr" className="field-label">
        UTR, the 12-digit number of your payment
      </label>
      <input
        id="utr"
        name="utr"
        className="field-input"
        inputMode="numeric"
        autoComplete="off"
        value={utr}
        onChange={(event) => {
          setUtr(event.target.value);
          setError('');
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'utr-error utr-help' : 'utr-help'}
      />
      <ErrorText id="utr-error" message={error} />
      <p id="utr-help" className="font-body text-small text-charcoal-muted">
        Open the payment in your UPI app. It is called “UTR”, “UPI transaction ID” or “UPI Ref No”.
      </p>
      <button type="submit" className="btn btn-primary self-start" disabled={sending}>
        {sending ? 'Sending…' : 'I have paid: send the UTR'}
      </button>
    </form>
  );
}
