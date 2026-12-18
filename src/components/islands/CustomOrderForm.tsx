/**
 * CustomOrderForm — one-page request for a made-to-order set (mock: nothing is sent). Photos are
 * not uploaded here: the confirmation asks the customer to reply to our email with them.
 */
import { useState, type SyntheticEvent } from 'react';
import { Check, CircleAlert } from '@/lib/icons';
import { submitCustomOrder } from '@/lib/api';
import {
  parseCustomOrder,
  type CustomOrderErrors,
  type CustomOrderField,
  type CustomOrderForm as Values,
} from '@/lib/custom-order';
import { toIsoDate } from '@/lib/format';
import { CUSTOM_ORDER_BUDGETS } from '@/lib/schemas';
import { useHydrated } from './useHydrated';

const empty: Values = {
  measurements: '',
  designNotes: '',
  budget: '',
  eventDate: '',
  name: '',
  email: '',
  whatsapp: '',
};

export default function CustomOrderForm() {
  const today = useHydrated() ? toIsoDate() : '';
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<CustomOrderErrors>({});
  const [failure, setFailure] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ reference: string; message: string } | null>(null);

  function change(field: CustomOrderField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = parseCustomOrder(values);
    if (!result.ok) {
      setErrors(result.errors);
      setFailure('');
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    setErrors({});
    setFailure('');
    setSending(true);
    try {
      setSent(await submitCustomOrder(result.data));
      setValues(empty);
    } catch {
      setFailure('Something went wrong sending your request. Please try again.');
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div
        role="status"
        className="rounded-md border border-champagne-gold/60 bg-ivory p-lg text-center"
      >
        <Check
          size={28}
          strokeWidth={1.5}
          aria-hidden="true"
          focusable="false"
          className="mx-auto text-success"
        />
        <h2 className="mt-sm font-display text-h3-mobile text-burgundy sm:text-h3">
          Request received
        </h2>
        <p className="mt-sm font-body text-body text-charcoal">
          Your reference is <strong className="font-medium">#{sent.reference}</strong>.
        </p>
        <p className="mt-sm font-body text-body text-charcoal-muted">{sent.message}</p>
      </div>
    );
  }

  const field = (name: CustomOrderField) => ({
    id: `custom-${name}`,
    name,
    value: values[name],
    'aria-invalid': errors[name] ? ('true' as const) : undefined,
    'aria-describedby':
      [errors[name] && `custom-${name}-error`, hints[name] && `custom-${name}-hint`]
        .filter(Boolean)
        .join(' ') || undefined,
    disabled: sending,
    onChange: (event: { target: { value: string } }) => change(name, event.target.value),
  });
  const below = (name: CustomOrderField) => (
    <>
      {hints[name] && (
        <p id={`custom-${name}-hint`} className="mt-xs font-body text-small text-charcoal-muted">
          {hints[name]}
        </p>
      )}
      {errors[name] && (
        <p id={`custom-${name}-error`} className="field-error flex items-center gap-xs">
          <CircleAlert
            size={16}
            strokeWidth={1.5}
            aria-hidden="true"
            focusable="false"
            className="text-error"
          />
          {errors[name]}
        </p>
      )}
    </>
  );
  const optional = <span className="text-charcoal-muted">(optional)</span>;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-md">
      <div>
        <label htmlFor="custom-measurements" className="field-label">
          Your sizes
        </label>
        <textarea {...field('measurements')} rows={3} className="field-input" />
        {below('measurements')}
      </div>
      <div>
        <label htmlFor="custom-designNotes" className="field-label">
          The set you have in mind
        </label>
        <textarea {...field('designNotes')} rows={5} className="field-input" />
        {below('designNotes')}
      </div>
      <div className="grid gap-md sm:grid-cols-2">
        <div>
          <label htmlFor="custom-budget" className="field-label">
            Budget
          </label>
          <select {...field('budget')} className="field-input">
            <option value="">Choose a budget</option>
            {CUSTOM_ORDER_BUDGETS.map((budget) => (
              <option key={budget} value={budget}>
                {budget}
              </option>
            ))}
          </select>
          {below('budget')}
        </div>
        <div>
          <label htmlFor="custom-eventDate" className="field-label">
            Event date {optional}
          </label>
          <input
            {...field('eventDate')}
            type="date"
            min={today || undefined}
            className="field-input"
          />
          {below('eventDate')}
        </div>
        <div>
          <label htmlFor="custom-name" className="field-label">
            Name
          </label>
          <input {...field('name')} type="text" autoComplete="name" className="field-input" />
          {below('name')}
        </div>
        <div>
          <label htmlFor="custom-email" className="field-label">
            Email
          </label>
          <input
            {...field('email')}
            type="email"
            inputMode="email"
            autoComplete="email"
            className="field-input"
          />
          {below('email')}
        </div>
        <div>
          <label htmlFor="custom-whatsapp" className="field-label">
            WhatsApp number {optional}
          </label>
          <input
            {...field('whatsapp')}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            className="field-input"
          />
          {below('whatsapp')}
        </div>
      </div>

      {failure && (
        <p role="alert" className="field-error flex items-center gap-xs">
          <CircleAlert
            size={16}
            strokeWidth={1.5}
            aria-hidden="true"
            focusable="false"
            className="text-error"
          />
          {failure}
        </p>
      )}

      <button
        type="submit"
        disabled={sending}
        className="btn btn-primary min-h-[48px] sm:self-start"
      >
        {sending ? 'Sending…' : 'Send request'}
      </button>
    </form>
  );
}

const hints: Partial<Record<CustomOrderField, string>> = {
  measurements:
    'Nail widths in millimetres, thumb to little finger, or the size you usually wear (XS to L). Not sure? Start with our sizing kit.',
  designNotes:
    'Colours, shape, length, finish and the occasion. You can send photos after we reply.',
};
