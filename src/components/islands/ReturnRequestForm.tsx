/**
 * ReturnRequestForm — cancel an order or report a problem with it. `?order=` fills the order number
 * (the account and tracking pages link here and hand over the email). Once the number and email
 * belong together, the item is chosen from that order.
 */
import { useEffect, useState, type SyntheticEvent } from 'react';
import { RETURN_REASON_LABELS } from '@/lib/account';
import { messageOf, submitReturnRequest, trackOrder } from '@/lib/api';
import { forgetOrder, handedEmail } from '@/lib/order-handoff';
import { returnRequestInputSchema, trackOrderInputSchema, type TrackedOrder } from '@/lib/schemas';
import { filled as withKnown, usePrefill } from './usePrefill';
import { useUrlSearch } from './useUrlQuery';
import { ErrorText, firstIssues, focusFirstInvalid, SentCard } from './formKit';

type FieldName = 'orderNumber' | 'email' | 'item' | 'reason' | 'notes';
type Errors = Partial<Record<FieldName, string>>;

const empty: Record<FieldName, string> = {
  orderNumber: '',
  email: '',
  item: '',
  reason: '',
  notes: '',
};

const WHOLE_ORDER = 'The whole order';
/** As long as the backend takes. */
const labelOf = ({ name, optionsLabel }: TrackedOrder['items'][number]) =>
  [name, optionsLabel].filter(Boolean).join(' · ').slice(0, 120);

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
    const email = handedEmail(fromUrl);
    setValues((current) => ({ ...current, orderNumber: fromUrl, email: email || current.email }));
  }

  // Only after it was read: at first the address isn't readable yet.
  useEffect(() => {
    if (filled) forgetOrder();
  }, [filled]);
  usePrefill(({ email }) => setValues((current) => withKnown(current, { email })));

  // The items of the order that was typed in. Until it is found, the item is typed in too.
  const { orderNumber, email } = values;
  const typed = `${orderNumber.trim()} ${email.trim()}`;
  const [found, setFound] = useState<{ typed: string; items: TrackedOrder['items'] } | null>(null);
  const items = found?.typed === typed ? found.items : null;
  useEffect(() => {
    const parsed = trackOrderInputSchema.safeParse({ orderNumber, email: email.trim() });
    if (!parsed.success) return;
    let gone = false;
    const timer = setTimeout(() => {
      void trackOrder(parsed.data)
        .catch(() => null) // sending the form says what is wrong
        .then((order) => {
          if (gone || !order) return;
          setFound({ typed, items: order.items });
          const only = order.items.length === 1 ? labelOf(order.items[0]!) : '';
          setValues((current) => ({ ...current, item: only }));
        });
    }, 400); // not for every letter
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [typed, orderNumber, email]);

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
      setErrors(firstIssues<FieldName>(parsed.error.issues));
      setFailure('');
      focusFirstInvalid();
      return;
    }
    setErrors({});
    setFailure('');
    setSending(true);
    try {
      setSent(await submitReturnRequest(parsed.data));
      setValues(empty);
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
      </SentCard>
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
  const error = (name: FieldName) => (
    <ErrorText id={`return-${name}-error`} message={errors[name]} />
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
            placeholder="Like VRH-1001"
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
            Which item?
          </label>
          {items ? (
            <select {...field('item')} className="field-input">
              <option value="">Choose one</option>
              {items.map((item) => (
                <option key={item.key} value={labelOf(item)}>
                  {labelOf(item)}
                </option>
              ))}
              <option value={WHOLE_ORDER}>{WHOLE_ORDER}</option>
            </select>
          ) : (
            <input
              {...field('item')}
              type="text"
              placeholder="Like Velvet Oxblood, Almond · Medium · M"
              className="field-input"
            />
          )}
          {error('item')}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="return-reason" className="field-label">
            What happened?
          </label>
          <select {...field('reason')} className="field-input">
            <option value="">Choose one</option>
            {Object.entries(RETURN_REASON_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {error('reason')}
          {(values.reason === 'damaged' || values.reason === 'wrong-item') && (
            <p className="field-hint">
              We need your opening video and photos. After you send this form, we show you where to
              email them.
            </p>
          )}
        </div>
      </div>
      <div>
        <label htmlFor="return-notes" className="field-label">
          Anything else? <span className="text-charcoal-muted">(optional)</span>
        </label>
        <textarea {...field('notes')} rows={4} className="field-input" />
        {error('notes')}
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
