/**
 * CheckoutForm — /checkout/. Validation reuses `checkoutInputSchema`; totals come from `useQuote`.
 * Card details live only in component state: they are never stored, and only the last four digits
 * reach `createOrder`.
 */
import { useEffect, useId, useState, type ReactNode, type SyntheticEvent } from 'react';
import { useStore } from '@nanostores/react';
import { ChevronDown, CircleAlert } from '@/lib/icons';
import { ApiError, createOrder, messageOf, quoteSchema, validateDiscount } from '@/lib/api';
import { validateCard } from '@/lib/card';
import { formatINR } from '@/lib/format';
import { INDIAN_STATES, toNationalMobile } from '@/lib/india';
import { forgetOrderKey, orderKey } from '@/lib/order-key';
import { calculateTotals, paymentOptions, type Totals } from '@/lib/pricing';
import {
  checkoutInputSchema,
  type PaymentMethod,
  type ShippingMethod,
  type ShopSettings,
} from '@/lib/schemas';
import { cartStore, clearCart, removePromo, setPromo } from '@/stores/cart';
import { lastOrderStore } from '@/stores/orders';
import { focusFirstInvalid } from './formKit';
import { useHydrated } from './useHydrated';
import { PriceChanges, useQuote } from './useQuote';

const WALLETS = ['Paytm', 'PhonePe', 'Amazon Pay'];
const UPI_APPS = ['GPay', 'PhonePe', 'Paytm', 'Other UPI app'];

type Errors = Record<string, string>;

const initial = {
  email: '',
  phone: '',
  firstName: '',
  lastName: '',
  street: '',
  city: '',
  state: '',
  pin: '',
  upiApp: UPI_APPS[0],
  wallet: WALLETS[0],
  cardNumber: '',
  cardExpiry: '',
  cardCvc: '',
};

/** The form field a refusal is about. What belongs to no field goes above the form. */
function fieldOf(path: PropertyKey[]): string {
  const name = path.filter((part) => part !== 'shippingAddress').join('.');
  if (name === 'paymentDetail') return 'cardNumber';
  return name in initial ? name : 'form';
}

/** After these, trying the same again can work. The button says what it does. */
const RETRY: Record<string, string> = {
  'price-changed': 'Accept new prices and place order',
  'total-changed': 'Accept new total and place order',
  'payment-failed': 'Retry payment',
};
/** After these it can't: the bag must change first. */
const NEEDS_BAG = ['sold-out', 'unavailable'];

