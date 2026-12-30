/**
 * CustomOrderForm — one-page request for a made-to-order set, with photos. Everything after it happens
 * on the request's private page (MyCustomOrder).
 */
import { useState, type SyntheticEvent } from 'react';
import { messageOf, sendCustomMessage, submitCustomOrder } from '@/lib/api';
import {
  MAX_REQUEST_PHOTOS,
  parseCustomOrder,
  type CustomOrderErrors,
  type CustomOrderField,
  type CustomOrderForm as Values,
} from '@/lib/custom-order';
import { formatINR, toIsoDate } from '@/lib/format';
import { useHydrated } from './useHydrated';
import { filled, usePrefill } from './usePrefill';
import { ErrorText, focusFirstInvalid, SentCard } from './formKit';
import PickedPhotos from './PickedPhotos';
import PriceSlider from './PriceSlider';

const empty: Values = {
  measurements: '',
  designNotes: '',
  budget: '2500',
  eventDate: '',
  name: '',
  email: '',
  whatsapp: '',
};

/** `whatsapp`: news about it goes by WhatsApp too. */
export default function CustomOrderForm({ whatsapp }: { whatsapp: boolean }) {
  const today = useHydrated() ? toIsoDate() : '';
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<CustomOrderErrors>({});
  const [failure, setFailure] = useState('');
  const [sending, setSending] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [sent, setSent] = useState<{
    reference: string;
    message: string;
    token: string;
    lost: number;
  } | null>(null);
  usePrefill(({ name, email, phone }) =>
    setValues((v) => filled(v, { name, email, whatsapp: phone })),
  );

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
      focusFirstInvalid();
      return;
    }
    setErrors({});
    setFailure('');
    setSending(true);
    try {
      const answer = await submitCustomOrder(result.data);
      // The request exists now, so a photo that fails doesn't undo it.
      let lost = 0;
      for (const jpeg of photos) {
        await sendCustomMessage(answer.token, { jpeg }).catch(() => (lost += 1));
      }
      setSent({ ...answer, lost });
      setValues(empty);
      setPhotos([]);
    } catch (error) {
      setFailure(messageOf(error));
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <SentCard title="Request received">
        <p className="mt-sm font-body text-body text-charcoal">
          Your reference is <strong className="font-medium">#{sent.reference}</strong>.
        </p>
        <p className="mt-sm font-body text-body text-charcoal-muted">{sent.message}</p>
        {sent.lost > 0 && (
          <p className="mt-sm font-body text-body text-error">
            {sent.lost === 1 ? 'One photo wasn’t' : `${sent.lost} photos weren’t`} sent. Add{' '}
            {sent.lost === 1 ? 'it' : 'them'} again on your page.
          </p>
        )}
        <a href={`/my-custom-order/#${sent.token}`} className="btn btn-primary mt-lg">
          Open your private page
        </a>
      </SentCard>
    );
  }

  const hints: Partial<Record<CustomOrderField, string>> = {
    ...HINTS,
    whatsapp: whatsapp
      ? 'We send news about your set here, and by email.'
      : 'So we can reach you about your set. The news comes by email.',
  };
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
      <ErrorText id={`custom-${name}-error`} message={errors[name]} />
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
          Anything else you want to add? <span className="text-charcoal-muted">(optional)</span>
        </label>
        <textarea {...field('designNotes')} rows={2} maxLength={1200} className="field-input" />
        {below('designNotes')}
      </div>
      <PickedPhotos
        id="custom-photos"
        label={`Photos of your nails or looks you love (optional, up to ${MAX_REQUEST_PHOTOS})`}
        max={MAX_REQUEST_PHOTOS}
        photos={photos}
        onChange={setPhotos}
        disabled={sending}
      />
      <div className="grid gap-md sm:grid-cols-2">
        <div>
          <p className="field-label">
            <label htmlFor="custom-budget">Your budget:</label>{' '}
            {/* The slider says it to screen readers. */}
            <span aria-hidden="true">up to {formatINR(Number(values.budget))}</span>
          </p>
          <PriceSlider
            thumbs={[
              {
                input: field('budget'),
                price: Number(values.budget),
                text: `Up to ${formatINR(Number(values.budget))}`,
                onPrice: (price) => change('budget', String(price)),
              },
            ]}
          />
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
            WhatsApp number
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

      <ErrorText alert message={failure} />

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

const HINTS: Partial<Record<CustomOrderField, string>> = {
  measurements:
    'Nail widths in millimetres, thumb to little finger, or the size you usually wear (XS to L). Our sizing guide shows how to measure.',
};
