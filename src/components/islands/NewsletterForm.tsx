/**
 * NewsletterForm — validated email signup with idle, error, submitting and
 * success states. Hydrated `client:visible` in the Footer (and later the Home
 * newsletter band). Uses the same Zod schema as the mock API service.
 */
import { useId, useState, type SyntheticEvent } from 'react';
import { Check, CircleAlert } from '@/lib/icons';
import { newsletterInputSchema } from '@/lib/schemas';
import { subscribeNewsletter } from '@/lib/api';

interface Props {
  variant?: 'band' | 'footer';
  class?: string;
}

type Status = 'idle' | 'submitting' | 'success';

export default function NewsletterForm({ variant = 'band', class: className = '' }: Props) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [message, setMessage] = useState('');
  const isFooter = variant === 'footer';

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = newsletterInputSchema.safeParse({ email: email.trim() });
    if (!parsed.success) {
      setStatus('idle');
      setMessage('');
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid email address.');
      return;
    }

    setError('');
    setStatus('submitting');
    try {
      const result = await subscribeNewsletter(parsed.data);
      setStatus('success');
      setMessage(result.message);
    } catch {
      setStatus('idle');
      setError('Something went wrong. Please try again.');
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className={`w-full ${className}`.trim()}>
      {isFooter ? (
        <label
          htmlFor={inputId}
          className={`field-label ${isFooter ? 'text-champagne-gold' : ''}`.trim()}
        >
          Letters from the atelier
        </label>
      ) : (
        <label htmlFor={inputId} className="sr-only">
          Email address
        </label>
      )}

      <div className="flex flex-col gap-sm sm:flex-row sm:gap-0">
        <input
          id={inputId}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          required
          disabled={status === 'submitting'}
          onChange={(event) => {
            setEmail(event.target.value);
            if (error) setError('');
          }}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`field-input min-w-0 sm:rounded-r-none ${isFooter ? 'bg-parchment' : ''}`.trim()}
        />
        <button
          type="submit"
          disabled={status === 'submitting'}
          className={`btn min-h-[48px] shrink-0 sm:rounded-l-none ${
            isFooter ? 'btn-on-dark' : 'btn-primary'
          }`}
        >
          {status === 'submitting' ? 'Joining…' : 'Subscribe'}
        </button>
      </div>

      {error && (
        <p
          id={errorId}
          role="alert"
          className={`field-error flex items-center gap-xs ${isFooter ? 'text-parchment' : ''}`.trim()}
        >
          <CircleAlert
            size={16}
            strokeWidth={1.5}
            aria-hidden="true"
            focusable="false"
            className={isFooter ? 'text-champagne-gold' : 'text-error'}
          />
          {error}
        </p>
      )}

      <div aria-live="polite">
        {status === 'success' && (
          <p
            className={`mt-sm flex items-start gap-xs font-body text-small ${
              isFooter ? 'text-parchment' : 'text-success'
            }`}
          >
            <Check
              size={16}
              strokeWidth={1.5}
              aria-hidden="true"
              focusable="false"
              className={`mt-0.5 shrink-0 ${isFooter ? 'text-champagne-gold' : 'text-success'}`}
            />
            <span>{message}</span>
          </p>
        )}
      </div>
    </form>
  );
}
