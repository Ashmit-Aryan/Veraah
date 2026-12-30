/**
 * The private page of one custom order: how far it is, the conversation, the price and paying.
 * Whoever has its link sees all of it.
 */
import { useState, type SyntheticEvent } from 'react';
import {
  ApiError,
  getCustomOrder,
  getCustomPhoto,
  markCustomOrderRead,
  messageOf,
  payCustomOrder,
  sendCustomMessage,
  waitForCustomOrder,
} from '@/lib/api';
import { validateCard } from '@/lib/card';
import { budgetLabel, customSteps } from '@/lib/custom-order';
import { storeConfig } from '@/lib/config';
import { formatDate, formatINR } from '@/lib/format';
import { payingInputSchema, type CustomOrderPage, type ShopSettings } from '@/lib/schemas';
import Conversation from './Conversation';
import { ErrorText, focusFirstInvalid } from './formKit';
import OrderTimeline from './OrderTimeline';
import {
  AddressFields,
  emptyPayer,
  fieldOf,
  payerInput,
  PaymentFields,
  PhoneField,
  Row,
  type PayerErrors,
} from './payForm';
import { filled, usePrefill } from './usePrefill';
import { Lines, Loading, Shape } from './Skeleton';
import { LoadFailed, useLoad } from './useLoad';
import { useHydrated } from './useHydrated';
import { useLive } from './useLive';
import { useMarkRead } from './useMarkRead';

interface Props {
  payments: ShopSettings['payments'];
  etaDays: ShopSettings['shipping']['standardEtaDays'];
}

const box = 'rounded-md border border-blush-mauve bg-ivory p-md sm:p-lg';
const boxTitle = 'font-display text-h3-mobile text-burgundy sm:text-h3';

/** What is happening now, and what comes next. */
function newsOf({ status, order }: CustomOrderPage, toPay: boolean): [title: string, text: string] {
  if (!order) {
    switch (status) {
      case 'new':
        return [
          'We have your request',
          `We answer here ${storeConfig.brand.replyTime}, and tell you when there is news.`,
        ];
      case 'quoted':
        return ['We can make your set', 'We start making it once you have paid.'];
      case 'accepted':
        return ['We accepted your set', 'Write to us below if you have a question.'];
      case 'declined':
        return ['We can’t make this set', 'You can read why below, and write back to us.'];
    }
  }
  if (toPay) return ['Your set waits for your payment', 'We start making it once we have it.'];
  if (order.paymentStatus === 'pending') {
    return ['We are checking your payment', 'Please don’t pay again. We check it and tell you.'];
  }
  switch (order.status) {
    case 'new':
      return ['We are making your set', `It arrives ${order.etaLabel}.`];
    case 'packed':
      return ['Your set is packed', `It arrives ${order.etaLabel}.`];
    case 'shipped':
      return ['Your set is on its way', `It arrives ${order.etaLabel}.`];
    case 'delivered':
      return ['Your set was delivered', 'We hope you love it.'];
    case 'cancelled':
      return ['This order was cancelled', 'Write to us below if you have a question.'];
    case 'refunded':
      return ['We refunded this order', 'Write to us below if you have a question.'];
  }
}

