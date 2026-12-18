/**
 * ReviewForm — write a review (mock: nothing is stored or published). Same pattern as ContactForm:
 * errors next to each field, focus on the first invalid one, a status card on success.
 */
import { useState, type SyntheticEvent } from 'react';
import { submitReview } from '@/lib/api';
import { reviewInputSchema } from '@/lib/schemas';
import { ErrorText, firstIssues, focusFirstInvalid, SentCard } from './formKit';

type FieldName = 'productSlug' | 'rating' | 'author' | 'city' | 'body';
type Errors = Partial<Record<FieldName, string>>;

const empty: Record<FieldName, string> = {
  productSlug: '',
  rating: '',
  author: '',
  city: '',
  body: '',
};
const RATINGS = [
  '5 – Loved them',
  '4 – Liked them',
  '3 – They were fine',
  '2 – Not for me',
  '1 – Disappointed',
];

export default function ReviewForm({ products }: { products: { slug: string; name: string }[] }) {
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
    const parsed = reviewInputSchema.safeParse({
      ...values,
      rating: values.rating ? Number(values.rating) : undefined,
    });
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
      setSent((await submitReview(parsed.data)).message);
      setValues(empty);
    } catch {
      setFailure('Something went wrong sending your review. Please try again.');
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <SentCard title="Review received" heading="h3">
        <p className="mt-sm font-body text-body text-charcoal-muted">{sent}</p>
        <button
          type="button"
          onClick={() => setSent(null)}
          className="btn btn-secondary mt-lg min-h-[44px]"
        >
          Write another review
        </button>
      </SentCard>
    );
  }

  const field = (name: FieldName) => ({
    id: `review-${name}`,
    name,
    value: values[name],
    'aria-invalid': errors[name] ? ('true' as const) : undefined,
    'aria-describedby': errors[name] ? `review-${name}-error` : undefined,
    disabled: sending,
    onChange: (event: { target: { value: string } }) => change(name, event.target.value),
  });
  const error = (name: FieldName) => (
    <ErrorText id={`review-${name}-error`} message={errors[name]} />
  );

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-md">
      <div className="grid gap-md sm:grid-cols-2">
        <div>
          <label htmlFor="review-productSlug" className="field-label">
            Set
          </label>
          <select {...field('productSlug')} className="field-input">
            <option value="">Choose a set</option>
            {products.map((product) => (
              <option key={product.slug} value={product.slug}>
                {product.name}
              </option>
            ))}
          </select>
          {error('productSlug')}
        </div>
        <div>
          <label htmlFor="review-rating" className="field-label">
            Rating
          </label>
          <select {...field('rating')} className="field-input">
            <option value="">Choose a rating</option>
            {RATINGS.map((label) => (
              <option key={label} value={label[0]}>
                {label}
              </option>
            ))}
          </select>
          {error('rating')}
        </div>
        <div>
          <label htmlFor="review-author" className="field-label">
            Name
          </label>
          <input {...field('author')} type="text" autoComplete="name" className="field-input" />
          {error('author')}
        </div>
        <div>
          <label htmlFor="review-city" className="field-label">
            City
          </label>
          <input
            {...field('city')}
            type="text"
            autoComplete="address-level2"
            className="field-input"
          />
          {error('city')}
        </div>
      </div>
      <div>
        <label htmlFor="review-body" className="field-label">
          Your review
        </label>
        <textarea {...field('body')} rows={5} className="field-input" />
        {error('body')}
      </div>

      <ErrorText alert message={failure} />

      <p className="font-body text-small text-charcoal-muted">
        Your name and city appear with your review. We read every review before it is published.
      </p>
      <button
        type="submit"
        disabled={sending}
        className="btn btn-primary min-h-[48px] sm:self-start"
      >
        {sending ? 'Sending…' : 'Send review'}
      </button>
    </form>
  );
}
