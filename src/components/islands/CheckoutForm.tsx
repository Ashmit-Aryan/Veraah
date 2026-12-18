/**
 * CheckoutForm — /checkout/ (demo: no real payment is taken).
 * Validation reuses `checkoutInputSchema`; totals come from `calculateTotals`.
 * Card details live only in component state: they are never stored, and only
 * the last four digits reach `createOrder`.
 */
import { useEffect, useId, useMemo, useState, type ReactNode, type SyntheticEvent } from 'react';
import { useStore } from '@nanostores/react';
import { ChevronDown, CircleAlert } from '@/lib/icons';
import {
  OrderItemError,
  PaymentFailedError,
  PriceChangedError,
  type PriceChange,
  calculateTotals,
  createOrder,
  validateDiscount,
} from '@/lib/api';
import { policies } from '@/lib/config';
import { validateCard } from '@/lib/card';
import { formatINR } from '@/lib/format';
import { INDIAN_STATES, toNationalMobile } from '@/lib/india';
import { checkoutInputSchema, type PaymentMethod, type ShippingMethod } from '@/lib/schemas';
import { cartStore, clearCart, removePromo, replaceItems, setPromo } from '@/stores/cart';
import { lastOrderStore } from '@/stores/orders';
import { useHydrated } from './useHydrated';

const WALLETS = ['Paytm', 'PhonePe', 'Amazon Pay'];
const UPI_APPS = ['GPay', 'PhonePe', 'Paytm', 'Other UPI app'];

const PAYMENTS: Array<{ id: PaymentMethod; label: string; note: string }> = [
  { id: 'upi', label: 'UPI (GPay, PhonePe, Paytm)', note: 'Instant' },
  { id: 'card', label: 'Credit / Debit card', note: 'Visa · Mastercard · RuPay' },
  { id: 'wallet', label: 'Wallet', note: 'Paytm · PhonePe · Amazon Pay' },
  { id: 'cod', label: 'Cash on delivery', note: `+${formatINR(policies.shipping.codFee)}` },
];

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

export default function CheckoutForm() {
  const hydrated = useHydrated();
  const cart = useStore(cartStore);
  const [values, setValues] = useState(initial);
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('standard');
  const [chosenPayment, setPayment] = useState<PaymentMethod>('upi');
  const [errors, setErrors] = useState<Errors>({});
  const [processing, setProcessing] = useState(false);
  const [failure, setFailure] = useState('');
  const [priceChanges, setPriceChanges] = useState<PriceChange[] | null>(null); // set when the bag was re-priced
  const [failureNeedsBag, setFailureNeedsBag] = useState(false); // retrying can't help: the bag must change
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

  // Gift cards are emailed: with nothing to deliver there is no cash on delivery.
  const ships = cart.items.some((item) => item.kind !== 'gift-card');
  const payment = !ships && chosenPayment === 'cod' ? 'upi' : chosenPayment;
  const payments = ships ? PAYMENTS : PAYMENTS.filter((m) => m.id !== 'cod');

  const totals = useMemo(
    () =>
      calculateTotals({
        items: cart.items,
        promoCode: cart.promoCode,
        shippingMethod,
        paymentMethod: payment,
      }),
    [cart.items, cart.promoCode, shippingMethod, payment],
  );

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
    if (processing) return;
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
        const path = issue.path.filter((p) => p !== 'shippingAddress').join('.');
        const key = path === 'items' ? 'form' : path;
        if (!next[key]) next[key] = issue.message;
      }
    }
    if (Object.keys(next).length > 0 || !parsed.success) {
      setErrors(next);
      const first = document.querySelector<HTMLElement>('[aria-invalid="true"]');
      first?.focus();
      return;
    }

    setErrors({});
    setFailure('');
    setFailureNeedsBag(false);
    setPriceChanges(null);
    setProcessing(true);
    try {
      const order = await createOrder(parsed.data);
      lastOrderStore.set(order);
      clearCart();
      window.location.assign('/order-confirmation/');
    } catch (error) {
      if (error instanceof PriceChangedError) {
        replaceItems(error.items);
        setPriceChanges(error.changes);
      } else if (error instanceof OrderItemError) setFailureNeedsBag(true);
      setFailure(
        error instanceof PaymentFailedError || error instanceof OrderItemError
          ? error.message
          : 'Something went wrong placing your order. Please try again.',
      );
      setProcessing(false);
    }
  }

  async function applyPromo() {
    try {
      const result = await validateDiscount(code, cart.items);
      if (result.ok) {
        setPromo(result.code, result.label);
        setCode('');
        setPromoError('');
      } else setPromoError(result.error);
    } catch {
      setPromoError('We couldn’t check that code. Please try again.');
    }
  }

  const placeLabel = processing ? 'Processing…' : `Place order — ${formatINR(totals.total)}`;

  return (
    <div className="grid gap-xl lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
      <form id="checkout-form" onSubmit={submit} noValidate className="space-y-xl pb-24 lg:pb-0">
        <h1 className="font-display text-h2-mobile text-burgundy sm:text-h2">Checkout</h1>

        {failure && (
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
              {failure}
            </p>
            {priceChanges && priceChanges.length > 0 && (
              <ul className="w-full font-body text-small text-charcoal">
                {priceChanges.map((change) => (
                  <li key={change.label}>
                    {change.label}: {formatINR(change.from)} → {formatINR(change.to)}
                  </li>
                ))}
              </ul>
            )}
            {failureNeedsBag ? (
              <a href="/cart/" className="btn btn-secondary">
                Review your bag
              </a>
            ) : (
              <button type="submit" className="btn btn-secondary" disabled={processing}>
                {priceChanges ? 'Accept new prices and place order' : 'Retry payment'}
              </button>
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
              note={`${policies.shipping.standardEtaDays.min}–${policies.shipping.standardEtaDays.max} business days`}
              price={
                calculateTotals({ items: cart.items, shippingMethod: 'standard' }).shipping === 0
                  ? 'Complimentary'
                  : formatINR(policies.shipping.standardFee)
              }
            />
            <Choice
              name="shipping"
              checked={shippingMethod === 'express'}
              onSelect={() => setShippingMethod('express')}
              label="Express"
              note={`${policies.shipping.expressEtaDays.min}–${policies.shipping.expressEtaDays.max} business days`}
              price={formatINR(policies.shipping.expressFee)}
            />
          </fieldset>
        )}

        <fieldset className="space-y-sm">
          <legend className="mb-sm font-display text-h3-mobile text-burgundy sm:text-h3">
            Payment
          </legend>
          <p className="font-body text-small text-charcoal-muted">
            Demo checkout: no real payment is taken. Use a card ending 0002 (4000 0000 0000 0002) to
            see a failed payment.
          </p>
          {payments.map((m) => (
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
          disabled={processing}
          className="btn btn-primary w-full"
        >
          {placeLabel}
        </button>
      </div>
    </div>
  );
}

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
  totals: ReturnType<typeof calculateTotals>;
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
