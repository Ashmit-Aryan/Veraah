/**
 * OrderTracking — find an order by number and email, then show its progress. `?order=` fills the
 * number (the confirmation page links here); the email is never put in the URL.
 * shortcut: orders live in the browser they were placed in (mock db); a backend lookup replaces
 * trackOrder() later without changing this island.
 */
import { useEffect, useState, type SyntheticEvent } from 'react';
import { ORDER_STATUS_LABELS } from '@/lib/account';
import { trackOrder } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { CircleAlert } from '@/lib/icons';
import { trackOrderInputSchema, type Order } from '@/lib/schemas';
import OrderTimeline from './OrderTimeline';
import { useUrlSearch } from './useUrlQuery';

type FieldName = 'orderNumber' | 'email';
type Errors = Partial<Record<FieldName, string>>;

export default function OrderTracking() {
  const search = useUrlSearch();
  const [values, setValues] = useState({ orderNumber: '', email: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [result, setResult] = useState<Order | null | undefined>(undefined);

  // Fill the number from ?order= once the URL is readable (after hydration).
  const fromUrl = new URLSearchParams(search).get('order') ?? '';
  const [filled, setFilled] = useState('');
  if (fromUrl && fromUrl !== filled) {
    setFilled(fromUrl);
    setValues((current) => ({ ...current, orderNumber: fromUrl }));
  }

  useEffect(() => {
    if (result !== undefined) document.getElementById('track-result')?.focus();
  }, [result]);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = trackOrderInputSchema.safeParse(values);
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) next[issue.path[0] as FieldName] ??= issue.message;
      setErrors(next);
      setResult(undefined);
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    setErrors({});
    setResult(await trackOrder(parsed.data));
  }

  const field = (name: FieldName) => ({
    id: `track-${name}`,
    name,
    value: values[name],
    'aria-invalid': errors[name] ? ('true' as const) : undefined,
    'aria-describedby': errors[name] ? `track-${name}-error` : undefined,
    onChange: (event: { target: { value: string } }) => {
      setValues((current) => ({ ...current, [name]: event.target.value }));
      setErrors((current) => ({ ...current, [name]: undefined }));
    },
  });
  const error = (name: FieldName) =>
    errors[name] && (
      <p id={`track-${name}-error`} className="field-error flex items-center gap-xs">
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
    <div className="flex flex-col gap-xl">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="grid gap-md sm:grid-cols-[1fr_1fr_auto] sm:items-start"
      >
        <div>
          <label htmlFor="track-orderNumber" className="field-label">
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
          <label htmlFor="track-email" className="field-label">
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
        <button type="submit" className="btn btn-primary min-h-[48px] sm:mt-[1.75rem]">
          Track order
        </button>
      </form>

      {result === null && (
        <div
          id="track-result"
          tabIndex={-1}
          role="alert"
          className="rounded-md border border-blush-mauve bg-ivory p-lg"
        >
          <h2 className="font-display text-h3-mobile text-burgundy sm:text-h3">
            We can’t find that order
          </h2>
          <p className="mt-sm font-body text-body text-charcoal-muted">
            Check the order number and the email you used. Orders can be tracked here only in the
            browser they were placed in; otherwise, use the link in your confirmation email or{' '}
            <a
              href="/contact/"
              className="underline decoration-champagne-gold underline-offset-4 hover:text-burgundy"
            >
              write to us
            </a>
            .
          </p>
        </div>
      )}

      {result && (
        <article
          id="track-result"
          tabIndex={-1}
          aria-labelledby="track-title"
          className="rounded-md border border-blush-mauve bg-ivory p-lg"
        >
          <h2 id="track-title" className="font-display text-h2-mobile text-burgundy sm:text-h2">
            Order {result.id}: {ORDER_STATUS_LABELS[result.status]}
          </h2>
          <p className="mt-xs font-body text-body text-charcoal-muted">
            Placed {formatDate(result.createdAt)} · Expected {result.etaLabel}
          </p>
          {result.tracking && (
            <p className="mt-xs font-body text-body text-charcoal-muted">
              {result.tracking.courier}, tracking number {result.tracking.awb}
            </p>
          )}
          <OrderTimeline steps={result.timeline} />
          <ul className="mt-lg divide-y divide-blush-mauve border-t border-blush-mauve">
            {result.items.map((item) => (
              <li key={item.key} className="flex items-center gap-md py-sm font-body text-body">
                <img
                  src={item.image}
                  alt=""
                  width="40"
                  height="50"
                  className="h-[50px] w-10 rounded-xs object-cover"
                />
                <span className="flex-1">{item.name}</span>
                <span className="text-charcoal-muted">Qty {item.qty}</span>
              </li>
            ))}
          </ul>
        </article>
      )}
    </div>
  );
}
