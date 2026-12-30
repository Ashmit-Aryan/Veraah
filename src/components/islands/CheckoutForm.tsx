/**
 * CheckoutForm — /checkout/. Validation reuses `checkoutInputSchema`; totals come from `useQuote`.
 * Card details live only in component state: they are never stored, and only the last four digits
 * reach `createOrder`.
 */
import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';
import { useStore } from '@nanostores/react';
import { ChevronDown, CircleAlert } from '@/lib/icons';
import { ApiError, createOrder, messageOf, quoteSchema, validateDiscount } from '@/lib/api';
import { whileBusy } from '@/lib/busy-button';
import { validateCard } from '@/lib/card';
import { formatINR } from '@/lib/format';
import { forgetOrderKey, orderKey } from '@/lib/order-key';
import type { Totals } from '@/lib/pricing';
import { checkoutInputSchema, type PaymentMethod, type ShopSettings } from '@/lib/schemas';
import { cartStore, clearCart, removePromo, setPromo } from '@/stores/cart';
import { lastOrderStore } from '@/stores/orders';
import { focusFirstInvalid } from './formKit';
import {
  AddressFields,
  emptyPayer,
  Field,
  fieldOf,
  payerInput,
  PaymentFields,
  PhoneField,
  Row,
  type PayerErrors,
} from './payForm';
import { box, FieldShape, ItemShape, Lines, Loading, Shape } from './Skeleton';
import { useHydrated } from './useHydrated';
import { filled, usePrefill } from './usePrefill';
import { PriceChanges, useQuote } from './useQuote';

const initial = { email: '', ...emptyPayer };

/** After these, trying the same again can work. The button says what it does. */
const RETRY: Record<string, string> = {
  'price-changed': 'Accept new prices and place order',
  'total-changed': 'Accept new total and place order',
  'payment-failed': 'Retry payment',
};
/** The field a refusal is about. What belongs to no field goes above the form. */
const formField = (path: PropertyKey[]) => fieldOf(path, initial);

const daysOf = ({ min, max }: { min: number; max: number }) => `${min}–${max} business days`;

/** After these it can't: the bag must change first. */
const NEEDS_BAG = ['sold-out', 'unavailable'];

