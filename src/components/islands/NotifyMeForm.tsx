/** Back-in-stock signup for a sold-out variant: by email, and by WhatsApp when a number is typed. */
import { useId, useState, type SyntheticEvent } from 'react';
import { Check } from '@/lib/icons';
import { messageOf, notifyMe } from '@/lib/api';
import { notifyMeInputSchema } from '@/lib/schemas';
import { ErrorText, firstIssues, focusFirstInvalid } from './formKit';

interface Props {
  productSlug: string;
  variantId: string;
  /** The shop has WhatsApp, so a phone number may be added. */
  whatsapp: boolean;
}

export default function NotifyMeForm({ productSlug, variantId, whatsapp }: Props) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const phoneId = `${inputId}-phone`;
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = notifyMeInputSchema.safeParse({
      productSlug,
      variantId,
      email: email.trim(),
      phone: whatsapp ? phone : undefined,
    });
    if (!parsed.success) {
      const wrong = firstIssues<'email' | 'phone'>(parsed.error.issues);
      focusFirstInvalid(() => {
        setError(wrong.email ?? '');
        setPhoneError(wrong.phone ?? '');
      }, event.currentTarget);
      return;
    }
    setError('');
    setPhoneError('');
    setSubmitting(true);
    try {
      setMessage((await notifyMe(parsed.data)).message);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setSubmitting(false);
    }
  }

  const emailError = <ErrorText id={errorId} alert message={error} />;

  if (message) {
    return (
      <p role="status" className="flex items-start gap-xs font-body text-small text-success">
        <Check
          size={16}
          strokeWidth={1.5}
          aria-hidden="true"
          focusable="false"
          className="mt-0.5 shrink-0"
        />
        {message}
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <label htmlFor={inputId} className="field-label">
        This combination is sold out. Email me when it&rsquo;s back
      </label>
      <div className={`flex flex-col ${whatsapp ? 'gap-md' : 'gap-sm sm:flex-row sm:gap-0'}`}>
        <input
          id={inputId}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          disabled={submitting}
          onChange={(event) => {
            setEmail(event.target.value);
            if (error) setError('');
          }}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`field-input min-w-0 ${whatsapp ? '' : 'sm:rounded-r-none'}`}
        />
        {whatsapp && emailError}
        {whatsapp && (
          <div>
            <label htmlFor={phoneId} className="field-label">
              WhatsApp number (optional, to hear it there too)
            </label>
            <input
              id={phoneId}
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              value={phone}
              disabled={submitting}
              onChange={(event) => {
                setPhone(event.target.value);
                setPhoneError('');
              }}
              aria-invalid={phoneError ? 'true' : undefined}
              aria-describedby={phoneError ? `${phoneId}-error` : undefined}
              className="field-input"
            />
            <ErrorText id={`${phoneId}-error`} message={phoneError} />
          </div>
        )}
        <button
          type="submit"
          disabled={submitting}
          className={`btn btn-primary min-h-[48px] shrink-0 ${whatsapp ? '' : 'sm:rounded-l-none'}`}
        >
          {submitting ? 'Saving…' : 'Notify me'}
        </button>
      </div>
      {!whatsapp && emailError}
    </form>
  );
}
