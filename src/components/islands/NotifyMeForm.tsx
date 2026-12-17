/** Back-in-stock email signup for a sold-out variant (mock service). */
import { useId, useState, type SyntheticEvent } from 'react';
import { Check, CircleAlert } from '@/lib/icons';
import { notifyMe } from '@/lib/api';
import { notifyMeInputSchema } from '@/lib/schemas';

interface Props {
  productSlug: string;
  variantId: string;
}

export default function NotifyMeForm({ productSlug, variantId }: Props) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = notifyMeInputSchema.safeParse({ productSlug, variantId, email: email.trim() });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid email address.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      setMessage((await notifyMe(parsed.data)).message);
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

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
      <div className="flex flex-col gap-sm sm:flex-row sm:gap-0">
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
          className="field-input min-w-0 sm:rounded-r-none"
        />
        <button
          type="submit"
          disabled={submitting}
          className="btn btn-primary min-h-[48px] shrink-0 sm:rounded-l-none"
        >
          {submitting ? 'Saving…' : 'Notify me'}
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="field-error flex items-center gap-xs">
          <CircleAlert size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
          {error}
        </p>
      )}
    </form>
  );
}