export default function CheckoutForm({
  shipping: shippingRules,
  payments,
}: Pick<ShopSettings, 'shipping' | 'payments'>) {
  const hydrated = useHydrated();
  const cart = useStore(cartStore);
  const [values, setValues] = useState(initial);
  const [chosenPayment, setPayment] = useState<PaymentMethod | null>(null);
  const [errors, setErrors] = useState<PayerErrors>({});
  const [processing, setProcessing] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);
  const [code, setCode] = useState('');
  const [promoError, setPromoError] = useState('');
  const problem = useRef<HTMLDivElement>(null);

  // Coming back from the confirmation page via the browser's Back button can restore
  // this page frozen mid-order; unfreeze the Place order button.
  useEffect(() => {
    const unfreeze = (event: PageTransitionEvent) => {
      if (event.persisted) setProcessing(false);
    };
    window.addEventListener('pageshow', unfreeze);
    return () => window.removeEventListener('pageshow', unfreeze);
  }, []);

  const ships = cart.items.some((item) => item.kind !== 'gift-card');
  /** Missing while no payment provider is connected: the shop then takes no orders. */
  const payment = chosenPayment ?? payments.methods[0];
  const quote = useQuote(shippingRules);
  const { totals, waiting } = quote;
  usePrefill(({ email, phone, firstName, lastName }) =>
    setValues((v) => filled(v, { email, phone, firstName, lastName })),
  );

  if (!hydrated) {
    return (
      <Loading className="grid min-h-dvh content-start gap-xl lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
        <div className="space-y-xl">
          <h1 className="font-display text-h2-mobile text-burgundy sm:text-h2">Checkout</h1>
          {[2, 4].map((fields) => (
            <div key={fields} className="space-y-md">
              <Shape className="h-6 w-32" />
              {Array.from({ length: fields }, (_, i) => (
                <FieldShape key={i} />
              ))}
            </div>
          ))}
        </div>
        <div className={`${box} max-lg:hidden`}>
          <Shape className="mb-md h-6 w-40" />
          <ItemShape picture="h-20 w-16" />
          <div className="mt-lg">
            <Lines widths={['w-full', 'w-full', 'w-full']} />
          </div>
        </div>
        <Shape className="h-12.5 w-full lg:hidden" />
      </Loading>
    );
  }

  if (cart.items.length === 0 && !processing) {
    return (
      <div className="mx-auto max-w-[32rem] py-xl text-center">
        <h1 className="font-display text-h2-mobile text-burgundy sm:text-h2">Your bag is empty</h1>
        <p className="mt-sm font-body text-body text-charcoal-muted">
          Add a set to your bag before checking out.
        </p>
        <a href="/shop/" className="btn btn-primary mt-lg">
          Shop all sets
        </a>
      </div>
    );
  }

  if (!payment) {
    return (
      <div className="mx-auto max-w-[32rem] py-xl text-center">
        <h1 className="font-display text-h2-mobile text-burgundy sm:text-h2">
          We’re not taking orders yet
        </h1>
        <p className="mt-sm font-body text-body text-charcoal-muted">
          Online payment isn’t open yet. Your bag stays saved on this device, so you can come back
          and order when it is.
        </p>
        <a href="/shop/" className="btn btn-primary mt-lg">
          Keep looking
        </a>
      </div>
    );
  }

  const set = (name: keyof typeof initial) => (value: string) => {
    setValues((v) => ({ ...v, [name]: value }));
    if (errors[name]) setErrors((e) => ({ ...e, [name]: '' }));
  };

  const fields = { values, errors, set };

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (processing || !payment) return;
    const parsed = checkoutInputSchema.safeParse({
      email: values.email.trim(),
      ...payerInput(values, payment),
      promoCode: cart.promoCode ?? undefined,
      items: cart.items,
    });

    const next: PayerErrors = payment === 'card' ? validateCard(values) : {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        next[formField(issue.path)] ??= issue.message;
      }
    }
    if (Object.keys(next).length > 0 || !parsed.success) {
      setErrors(next);
      focusFirstInvalid();
      return;
    }

    setErrors({});
    setFailure(null);
    setProcessing(true);
    try {
      const order = await createOrder(parsed.data, totals.total, orderKey());
      forgetOrderKey();
      clearCart();
      if (order.paymentStatus === 'pending') {
        window.location.assign(`/pay/#${order.billToken}`);
        return;
      }
      lastOrderStore.set(order);
      window.location.assign('/order-confirmation/');
    } catch (error) {
      refused(error instanceof ApiError ? error : new ApiError(messageOf(error)));
      setProcessing(false);
    }
  }

  function refused(error: ApiError) {
    const fields = Object.entries(error.fields);
    if (fields.length > 0) {
      focusFirstInvalid(() =>
        setErrors(
          Object.fromEntries(
            fields.map(([path, message]) => [formField(path.split('.')), message]),
          ),
        ),
      );
      return;
    }
    // The answer holds the new prices or total, so the page shows them at once.
    const now = quoteSchema.safeParse({ items: cart.items, changes: [], ...error.data });
    if (now.success) quote.accept(now.data);
    // That order exists: buying again on purpose is a new one.
    if (error.code === 'already-ordered') forgetOrderKey();
    // The message is at the top of the page, and the button they pressed at the bottom.
    flushSync(() => setFailure(error));
    problem.current?.focus();
  }

  async function applyPromo() {
    try {
      const result = await validateDiscount(code, cart.items);
      if (result.ok) {
        setPromo(result.code, result.label);
        setCode('');
        setPromoError('');
      } else setPromoError(result.error);
    } catch (error) {
      setPromoError(messageOf(error));
    }
  }

  function removeCode() {
    removePromo();
    // Any other failure still holds, such as a payment that may have gone through.
    setFailure((now) => (now?.code === 'promo' ? null : now));
  }

  /** From the message, which then goes away: on to the button that orders without the code. */
  function goOnWithoutCode() {
    flushSync(removeCode);
    // One for phones and one for wide screens. Only the one that shows takes the focus.
    document
      .querySelectorAll<HTMLElement>('#checkout-form .btn-primary, [form="checkout-form"]')
      .forEach((button) => button.focus());
  }

  /** A code that doesn't count is a problem before they order too: the total is higher than they think. */
  const refusal =
    failure ??
    (totals.promoError ? new ApiError(totals.promoError, undefined, { code: 'promo' }) : null);
  const placeLabel = processing ? 'Processing…' : `Place order — ${formatINR(totals.total)}`;

  return (
    <div className="grid gap-xl lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
      <form id="checkout-form" onSubmit={submit} noValidate className="space-y-xl pb-24 lg:pb-0">
        <h1 className="font-display text-h2-mobile text-burgundy sm:text-h2">Checkout</h1>

        {(refusal || quote.error || quote.changes.length > 0) && (
          <div
            ref={problem}
            role="alert"
            tabIndex={-1}
            className="flex flex-wrap items-center justify-between gap-md rounded-md border border-error bg-ivory p-md"
          >
            <p className="flex items-start gap-xs font-body text-small text-error">
              <CircleAlert
                size={16}
                strokeWidth={1.5}
                aria-hidden="true"
                focusable="false"
                className="mt-0.5 shrink-0"
              />
              <span>
                {refusal?.message || quote.error || 'Some prices in your bag have changed.'}
                {refusal?.code === 'promo' &&
                  ` Without the code, your total is ${formatINR(totals.total)}.`}
              </span>
            </p>
            <PriceChanges changes={quote.changes} />
            {refusal ? (
              <NextStep failure={refusal} disabled={processing} onRemovePromo={goOnWithoutCode} />
            ) : (
              quote.error && <ReviewBag />
            )}
          </div>
        )}
        {errors.form && (
          <p role="alert" className="field-error">
            {errors.form}
          </p>
        )}

        <fieldset className="space-y-md">
          <legend className="font-display text-h3-mobile text-burgundy sm:text-h3">Contact</legend>
          <Field label="Email" name="email" error={errors.email}>
            {(p) => (
              <input
                {...p}
                type="email"
                inputMode="email"
                autoComplete="email"
                value={values.email}
                onChange={(e) => set('email')(e.target.value)}
              />
            )}
          </Field>
          <PhoneField {...fields} />
        </fieldset>

        <AddressFields {...fields} ships={ships} />

        {/* Gift cards are emailed: a bag of only gift cards has nothing to ship. */}
        {ships && (
          <section aria-labelledby="delivery-title">
            <h2
              id="delivery-title"
              className="font-display text-h3-mobile text-burgundy sm:text-h3"
            >
              Delivery
            </h2>
            <p className="mt-sm font-body text-body text-charcoal-muted">
              We make your order in {daysOf(shippingRules.dispatchDays)}. It then takes{' '}
              {daysOf(shippingRules.standardEtaDays)} to reach you.
            </p>
          </section>
        )}

        <PaymentFields {...fields} payments={payments} method={payment} onMethod={setPayment} />

        <button
          type="submit"
          disabled={processing}
          className="btn btn-primary hidden w-full lg:inline-flex"
        >
          {placeLabel}
        </button>
      </form>

      <aside aria-label="Order summary" className="lg:sticky lg:top-[6rem]">
        <details className="rounded-md border border-blush-mauve bg-ivory lg:hidden">
          <summary className="flex min-h-[48px] cursor-pointer items-center justify-between gap-md px-md font-body text-small text-charcoal">
            <span className="flex items-center gap-xs">
              Show order summary ({totals.itemCount} {totals.itemCount === 1 ? 'item' : 'items'})
              <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
            </span>
            <span className="font-medium text-burgundy tabular-nums">
              {formatINR(totals.total)}
            </span>
          </summary>
          <div className="border-t border-blush-mauve p-md">
            <Summary
              {...{
                cart,
                totals,
                waiting,
                code,
                setCode,
                promoError,
                setPromoError,
                applyPromo,
                removeCode,
              }}
            />
          </div>
        </details>
        <div className="hidden rounded-md border border-blush-mauve bg-ivory p-lg lg:block">
          <h2 className="font-display text-h3 text-burgundy">Order summary</h2>
          <div className="mt-md">
            <Summary
              {...{
                cart,
                totals,
                waiting,
                code,
                setCode,
                promoError,
                setPromoError,
                applyPromo,
                removeCode,
              }}
            />
          </div>
        </div>
      </aside>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-champagne-gold bg-ivory p-md lg:hidden">
        <button
          type="submit"
          form="checkout-form"
          disabled={processing}
          className="btn btn-primary w-full"
        >
          {placeLabel}
        </button>
      </div>
    </div>
  );
}

