/**
 * Admin custom orders (PLAN C-46): requests with their status, and a panel with the measurements,
 * design notes and a quote form. "Send quote" emails the customer the price and the note.
 */
import { useState, type SyntheticEvent } from 'react';
import { getAdminCustomRequests, patchCustomRequest, type AdminCustomRequest } from '@/lib/api';
import { CUSTOM_STATUS_LABELS, quoteSchema, type CustomStatus } from '@/lib/admin';
import { formatDate, formatINR } from '@/lib/format';
import { ErrorText, firstIssues, focusFirstInvalid } from '../islands/formKit';
import { useLoad } from '../islands/useLoad';
import { setQuery, useUrlSearch } from '../islands/useUrlQuery';
import AdminGate from './AdminGate';
import { card, cardTitle, Loaded } from './parts';
import { useSave } from './useSave';

const STATUS_TONE: Record<CustomStatus, string> = {
  new: 'badge-new',
  quoted: 'badge-soft',
  accepted: 'badge-success',
  declined: 'badge-error',
};

export default function AdminCustomOrders() {
  return (
    <AdminGate>
      <Requests />
    </AdminGate>
  );
}

function Requests() {
  const loaded = useLoad('custom-requests', getAdminCustomRequests);
  const selected = new URLSearchParams(useUrlSearch()).get('request');
  const select = (id: string | null) => {
    setQuery(new URLSearchParams(id ? { request: id } : {}));
    if (id) requestAnimationFrame(() => document.getElementById('request-detail')?.focus());
  };

  return (
    <Loaded from={loaded}>
      {(requests) => {
        if (requests.length === 0) {
          return <p className="font-body text-body text-charcoal-muted">No requests yet.</p>;
        }
        const request = requests.find((r) => r.id === selected);
        return (
          <div className="grid gap-lg lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
            <ul className="flex min-w-0 flex-col gap-sm">
              {requests.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => select(r.id)}
                    aria-current={r.id === selected ? 'true' : undefined}
                    className="flex w-full flex-wrap items-center justify-between gap-sm rounded-md border border-blush-mauve bg-ivory p-base text-left hover:border-burgundy aria-[current=true]:border-burgundy"
                  >
                    <span className="font-body text-small">
                      <span className="font-medium text-burgundy">{r.name}</span> · {r.budget}
                      <span className="block text-charcoal-muted">
                        {r.id} · received {formatDate(r.createdAt)}
                      </span>
                    </span>
                    <span className={`badge ${STATUS_TONE[r.status]}`}>
                      {CUSTOM_STATUS_LABELS[r.status]}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {request ? (
              <Detail
                key={request.id}
                request={request}
                onClose={() => select(null)}
                onSaved={loaded.reload}
              />
            ) : (
              <p className={`${card} h-fit font-body text-body text-charcoal-muted`}>
                Choose a request to read it and send a quote.
              </p>
            )}
          </div>
        );
      }}
    </Loaded>
  );
}

type Field = 'quote' | 'message';

function Detail({
  request: r,
  onClose,
  onSaved,
}: {
  request: AdminCustomRequest;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { save, saving } = useSave();
  const [form, setForm] = useState({
    quote: r.quote ? String(r.quote) : '',
    message: r.message,
  });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});

  const setStatus = async (next: CustomStatus) => {
    const done = `${r.id}: ${CUSTOM_STATUS_LABELS[next]}`;
    if (!(await save(() => patchCustomRequest(r.id, { status: next }), done))) onSaved();
  };
  const send = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = quoteSchema.safeParse({
      quote: form.quote.trim() ? Number(form.quote) : undefined,
      message: form.message,
    });
    if (!parsed.success) {
      setErrors(firstIssues<Field>(parsed.error.issues));
      focusFirstInvalid();
      return;
    }
    setErrors({});
    const done = `Quote of ${formatINR(parsed.data.quote)} sent to ${r.name}`;
    const problems = await save(() => patchCustomRequest(r.id, parsed.data), done);
    if (problems) focusFirstInvalid(() => setErrors(problems));
    else onSaved();
  };
  const field = (name: Field) => ({
    id: `quote-${name}`,
    name,
    value: form[name],
    onChange: (event: { target: { value: string } }) =>
      setForm((f) => ({ ...f, [name]: event.target.value })),
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `quote-${name}-error` : undefined,
  });

  return (
    <section
      id="request-detail"
      tabIndex={-1}
      aria-labelledby="request-title"
      className={`${card} flex h-fit flex-col gap-md focus:outline-none`}
    >
      <div className="flex items-start justify-between gap-sm">
        <div>
          <h2 id="request-title" className={cardTitle}>
            {r.name}
          </h2>
          <p className="font-body text-small text-charcoal-muted">
            {r.id} · {r.email}
            {r.whatsapp && ` · WhatsApp ${r.whatsapp}`}
          </p>
        </div>
        <button type="button" className="btn btn-text" onClick={onClose}>
          Close
        </button>
      </div>
      <dl className="grid gap-sm font-body text-small sm:grid-cols-[auto_1fr]">
        <dt className="font-medium text-burgundy">Budget</dt>
        <dd>{r.budget}</dd>
        <dt className="font-medium text-burgundy">Needed by</dt>
        <dd>{r.eventDate ? formatDate(r.eventDate) : 'No date given'}</dd>
        <dt className="font-medium text-burgundy">Measurements</dt>
        <dd>{r.measurements}</dd>
        <dt className="font-medium text-burgundy">Design</dt>
        <dd>{r.designNotes}</dd>
      </dl>
      <p className="font-body text-small text-charcoal-muted">
        Photos arrive by email reply, so they are not shown here.
      </p>
      <div>
        <label htmlFor="request-status" className="field-label">
          Status
        </label>
        <select
          id="request-status"
          className="field-input"
          value={r.status}
          disabled={saving}
          onChange={(event) => void setStatus(event.target.value as CustomStatus)}
        >
          {Object.entries(CUSTOM_STATUS_LABELS).map(([value, label]) => (
            // Only sending a quote makes it "Quote sent".
            <option key={value} value={value} disabled={value === 'quoted'}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <form noValidate onSubmit={(event) => void send(event)} className="flex flex-col gap-md">
        <h3 className="font-body text-small font-medium text-burgundy">Quote</h3>
        <div>
          <label htmlFor="quote-quote" className="field-label">
            Price (₹)
          </label>
          <input {...field('quote')} inputMode="numeric" className="field-input" />
          <ErrorText id="quote-quote-error" message={errors.quote} />
        </div>
        <div>
          <label htmlFor="quote-message" className="field-label">
            Note for {r.name.split(' ')[0]}
          </label>
          <textarea {...field('message')} rows={3} maxLength={1000} className="field-input" />
          <ErrorText id="quote-message-error" message={errors.message} />
        </div>
        <button type="submit" className="btn btn-primary self-start" disabled={saving}>
          {r.status === 'quoted' ? 'Send again' : 'Send quote'}
        </button>
      </form>
    </section>
  );
}