export default function MyCustomOrder({ payments, etaDays }: Props) {
  const hydrated = useHydrated();
  // After "#", so it never reaches a server's log.
  const token = hydrated ? window.location.hash.slice(1) : null;
  const loaded = useLoad(token || null, () => getCustomOrder(token!));
  const { error, reload } = loaded;
  // New messages and news arrive by themselves while the page is open.
  const [data, show] = useLive(
    loaded.data,
    token ? (seen, signal) => waitForCustomOrder(token, seen, signal) : null,
  );
  useMarkRead(data?.messages, 'customer', (last) => markCustomOrderRead(token!, last));

  if (!data || !token) {
    return (
      <div className="mx-auto flex min-h-[24rem] max-w-[44rem] flex-col gap-md font-body text-body">
        <h1 className="font-display text-h2-mobile text-burgundy sm:text-h2">Your custom order</h1>
        {error ? (
          <LoadFailed error={error} onRetry={reload} />
        ) : token === '' ? (
          <p>
            Open the link in our email about your custom order. Or{' '}
            <a className="text-burgundy underline" href="/custom-order/">
              ask for a new set
            </a>
            .
          </p>
        ) : (
          <Loading>
            <Lines widths={['w-full', 'w-2/3']} />
            {[1, 2, 3].map((i) => (
              <div key={i} className={`${box} mt-lg`}>
                <Shape className="mb-md h-6 w-36" />
                <Lines widths={['w-full', 'w-3/4', 'w-1/2', 'w-2/3']} />
              </div>
            ))}
          </Loading>
        )}
      </div>
    );
  }

  const { order } = data;
  const steps = customSteps(data);
  const toPay = payments.byHand && order?.paymentStatus === 'pending' && !order.utr;
  const [title, text] = newsOf(data, toPay);
  return (
    <div className="mx-auto flex max-w-[44rem] flex-col gap-lg">
      <div role="status">
        <p className="font-body text-small text-charcoal-muted">Custom order {data.id}</p>
        <h1 className="mt-xs font-display text-h2-mobile text-burgundy sm:text-h2">{title}</h1>
        <p className="mt-sm font-body text-body text-charcoal">{text}</p>
      </div>
      {/* The page was loaded before, but reading it again failed. */}
      {error && <LoadFailed error={error} onRetry={reload} />}

      {steps.length > 0 && <OrderTimeline steps={steps} />}

      {order && (
        <section aria-labelledby="order-title" className={`${box} font-body text-body`}>
          <h2 id="order-title" className={boxTitle}>
            Order {order.id}
          </h2>
          {order.tracking && (
            <p className="mt-sm">
              Sent with {order.tracking.courier}. Tracking number:{' '}
              <strong className="font-medium">{order.tracking.awb}</strong>
            </p>
          )}
          {order.paymentStatus === 'pending' && payments.byHand && (
            <a
              href={`/pay/#${order.billToken}`}
              className={`btn mt-md ${toPay ? 'btn-primary' : 'btn-secondary'}`}
            >
              {toPay ? `Pay ${formatINR(order.total)}` : 'See your payment'}
            </a>
          )}
          {order.paymentStatus !== 'pending' && (
            <>
              <p className="mt-sm">Total: {formatINR(order.total)}</p>
              <a href={`/bill/#${order.billToken}`} className="btn btn-secondary mt-md">
                Open your bill
              </a>
            </>
          )}
        </section>
      )}

      {data.status === 'quoted' && !order && data.total !== undefined && (
        <section aria-labelledby="pay-title" className={box}>
          <h2 id="pay-title" className={boxTitle}>
            Your price
          </h2>
          <dl className="mt-md space-y-sm font-body text-body text-charcoal">
            <Row label="Your set" value={formatINR(data.quote!)} />
            <Row
              label="Shipping"
              value={data.shipping === 0 ? 'Complimentary' : formatINR(data.shipping!)}
            />
            <div className="flex items-baseline justify-between border-t border-blush-mauve pt-sm">
              <dt className="font-medium">Total</dt>
              <dd className="font-display text-h3 text-burgundy tabular-nums">
                {formatINR(data.total)}
              </dd>
            </div>
          </dl>
          {data.makingDays && (
            <p className="mt-md font-body text-body text-charcoal-muted">
              We make it within {data.makingDays} business {data.makingDays === 1 ? 'day' : 'days'}{' '}
              after you pay. It then takes {etaDays.min}–{etaDays.max} business days to reach you.
            </p>
          )}
          {payments.methods.length > 0 ? (
            <PayForm token={token} data={data} payments={payments} onDone={reload} />
          ) : (
            <p className="mt-md font-body text-body font-medium text-charcoal">
              Online payment isn’t open yet. Please come back soon.
            </p>
          )}
        </section>
      )}

      <section aria-labelledby="messages-title" className={box}>
        <h2 id="messages-title" className={`${boxTitle} mb-md`}>
          Messages
        </h2>
        <Conversation
          messages={data.messages}
          me="customer"
          other="Veraah"
          loadPhoto={(id) => getCustomPhoto(token, id)}
          onSend={async (message) => show(await sendCustomMessage(token, message))}
        />
      </section>

      <section aria-labelledby="request-title" className={box}>
        <h2 id="request-title" className={boxTitle}>
          What you asked for
        </h2>
        <dl className="mt-md grid gap-x-md gap-y-sm font-body text-body text-charcoal sm:grid-cols-[auto_1fr]">
          {data.designNotes && (
            <>
              <dt className="font-medium text-burgundy">Your idea</dt>
              <dd className="break-words whitespace-pre-line">{data.designNotes}</dd>
            </>
          )}
          <dt className="font-medium text-burgundy">Sizes</dt>
          <dd className="break-words whitespace-pre-line">{data.measurements}</dd>
          <dt className="font-medium text-burgundy">Budget</dt>
          <dd>{budgetLabel(data.budget)}</dd>
          {data.eventDate && (
            <>
              <dt className="font-medium text-burgundy">Event date</dt>
              <dd>{formatDate(data.eventDate)}</dd>
            </>
          )}
        </dl>
      </section>
    </div>
  );
}

