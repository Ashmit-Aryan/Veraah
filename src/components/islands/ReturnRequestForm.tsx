/**
 * ReturnRequestForm — ask to return or exchange a set (mock: nothing is sent). `?order=` fills the
 * order number (the account order page links here). Same pattern as ContactForm.
 */
import { useState, type SyntheticEvent } from 'react';
import { RETURN_REASON_LABELS, RETURN_RESOLUTION_LABELS } from '@/lib/account';
import { submitReturnRequest } from '@/lib/api';
import { Check, CircleAlert } from '@/lib/icons';
import { returnRequestInputSchema } from '@/lib/schemas';
import { useUrlSearch } from './useUrlQuery';

type FieldName = 'orderNumber' | 'email' | 'item' | 'resolution' | 'reason' | 'notes';
type Errors = Partial<Record<FieldName, string>>;

const empty: Record<FieldName, string> = {
  orderNumber: '',
  email: '',
  item: '',
  resolution: '',
  reason: '',
  notes: '',
};

export default function ReturnRequestForm() {
  const search = useUrlSearch();
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ reference: string; message: string } | null>(null);

  // Fill the order number from ?order= once the URL is readable (after hydration).
  const fromUrl = new URLSearchParams(search).get('order') ?? '';
  const [filled, setFilled] = useState('');
  if (fromUrl && fromUrl !== filled) {
    setFilled(fromUrl);
    setValues((current) => ({ ...current, orderNumber: fromUrl }));
  }

  function change(field: FieldName, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = returnRequestInputSchema.safeParse({
      ...values,
      notes: values.notes || undefined,
    });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) next[issue.path[0] as FieldName] ??= issue.message;
      setErrors(next);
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
      setSent(await submitReturnRequest(parsed.data));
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

  const field = (name: FieldName) => ({
    id: `return-${name}`,
    name,
    value: values[name],
    'aria-invalid': errors[name] ? ('true' as const) : undefined,
    'aria-describedby': errors[name] ? `return-${name}-error` : undefined,
    disabled: sending,
    onChange: (event: { target: { value: string } }) => change(name, event.target.value),
  });
  const error = (name: FieldName) =>
    errors[name] && (
      <p id={`return-${name}-error`} className="field-error flex items-center gap-xs">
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
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-md">
      <div className="grid gap-md sm:grid-cols-2">
        <div>
          <label htmlFor="return-orderNumber" className="field-label">
            Order number
          </label>
          <input
            {...field('orderNumber')}
            type="text"
            autoComplete="off"
            placeholder="VRH-2048"
            className="field-input"
          />
          {error('orderNumber')}
        </div>
        <div>
          <label htmlFor="return-email" className="field-label">
            Email used for the order
          </label>
          <input
            {...field('email')}
            type="email"
            inputMode="email"
            autoComplete="email"
            className="field-input"
          />
          {error('email')}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="return-item" className="field-label">
            Which set?
          </label>
          <input
            {...field('item')}
            type="text"
            placeholder="Velvet Oxblood, Almond · Medium · M"
            className="field-input"
          />
          {error('item')}
        </div>
        <div>
          <label htmlFor="return-reason" className="field-label">
            Reason
          </label>
          <select {...field('reason')} className="field-input">
            <option value="">Choose a reason</option>
            {Object.entries(RETURN_REASON_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {error('reason')}
        </div>
        <div>
          <label htmlFor="return-resolution" className="field-label">
            What would you like?
          </label>
          <select {...field('resolution')} className="field-input">
            <option value="">Choose one</option>
            {Object.entries(RETURN_RESOLUTION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {error('resolution')}
        </div>
      </div>
      <div>
        <label htmlFor="return-notes" className="field-label">
          Anything else? <span className="text-charcoal-muted">(optional)</span>
        </label>
        <textarea {...field('notes')} rows={4} className="field-input" />
        {error('notes')}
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
