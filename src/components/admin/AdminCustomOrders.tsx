/**
 * Admin custom orders (PLAN C-46): requests with their status, and a panel with the measurements,
 * design notes and a quote form. "Send quote" sets the status to Quote sent.
 * shortcut: the shop's request form stores nothing, so only demo requests appear, and no email is
 * sent; both wait for a backend.
 */
import { useState, type SyntheticEvent } from 'react';
import { useStore } from '@nanostores/react';
import type { DemoCustomRequest } from '@/lib/api';
import { CUSTOM_STATUS_LABELS, quoteSchema, type CustomStatus } from '@/lib/admin';
import { formatDate, formatINR } from '@/lib/format';
import { adminStore, updateAdmin } from '@/stores/admin';
import { showToast } from '@/stores/ui';
import { ErrorText, firstIssues, focusFirstInvalid } from '../islands/formKit';
import { setQuery, useUrlSearch } from '../islands/useUrlQuery';
import AdminGate from './AdminGate';
import { card, cardTitle } from './parts';

const DAY = 24 * 60 * 60 * 1000;
const STATUS_TONE: Record<CustomStatus, string> = {
  new: 'badge-new',
  quoted: 'badge-soft',
  accepted: 'badge-success',
  declined: 'badge-error',
};

export default function AdminCustomOrders({ requests }: { requests: DemoCustomRequest[] }) {
  const state = useStore(adminStore);
  const selected = new URLSearchParams(useUrlSearch()).get('request');
  const [now] = useState(() => Date.now()); // only shown after the gate, so build-time value never renders
  const select = (id: string | null) => {
    setQuery(new URLSearchParams(id ? { request: id } : {}));
    if (id) requestAnimationFrame(() => document.getElementById('request-detail')?.focus());
  };

  return (
    <AdminGate>
      {() => {
        const status = (r: DemoCustomRequest) => state.customRequests[r.id]?.status ?? 'new';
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
                        {r.id} · received {formatDate(new Date(now - r.daysAgo * DAY))}
                      </span>
                    </span>
                    <span className={`badge ${STATUS_TONE[status(r)]}`}>
                      {CUSTOM_STATUS_LABELS[status(r)]}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {request ? (
              <Detail key={request.id} request={request} now={now} onClose={() => select(null)} />
            ) : (
              <p className={`${card} h-fit font-body text-body text-charcoal-muted`}>
                Choose a request to read it and send a quote.
              </p>
            )}
          </div>
        );
      }}
    </AdminGate>
  );
}

type Field = 'quote' | 'message';

function Detail({
  request: r,
  now,
  onClose,
}: {
  request: DemoCustomRequest;
  now: number;
  onClose: () => void;
}) {
  const saved = useStore(adminStore).customRequests[r.id];
  const status = saved?.status ?? 'new';
  const [form, setForm] = useState({
    quote: saved?.quote ? String(saved.quote) : '',
    message: saved?.message ?? '',
  });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});

  const setStatus = (next: CustomStatus) => {
    updateAdmin((s) => ({
      ...s,
      customRequests: { ...s.customRequests, [r.id]: { ...s.customRequests[r.id], status: next } },
    }));
    showToast(`${r.id}: ${CUSTOM_STATUS_LABELS[next]}`);
  };
  const send = (event: SyntheticEvent<HTMLFormElement>) => {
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
    updateAdmin((s) => ({
      ...s,
      customRequests: { ...s.customRequests, [r.id]: { status: 'quoted', ...parsed.data } },
    }));
    showToast(
      `Quote of ${formatINR(parsed.data.quote)} sent to ${r.name} (demo: no email)`,
      'success',
    );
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
        <dd>{r.eventInDays ? formatDate(new Date(now + r.eventInDays * DAY)) : 'No date given'}</dd>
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
          value={status}
          onChange={(event) => setStatus(event.target.value as CustomStatus)}
        >
          {Object.entries(CUSTOM_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <form noValidate onSubmit={send} className="flex flex-col gap-md">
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
        <button type="submit" className="btn btn-primary self-start">
          {status === 'quoted' ? 'Send again' : 'Send quote'}
        </button>
      </form>
    </section>
  );
}
