/**
 * What it takes to pay: phone, address and payment method. For the checkout and for a custom order.
 * Card details live only in component state: they are never stored, and only the last four digits go out.
 */
import { useId, useRef, useState, type ReactNode } from 'react';
import { checkDelivery } from '@/lib/api';
import { storeConfig } from '@/lib/config';
import { CircleAlert } from '@/lib/icons';
import { INDIAN_STATES, toNationalMobile } from '@/lib/india';
import { PAYMENT_OPTIONS, type DeliveryEstimate, type Place } from '@/lib/pricing';
import type { PaymentMethod, ShopSettings } from '@/lib/schemas';

const WALLETS = ['Paytm', 'PhonePe', 'Amazon Pay'];
const UPI_APPS = ['GPay', 'PhonePe', 'Paytm', 'Other UPI app'];

export type PayerErrors = Record<string, string>;

export const emptyPayer = {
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
type Payer = typeof emptyPayer;

/** The form field a refusal is about, or "form" when it isn't one of `values`. */
export function fieldOf(path: PropertyKey[], values: object): string {
  const name = path.filter((part) => part !== 'shippingAddress').join('.');
  if (name === 'paymentDetail') return 'cardNumber';
  return name in values ? name : 'form';
}

/** The form as the backend takes it. */
export const payerInput = (values: Payer, paymentMethod: PaymentMethod) => ({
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
  paymentMethod,
  paymentDetail: {
    upi: values.upiApp,
    wallet: values.wallet,
    card: values.cardNumber.replace(/\s/g, '').slice(-4),
  }[paymentMethod],
});

interface Fields {
  values: Payer;
  errors: PayerErrors;
  set: (name: keyof Payer) => (value: string) => void;
}

export function PhoneField({ values, errors, set }: Fields) {
  return (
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
  );
}

/**
 * `ships`: false when everything goes by email. Typing the PIN code fills in the city and state, and
 * says whether we deliver there. It never holds the order up: that is checked again when it is placed.
 */
export function AddressFields({ values, errors, set, ships = true }: Fields & { ships?: boolean }) {
  const resultId = useId();
  const cityField = useRef<HTMLInputElement>(null);
  const stateField = useRef<HTMLSelectElement>(null);
  const filled = useRef<Place>({ city: '', state: '' });
  const asked = useRef('');
  const [checking, setChecking] = useState(false);
  const [answer, setAnswer] = useState<DeliveryEstimate | null>(null);

  async function typePin(pin: string) {
    if (pin === values.pin) return;
    set('pin')(pin);
    setAnswer(null);
    asked.current = pin;
    setChecking(pin.length === 6);
    if (pin.length !== 6) return;
    const found = await checkDelivery(pin).catch(() => null);
    if (asked.current !== pin) return; // the PIN code has changed since
    setChecking(false);
    setAnswer(found);
    if (!found?.ok || !found.place) return;
    // What the shopper typed stays.
    const { city, state } = found.place;
    if (['', filled.current.city].includes(cityField.current!.value)) set('city')(city);
    if (['', filled.current.state].includes(stateField.current!.value)) set('state')(state);
    filled.current = found.place;
  }

  const place = answer?.ok && answer.place && `${answer.place.city}, ${answer.place.state}`;
  const refused = ships && answer?.ok && !answer.serviceable;
  return (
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
      <div>
        <Field label="PIN code" name="pin" error={errors.pin} hint={resultId}>
          {(p) => (
            <input
              {...p}
              inputMode="numeric"
              autoComplete="postal-code"
              value={values.pin}
              onChange={(e) => void typePin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          )}
        </Field>
        <p
          id={resultId}
          aria-live="polite"
          className={`mt-xs min-h-6 font-body text-small ${refused ? 'text-error' : 'text-charcoal-muted'}`}
        >
          {checking
            ? 'Looking up your PIN code…'
            : answer?.ok
              ? [
                  place && `${place}.`,
                  ships && (answer.serviceable ? 'We deliver here.' : answer.etaLabel),
                ]
                  .filter(Boolean)
                  .join(' ')
              : 'It fills in your city and state.'}
        </p>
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
      <div className="grid gap-md sm:grid-cols-2">
        <Field label="City" name="city" error={errors.city}>
          {(p) => (
            <input
              {...p}
              ref={cityField}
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
              ref={stateField}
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
      </div>
    </fieldset>
  );
}

export function PaymentFields({
  values,
  errors,
  set,
  payments,
  method,
  onMethod,
}: Fields & {
  payments: ShopSettings['payments'];
  method: PaymentMethod;
  onMethod: (method: PaymentMethod) => void;
}) {
  if (payments.byHand) {
    return (
      <section aria-labelledby="payment-title">
        <h2 id="payment-title" className="font-display text-h3-mobile text-burgundy sm:text-h3">
          Payment by UPI
        </h2>
        <p className="mt-sm mb-md font-body text-body text-charcoal-muted">
          On the next page you pay with a QR code, your UPI app or our UPI ID.
        </p>
        <WhyByHand />
      </section>
    );
  }
  const options = PAYMENT_OPTIONS.filter((m) => payments.methods.includes(m.id));
  return (
    <fieldset className="space-y-sm">
      <legend className="mb-sm font-display text-h3-mobile text-burgundy sm:text-h3">
        Payment
      </legend>
      {payments.demo && (
        <p className="font-body text-small text-charcoal-muted">
          Demo checkout: no real payment is taken. Use a card ending 0002 (4000 0000 0000 0002) to
          see a failed payment.
        </p>
      )}
      {options.map((m) => (
        <Choice
          key={m.id}
          name="payment"
          checked={method === m.id}
          onSelect={() => onMethod(m.id)}
          label={m.label}
          note={m.note}
        >
          {method === m.id && m.id === 'upi' && (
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
          {method === m.id && m.id === 'wallet' && (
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
          {method === m.id && m.id === 'card' && (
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
  );
}

/** Why there is no payment company. The owner's words to shoppers, at the checkout and when they pay. */
export const WhyByHand = () => (
  <div className="rounded-md border border-champagne-gold/60 bg-ivory p-md font-body text-body text-charcoal">
    <p className="font-medium text-burgundy">Why you pay us directly</p>
    <p className="mt-xs">
      We are a small atelier, and each set is finished by hand. Payment companies take a fee from
      every order, so for now you pay us directly by UPI. We check each payment ourselves and email
      you {storeConfig.brand.replyTime}.
    </p>
  </div>
);

export function Row({ label, value }: { label: string; value: string }) {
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

export function Field({
  label,
  name,
  error,
  hint,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  /** The id of a text that belongs to the field. */
  hint?: string;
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
        'aria-describedby': [error && `${id}-error`, hint].filter(Boolean).join(' ') || undefined,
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
  children,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  label: string;
  note: string;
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
      </label>
      {children && <div className="mt-md">{children}</div>}
    </div>
  );
}
