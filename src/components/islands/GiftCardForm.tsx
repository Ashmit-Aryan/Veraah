/**
 * GiftCardForm — amount (presets or custom), recipient, note and delivery date, with a live
 * preview. Adds one gift-card line to the bag and opens it. Rules live in `lib/gift-card.ts`.
 */
import { useState, type SyntheticEvent } from 'react';
import { Check, CircleAlert, ShoppingBag } from '@/lib/icons';
import { formatDate, formatINR, toIsoDate } from '@/lib/format';
import {
  GIFT_CARD_AMOUNTS,
  GIFT_CARD_MAX,
  GIFT_CARD_MIN,
  giftCardAmount,
  giftCardLine,
  parseGiftCard,
  type GiftCardErrors,
  type GiftCardField,
  type GiftCardForm as Form,
} from '@/lib/gift-card';
import { addItem } from '@/stores/cart';
import { openCartDrawer, showToast } from '@/stores/ui';
import { useHydrated } from './useHydrated';

const initial: Form = {
  amount: '1000',
  customAmount: '',
  recipientName: '',
  recipientEmail: '',
  note: '',
  deliveryDate: '',
};

export default function GiftCardForm() {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<GiftCardErrors>({});
  // "Today" is only known in the browser; the prerendered page leaves the date empty.
  const today = useHydrated() ? toIsoDate() : '';
  const deliveryDate = form.deliveryDate || today;

  function change(field: keyof Form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    const key = field === 'amount' ? 'customAmount' : field;
    if (errors[key as GiftCardField]) setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = parseGiftCard({ ...form, deliveryDate });
    if (!result.ok) {
      setErrors(result.errors);
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    // getRandomValues works on plain http too (say, a phone on the local network); randomUUID doesn't.
    const id = Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join(
      '',
    );
    addItem(giftCardLine(result.details, id));
    openCartDrawer();
    showToast(`Gift card for ${result.details.recipientName} added to your bag`, 'success');
    setForm(initial);
    setErrors({});
  }

  const amount = giftCardAmount(form);
  const field = (name: GiftCardField) => ({
    id: `gift-${name}`,
    name,
    value: name === 'deliveryDate' ? deliveryDate : form[name],
    'aria-invalid': errors[name] ? ('true' as const) : undefined,
    'aria-describedby': errors[name] ? `gift-${name}-error` : undefined,
    onChange: (event: { target: { value: string } }) => change(name, event.target.value),
  });
  const error = (name: GiftCardField) =>
    errors[name] && (
      <p id={`gift-${name}-error`} className="field-error flex items-center gap-xs">
        <CircleAlert
          size={16}
          strokeWidth={1.5}
          aria-hidden="true"
          focusable="false"
          className="text-error"
        />
        {errors[name]}
      </p>
    );

  return (
    <div className="grid gap-xl lg:grid-cols-2 lg:gap-2xl">
      {/* The preview repeats what the fields already say, so screen readers skip it. */}
      <div aria-hidden="true" className="lg:sticky lg:top-[6rem] lg:self-start">
        <div className="relative flex aspect-[1.6] flex-col justify-between overflow-hidden rounded-md border-2 border-champagne-gold bg-deep-oxblood p-lg text-parchment shadow-popover">
          <p className="font-display text-h3 tracking-[0.3em] text-champagne-gold">VERAAH</p>
          <div>
            <p className="font-display text-h1-mobile tabular-nums sm:text-h1">
              {amount === null ? '₹—' : formatINR(amount)}
            </p>
            <p className="mt-xs font-body text-small text-parchment/80">
              {form.recipientName.trim() ? `For ${form.recipientName.trim()}` : 'Gift card'}
              {deliveryDate && ` · ${formatDate(deliveryDate)}`}
            </p>
          </div>
        </div>
        {form.note.trim() && (
          <p className="mt-md font-display text-body-lg text-charcoal-muted italic">
            “{form.note.trim()}”
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-md">
        <fieldset>
          <legend className="field-label">Amount</legend>
          <div className="flex flex-wrap gap-sm">
            {[...GIFT_CARD_AMOUNTS.map(String), 'custom'].map((value) => (
              <button
                key={value}
                type="button"
                className="chip min-w-[44px] justify-center"
                aria-pressed={form.amount === value}
                onClick={() => change('amount', value)}
              >
                {value === 'custom' ? 'Custom' : formatINR(Number(value))}
                {form.amount === value && (
                  <Check
                    size={16}
                    strokeWidth={2}
                    aria-hidden="true"
                    focusable="false"
                    className="shrink-0"
                  />
                )}
              </button>
            ))}
          </div>
        </fieldset>
        {form.amount === 'custom' && (
          <div>
            <label htmlFor="gift-customAmount" className="field-label">
              Custom amount ({formatINR(GIFT_CARD_MIN)} to {formatINR(GIFT_CARD_MAX)})
            </label>
            <input
              {...field('customAmount')}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              className="field-input"
            />
            {error('customAmount')}
          </div>
        )}
        <div>
          <label htmlFor="gift-recipientName" className="field-label">
            Recipient’s name
          </label>
          <input
            {...field('recipientName')}
            type="text"
            autoComplete="off"
            className="field-input"
          />
          {error('recipientName')}
        </div>
        <div>
          <label htmlFor="gift-recipientEmail" className="field-label">
            Recipient’s email
          </label>
          <input
            {...field('recipientEmail')}
            type="email"
            inputMode="email"
            autoComplete="off"
            className="field-input"
          />
          {error('recipientEmail')}
        </div>
        <div>
          <label htmlFor="gift-note" className="field-label">
            Personal note{' '}
            <span className="text-charcoal-muted">(optional, up to 200 characters)</span>
          </label>
          <textarea {...field('note')} rows={3} maxLength={200} className="field-input" />
          {error('note')}
        </div>
        <div>
          <label htmlFor="gift-deliveryDate" className="field-label">
            Delivery date
          </label>
          <input
            {...field('deliveryDate')}
            type="date"
            min={today || undefined}
            className="field-input"
          />
          {error('deliveryDate')}
          <p className="mt-xs font-body text-small text-charcoal-muted">
            We email the card to the recipient on this date.
          </p>
        </div>
        <button type="submit" className="btn btn-primary min-h-[48px] sm:self-start">
          <ShoppingBag size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
          Add gift card to bag
        </button>
      </form>
    </div>
  );
}