/** What the shopper can do about a refused order. */
function NextStep({
  failure: { code = '' },
  disabled,
  onRemovePromo,
}: {
  failure: ApiError;
  disabled: boolean;
  onRemovePromo: () => void;
}) {
  if (NEEDS_BAG.includes(code)) return <ReviewBag />;
  if (code === 'promo') {
    return (
      <button type="button" className="btn btn-secondary" onClick={onRemovePromo}>
        Remove the code
      </button>
    );
  }
  // Another code means the message says what to do: a second payment must never be invited when
  // the first may have gone through.
  const label = RETRY[code] ?? (code === '' ? 'Try again' : null);
  return (
    label && (
      <button type="submit" className="btn btn-secondary" disabled={disabled}>
        {label}
      </button>
    )
  );
}

const ReviewBag = () => (
  <a href="/cart/" className="btn btn-secondary">
    Review your bag
  </a>
);

function Summary({
  cart,
  totals,
  waiting,
  code,
  setCode,
  promoError,
  setPromoError,
  applyPromo,
  removeCode,
}: {
  cart: ReturnType<typeof cartStore.get>;
  totals: Totals;
  waiting: boolean;
  code: string;
  setCode: (v: string) => void;
  promoError: string;
  setPromoError: (v: string) => void;
  applyPromo: () => Promise<void>;
  removeCode: () => void;
}) {
  const id = useId();
  return (
    <div>
      <ul className="space-y-md">
        {cart.items.map((item) => (
          <li key={item.key} className="flex gap-md">
            <img
              src={item.image}
              alt=""
              width="64"
              height="80"
              className="h-20 w-16 shrink-0 rounded-xs border border-blush-mauve object-cover"
            />
            <div className="min-w-0 flex-1 font-body text-small">
              <p className="font-medium text-charcoal">{item.name}</p>
              {item.optionsLabel && <p className="text-charcoal-muted">{item.optionsLabel}</p>}
              <p className="text-charcoal-muted">Qty {item.qty}</p>
            </div>
            <span className="font-body text-small font-medium text-burgundy tabular-nums">
              {formatINR(item.unitPrice * item.qty)}
            </span>
          </li>
        ))}
      </ul>

      {cart.promoCode ? (
        <div className="mt-md">
          <p className="flex items-center justify-between gap-sm rounded-xs bg-parchment px-md py-sm font-body text-small">
            <span>
              {cart.promoCode}
              {!totals.promoError && ` · ${cart.discountLabel}`}
            </span>
            <button
              type="button"
              className="min-h-[44px] underline underline-offset-4"
              onClick={removeCode}
            >
              Remove
            </button>
          </p>
          {/* The message above the form has announced it. */}
          {totals.promoError && <p className="field-error">{totals.promoError}</p>}
        </div>
      ) : (
        <div className="mt-md">
          <label htmlFor={id} className="field-label">
            Promo code
          </label>
          <div className="flex gap-sm">
            <input
              id={id}
              className="field-input min-w-0 uppercase"
              autoComplete="off"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setPromoError('');
              }}
              aria-invalid={promoError ? 'true' : undefined}
              aria-describedby={promoError ? `${id}-error` : undefined}
            />
            <button
              type="button"
              className="btn btn-secondary shrink-0"
              onClick={() => void whileBusy(applyPromo)}
            >
              Apply
            </button>
          </div>
          {promoError && (
            <p id={`${id}-error`} role="alert" className="field-error">
              {promoError}
            </p>
          )}
        </div>
      )}

      <dl className="mt-md space-y-sm border-t border-blush-mauve pt-md font-body text-body text-charcoal">
        <Row label="Subtotal" value={formatINR(totals.subtotal)} />
        {(totals.discount > 0 || (waiting && cart.promoCode)) && (
          <Row
            label={`Discount (${totals.discountCode ?? cart.promoCode})`}
            value={waiting ? '…' : `−${formatINR(totals.discount)}`}
          />
        )}
        <Row
          label="Shipping"
          value={totals.shipping === 0 ? 'Complimentary' : formatINR(totals.shipping)}
        />
        <div className="flex items-baseline justify-between border-t border-blush-mauve pt-sm">
          <dt className="font-medium">Total</dt>
          <dd className="font-display text-h3 text-burgundy tabular-nums">
            {formatINR(totals.total)}
          </dd>
        </div>
      </dl>
    </div>
  );
}