function PayForm({
  token,
  data,
  payments,
  onDone,
}: {
  token: string;
  data: CustomOrderPage;
  payments: Props['payments'];
  /** Reads the page again: also after a refusal, which often means that something changed. */
  onDone: () => void;
}) {
  const [values, setValues] = useState({ ...emptyPayer, phone: data.whatsapp ?? '' });
  const [method, setMethod] = useState(payments.methods[0]!);
  const [errors, setErrors] = useState<PayerErrors>({});
  const [failure, setFailure] = useState('');
  const [paying, setPaying] = useState(false);
  usePrefill(({ phone, firstName, lastName }) =>
    setValues((v) => filled(v, { phone, firstName, lastName })),
  );

  const formField = (path: PropertyKey[]) => fieldOf(path, values);
  const set = (name: keyof typeof values) => (value: string) => {
    setValues((v) => ({ ...v, [name]: value }));
    if (errors[name]) setErrors((e) => ({ ...e, [name]: '' }));
  };

  async function pay(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (paying) return;
    const parsed = payingInputSchema.safeParse(payerInput(values, method));
    const next: PayerErrors = method === 'card' ? validateCard(values) : {};
    for (const issue of parsed.error?.issues ?? []) next[formField(issue.path)] ??= issue.message;
    setErrors(next);
    setFailure('');
    if (!parsed.success || Object.keys(next).length > 0) {
      focusFirstInvalid();
      return;
    }
    setPaying(true);
    try {
      const { order } = await payCustomOrder(token, parsed.data, data.total!);
      if (payments.byHand && order?.paymentStatus === 'pending') {
        window.location.assign(`/pay/#${order.billToken}`);
        return;
      }
      onDone();
      window.scrollTo({ top: 0 });
    } catch (error) {
      const fields = error instanceof ApiError ? Object.entries(error.fields) : [];
      if (fields.length > 0) {
        focusFirstInvalid(() =>
          setErrors(Object.fromEntries(fields.map(([p, m]) => [formField(p.split('.')), m]))),
        );
      } else {
        setFailure(messageOf(error));
        onDone();
      }
      setPaying(false);
    }
  }

  const fields = { values, errors, set };
  return (
    <form noValidate onSubmit={(event) => void pay(event)} className="mt-lg flex flex-col gap-lg">
      <AddressFields {...fields} />
      <PhoneField {...fields} />
      <PaymentFields {...fields} payments={payments} method={method} onMethod={setMethod} />
      <ErrorText alert message={failure || errors.form} />
      <button type="submit" className="btn btn-primary w-full" disabled={paying}>
        {paying ? 'Processing…' : `Pay ${formatINR(data.total!)}`}
      </button>
    </form>
  );
}