export default function CheckoutForm({
  shipping: shippingRules,
  payments,
}: Pick<ShopSettings, 'shipping' | 'payments'>) {
  const hydrated = useHydrated();
  const cart = useStore(cartStore);
  const [values, setValues] = useState(initial);
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('standard');
  const [chosenPayment, setPayment] = useState<PaymentMethod | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [processing, setProcessing] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);
  const [code, setCode] = useState('');
  const [promoError, setPromoError] = useState('');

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
  // A gift card is emailed before anyone comes to the door, so it can't be paid there.
  const hasGiftCard = cart.items.some((item) => item.kind === 'gift-card');
  const options = paymentOptions(shippingRules.codFee).filter(
    (m) => payments.methods.includes(m.id) && !(m.id === 'cod' && hasGiftCard),
  );
  /** Missing when nothing that is open can pay for this bag. */
  const payment = (options.find((m) => m.id === chosenPayment) ?? options[0])?.id;
  const quote = useQuote(shippingRules, shippingMethod, payment);
  const { totals } = quote;

  if (!hydrated) return <div className="min-h-[24rem]" aria-busy="true" />;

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

  const set = (name: keyof typeof initial) => (value: string) => {
    setValues((v) => ({ ...v, [name]: value }));
    if (errors[name]) setErrors((e) => ({ ...e, [name]: '' }));
  };

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (processing || !payment) return;
    const cardDigits = values.cardNumber.replace(/\s/g, '');
    const paymentDetail =
      payment === 'upi'
        ? values.upiApp
        : payment === 'wallet'
          ? values.wallet
          : payment === 'card'
            ? cardDigits.slice(-4)
            : undefined;

    const parsed = checkoutInputSchema.safeParse({
      email: values.email.trim(),
      phone: values.phone.trim(),
      shippingAddress: {
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        street: values.street.trim(),
        city: values.city.trim(),
        state: values.state,
        pin: values.pin.trim(),
        phone: values.phone.trim(),
      },
      shippingMethod,
      paymentMethod: payment,
      paymentDetail,
      promoCode: cart.promoCode ?? undefined,
      items: cart.items,
    });

    const next: Errors = payment === 'card' ? validateCard(values) : {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        next[fieldOf(issue.path)] ??= issue.message;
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
      lastOrderStore.set(order);
      clearCart();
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
          Object.fromEntries(fields.map(([path, message]) => [fieldOf(path.split('.')), message])),
        ),
      );
      return;
    }
    // The answer holds the new prices or total, so the page shows them at once.
    const now = quoteSchema.safeParse({ items: cart.items, changes: [], ...error.data });
    if (now.success) quote.accept(now.data);
    // That order exists: buying again on purpose is a new one.
    if (error.code === 'already-ordered') forgetOrderKey();
    setFailure(error);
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
    setFailure(null);
  }

  const placeLabel = processing ? 'Processing…' : `Place order — ${formatINR(totals.total)}`;

  return (
    <div className="grid gap-xl lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
      <form id="checkout-form" onSubmit={submit} noValidate className="space-y-xl pb-24 lg:pb-0">
        <h1 className="font-display text-h2-mobile text-burgundy sm:text-h2">Checkout</h1>

        {(failure || quote.error || quote.changes.length > 0) && (
          <div
            role="alert"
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
              {failure?.message || quote.error || 'Some prices in your bag have changed.'}
            </p>
            <PriceChanges changes={quote.changes} />
            {failure ? (
              <NextStep failure={failure} disabled={processing} onRemovePromo={removeCode} />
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
          <Field label="Mobile number" name="phone" error={errors.phone}>
            {(p) => (
              <input
                {...p}
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                value={values.phone}
                onChange={(e) => set('phone')(toNationalMobile(e.target.value))}
              />
            )}
          </Field>
        </fieldset>

        <fieldset className="space-y-md">
          <legend className="font-display text-h3-mobile text-burgundy sm:text-h3">
            Delivery address
          </legend>
          <div className="grid gap-md sm:grid-cols-2">
            <Field label="First name" name="firstName" error={errors.firstName}>
              {(p) => (
                <input
                  {...p}
                  autoComplete="given-name"
                  value={values.firstName}
                  onChange={(e) => set('firstName')(e.target.value)}
                />
              )}
            </Field>
            <Field label="Last name" name="lastName" error={errors.lastName}>
              {(p) => (
                <input
                  {...p}
                  autoComplete="family-name"
                  value={values.lastName}
                  onChange={(e) => set('lastName')(e.target.value)}
                />
              )}
            </Field>
          </div>
          <Field label="Street address & apartment" name="street" error={errors.street}>
            {(p) => (
              <input
                {...p}
                autoComplete="street-address"
                value={values.street}
                onChange={(e) => set('street')(e.target.value)}
              />
            )}
          </Field>
          <div className="grid gap-md sm:grid-cols-3">
            <Field label="City" name="city" error={errors.city}>
              {(p) => (
                <input
                  {...p}
                  autoComplete="address-level2"
                  value={values.city}
                  onChange={(e) => set('city')(e.target.value)}
                />
              )}
            </Field>
            <Field label="State" name="state" error={errors.state}>
              {(p) => (
                <select
                  {...p}
                  autoComplete="address-level1"
                  value={values.state}
                  onChange={(e) => set('state')(e.target.value)}
                >
                  <option value="">Select</option>
                  {INDIAN_STATES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="PIN code" name="pin" error={errors.pin}>
              {(p) => (
                <input
                  {...p}
                  inputMode="numeric"
                  autoComplete="postal-code"
                  value={values.pin}
                  onChange={(e) => set('pin')(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              )}
            </Field>
          </div>
        </fieldset>

        {/* Gift cards are emailed: a bag of only gift cards has nothing to ship. */}
        {ships && (
          <fieldset className="space-y-sm">
            <legend className="mb-sm font-display text-h3-mobile text-burgundy sm:text-h3">
              Shipping method
            </legend>
            <Choice
              name="shipping"
              checked={shippingMethod === 'standard'}
              onSelect={() => setShippingMethod('standard')}
              label="Standard"
              note={`${shippingRules.standardEtaDays.min}–${shippingRules.standardEtaDays.max} business days`}
              price={
                calculateTotals({
                  items: cart.items,
                  rules: { discounts: [], shipping: shippingRules },
                }).shipping === 0
                  ? 'Complimentary'
                  : formatINR(shippingRules.standardFee)
              }
            />
            <Choice
              name="shipping"
              checked={shippingMethod === 'express'}
              onSelect={() => setShippingMethod('express')}
              label="Express"
              note={`${shippingRules.expressEtaDays.min}–${shippingRules.expressEtaDays.max} business days`}
              price={formatINR(shippingRules.expressFee)}
            />
          </fieldset>
        )}

        <fieldset className="space-y-sm">
          <legend className="mb-sm font-display text-h3-mobile text-burgundy sm:text-h3">
            Payment
          </legend>
          {payments.demo && (
            <p className="font-body text-small text-charcoal-muted">
              Demo checkout: no real payment is taken. Use a card ending 0002 (4000 0000 0000 0002)
              to see a failed payment.
            </p>
          )}
          {!payment && (
            <p role="alert" className="field-error">
              Gift cards need online payment, which isn’t open yet.
              {ships && ' Take the gift card out of your bag to pay cash on delivery.'}
            </p>
          )}
          {options.map((m) => (
            <Choice
              key={m.id}
              name="payment"
              checked={payment === m.id}
              onSelect={() => setPayment(m.id)}
              label={m.label}
              note={m.note}
            >
              {payment === m.id && m.id === 'upi' && (
                <Field label="UPI app" name="upiApp">
                  {(p) => (
                    <select
                      {...p}
                      value={values.upiApp}
                      onChange={(e) => set('upiApp')(e.target.value)}
                    >
                      {UPI_APPS.map((a) => (
                        <option key={a}>{a}</option>
                      ))}
                    </select>
                  )}
                </Field>
              )}
              {payment === m.id && m.id === 'wallet' && (
                <Field label="Wallet" name="wallet">
                  {(p) => (
                    <select
                      {...p}
                      value={values.wallet}
                      onChange={(e) => set('wallet')(e.target.value)}
                    >
                      {WALLETS.map((w) => (
                        <option key={w}>{w}</option>
                      ))}
                    </select>
                  )}
                </Field>
              )}
              {payment === m.id && m.id === 'card' && (
                <div className="space-y-md">
                  {/* shortcut: demo card form; only the last four digits leave it. A real launch must use
                      the payment gateway's hosted fields or redirect, so card numbers never touch this
                      site (PCI DSS SAQ A). See SECURITY.md. */}
                  <Field label="Card number" name="cardNumber" error={errors.cardNumber}>
                    {(p) => (
                      <input
                        {...p}
                        inputMode="numeric"
                        autoComplete="cc-number"
                        maxLength={23}
                        placeholder="4242 4242 4242 4242"
                        value={values.cardNumber}
                        onChange={(e) => set('cardNumber')(e.target.value.replace(/[^\d ]/g, ''))}
                      />
                    )}
                  </Field>
                  <div className="grid gap-md sm:grid-cols-2">
                    <Field label="Expiry (MM/YY)" name="cardExpiry" error={errors.cardExpiry}>
                      {(p) => (
                        <input
                          {...p}
                          inputMode="numeric"
                          autoComplete="cc-exp"
                          maxLength={5}
                          placeholder="08/29"
                          value={values.cardExpiry}
                          onChange={(e) => set('cardExpiry')(e.target.value.replace(/[^\d/]/g, ''))}
                        />
                      )}
                    </Field>
                    <Field label="CVC" name="cardCvc" error={errors.cardCvc}>
                      {(p) => (
                        <input
                          {...p}
                          inputMode="numeric"
                          autoComplete="cc-csc"
                          maxLength={4}
                          value={values.cardCvc}
                          onChange={(e) => set('cardCvc')(e.target.value.replace(/\D/g, ''))}
                        />
                      )}
                    </Field>
                  </div>
                </div>
              )}
            </Choice>
          ))}
        </fieldset>

        <button
          type="submit"
          disabled={processing || !payment}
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
            <Summary {...{ cart, totals, code, setCode, promoError, setPromoError, applyPromo }} />
          </div>
        </details>
        <div className="hidden rounded-md border border-blush-mauve bg-ivory p-lg lg:block">
          <h2 className="font-display text-h3 text-burgundy">Order summary</h2>
          <div className="mt-md">
            <Summary {...{ cart, totals, code, setCode, promoError, setPromoError, applyPromo }} />
          </div>
        </div>
      </aside>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-champagne-gold bg-ivory p-md lg:hidden">
        <button
          type="submit"
          form="checkout-form"
          disabled={processing || !payment}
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
  code,
  setCode,
  promoError,
  setPromoError,
  applyPromo,
}: {
  cart: ReturnType<typeof cartStore.get>;
  totals: Totals;
  code: string;
  setCode: (v: string) => void;
  promoError: string;
  setPromoError: (v: string) => void;
  applyPromo: () => void;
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
              {cart.promoCode} · {cart.discountLabel}
            </span>
            <button
              type="button"
              className="min-h-[44px] underline underline-offset-4"
              onClick={removePromo}
            >
              Remove
            </button>
          </p>
          {totals.promoError && (
            <p role="alert" className="field-error">
              {totals.promoError}
            </p>
          )}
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
            <button type="button" className="btn btn-secondary shrink-0" onClick={applyPromo}>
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
        {totals.discount > 0 && (
          <Row
            label={`Discount (${totals.discountCode})`}
            value={`−${formatINR(totals.discount)}`}
          />
        )}
        <Row
          label="Shipping"
          value={totals.shipping === 0 ? 'Complimentary' : formatINR(totals.shipping)}
        />
        {totals.codFee > 0 && <Row label="Cash on delivery fee" value={formatINR(totals.codFee)} />}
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

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-md">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

type ControlProps = {
  id: string;
  name: string;
  className: string;
  'aria-invalid'?: 'true';
  'aria-describedby'?: string;
};

function Field({
  label,
  name,
  error,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  children: (props: ControlProps) => ReactNode;
}) {
  const id = `${useId()}-${name}`;
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children({
        id,
        name,
        className: 'field-input',
        'aria-invalid': error ? 'true' : undefined,
        'aria-describedby': error ? `${id}-error` : undefined,
      })}
      {error && (
        <p id={`${id}-error`} role="alert" className="field-error flex items-start gap-xs">
          <CircleAlert
            size={16}
            strokeWidth={1.5}
            aria-hidden="true"
            focusable="false"
            className="mt-0.5 shrink-0"
          />
          {error}
        </p>
      )}
    </div>
  );
}

function Choice({
  name,
  checked,
  onSelect,
  label,
  note,
  price,
  children,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  label: string;
  note: string;
  price?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={`rounded-md border p-md ${checked ? 'border-burgundy bg-ivory' : 'border-blush-mauve bg-parchment'}`}
    >
      <label className="flex min-h-[44px] cursor-pointer items-center gap-md font-body text-body text-charcoal">
        <input
          type="radio"
          name={name}
          checked={checked}
          onChange={onSelect}
          className="h-5 w-5 accent-burgundy"
        />
        <span className="flex-1">
          {label}
          <span className="block text-small text-charcoal-muted">{note}</span>
        </span>
        {price && <span className="font-medium tabular-nums">{price}</span>}
      </label>
      {children && <div className="mt-md">{children}</div>}
    </div>
  );
}
