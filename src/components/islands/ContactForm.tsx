/**
 * ContactForm — validated contact form (mock: nothing is sent). Errors appear next to each field
 * and are announced; the first invalid field takes focus. Success replaces the form with a status
 * card. Uses the same Zod schema as the mock API service.
 */
import { useState, type SyntheticEvent } from 'react';
import { submitContactForm } from '@/lib/api';
import { contactInputSchema } from '@/lib/schemas';
import { ErrorText, firstIssues, focusFirstInvalid, SentCard } from './formKit';

type FieldName = 'name' | 'email' | 'orderNumber' | 'message';
type Errors = Partial<Record<FieldName, string>>;

const empty = { name: '', email: '', orderNumber: '', message: '' };

export default function ContactForm() {
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  function change(field: FieldName, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = contactInputSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(firstIssues<FieldName>(parsed.error.issues));
      setFailure('');
      focusFirstInvalid();
      return;
    }

    setErrors({});
    setFailure('');
    setSending(true);
    try {
      const result = await submitContactForm(parsed.data);
      setSent(result.message);
      setValues(empty);
    } catch {
      setFailure('Something went wrong sending your note. Please try again.');
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <SentCard title="Note received">
        <p className="mt-sm font-body text-body text-charcoal-muted">{sent}</p>
        <button
          type="button"
          onClick={() => setSent(null)}
          className="btn btn-secondary mt-lg min-h-[44px]"
        >
          Send another note
        </button>
      </SentCard>
    );
  }

  const field = (name: FieldName) => ({
    id: `contact-${name}`,
    name,
    value: values[name],
    'aria-invalid': errors[name] ? ('true' as const) : undefined,
    'aria-describedby': errors[name] ? `contact-${name}-error` : undefined,
    disabled: sending,
    onChange: (event: { target: { value: string } }) => change(name, event.target.value),
  });
  const error = (name: FieldName) => (
    <ErrorText id={`contact-${name}-error`} message={errors[name]} />
  );

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-md">
      <div>
        <label htmlFor="contact-name" className="field-label">
          Full name
        </label>
        <input {...field('name')} type="text" autoComplete="name" className="field-input" />
        {error('name')}
      </div>
      <div>
        <label htmlFor="contact-email" className="field-label">
          Email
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
      <div>
        <label htmlFor="contact-orderNumber" className="field-label">
          Order number <span className="text-charcoal-muted">(optional)</span>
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
        <label htmlFor="contact-message" className="field-label">
          Message
        </label>
        <textarea {...field('message')} rows={6} className="field-input" />
        {error('message')}
      </div>

      <ErrorText alert message={failure} />

      <button
        type="submit"
        disabled={sending}
        className="btn btn-primary min-h-[48px] sm:self-start"
      >
        {sending ? 'Sending…' : 'Send note'}
      </button>
    </form>
  );
}
