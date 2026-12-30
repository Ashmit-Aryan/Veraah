/**
 * Admin custom orders: the requests, and for each one the conversation with the customer and the form
 * that accepts it with a price or declines it. Once it is paid it is an order like any other.
 */
import { useState, type SyntheticEvent } from 'react';
import {
  decideCustomRequest,
  getAdminCustomPhoto,
  getAdminCustomRequest,
  getAdminCustomRequests,
  markCustomRequestRead,
  waitForCustomRequest,
  waitForCustomRequests,
  writeToCustomer,
} from '@/lib/api';
import { declineSchema, quoteSchema } from '@/lib/admin';
import { budgetLabel, customLabel } from '@/lib/custom-order';
import { formatDate, formatINR } from '@/lib/format';
import type { CustomOrder } from '@/lib/schemas';
import Conversation from '../islands/Conversation';
import { ErrorText, firstIssues, focusFirstInvalid } from '../islands/formKit';
import { Lines, Loading } from '../islands/Skeleton';
import { useLive } from '../islands/useLive';
import { useLoad } from '../islands/useLoad';
import { useMarkRead } from '../islands/useMarkRead';
import { setQuery, useUrlSearch } from '../islands/useUrlQuery';
import AdminGate from './AdminGate';
import { AdminSkeleton } from './AdminSkeleton';
import { card, cardTitle, Loaded } from './parts';
import { useSave } from './useSave';

const STATUS_TONE: Record<CustomOrder['status'], string> = {
  new: 'badge-new',
  quoted: 'badge-soft',
  accepted: 'badge-success',
  declined: 'badge-error',
};

export default function AdminCustomOrders() {
  return (
    <AdminGate loading="split">
      <Requests />
    </AdminGate>
  );
}

function Requests() {
  const loaded = useLoad('custom-requests', async () => ({
    requests: await getAdminCustomRequests(),
    version: '', // the first wait answers at once with the version
  }));
  // New requests and messages show up by themselves.
  const [list] = useLive(loaded.data, waitForCustomRequests);
  const selected = new URLSearchParams(useUrlSearch()).get('request');
  const select = (id: string | null) => {
    setQuery(new URLSearchParams(id ? { request: id } : {}));
    if (id) requestAnimationFrame(() => document.getElementById('request-detail')?.focus());
  };

  return (
    <Loaded from={{ ...loaded, data: list?.requests }} shapes={<AdminSkeleton kind="split" />}>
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
                      <span className="font-medium text-burgundy">{r.name}</span> ·{' '}
                      {budgetLabel(r.budget)}
                      <span className="block text-charcoal-muted">
                        {r.id} · received {formatDate(r.createdAt)}
                      </span>
                    </span>
                    <span className="flex flex-wrap gap-xs">
                      {r.unread && <span className="badge badge-new">New message</span>}
                      <span className={`badge ${STATUS_TONE[r.status]}`}>{customLabel(r)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {request ? (
              <Detail
                key={request.id}
                id={request.id}
                onClose={() => select(null)}
                onChanged={loaded.reload}
              />
            ) : (
              <p className={`${card} h-fit font-body text-body text-charcoal-muted`}>
                Choose a request to read it and answer.
              </p>
            )}
          </div>
        );
      }}
    </Loaded>
  );
}

function Detail({
  id,
  onClose,
  onChanged,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const loaded = useLoad(id, async () => {
    const request = await getAdminCustomRequest(id);
    onChanged(); // it is read now
    return request;
  });
  // The customer's messages arrive by themselves while it is open.
  const [request, show] = useLive(loaded.data, (seen, signal) =>
    waitForCustomRequest(id, seen, signal),
  );
  useMarkRead(request?.messages, 'team', (last) => markCustomRequestRead(id, last));
  return (
    <section
      id="request-detail"
      tabIndex={-1}
      aria-label={`Request ${id}`}
      className={`${card} flex h-fit flex-col gap-md focus:outline-none`}
    >
      <Loaded
        from={{ ...loaded, data: request }}
        shapes={
          <Loading>
            <Lines widths={['w-1/2', 'w-1/3', 'w-full', 'w-full', 'w-2/3', 'w-full', 'w-1/2']} />
          </Loading>
        }
      >
        {(r) => (
          <>
            <div className="flex items-start justify-between gap-sm">
              <div className="min-w-0">
                <h2 className={cardTitle}>{r.name}</h2>
                <p className="font-body text-small break-words text-charcoal-muted">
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
              <dd>{budgetLabel(r.budget)}</dd>
              <dt className="font-medium text-burgundy">Needed by</dt>
              <dd>{r.eventDate ? formatDate(r.eventDate) : 'No date given'}</dd>
              <dt className="font-medium text-burgundy">Measurements</dt>
              <dd className="break-words whitespace-pre-line">{r.measurements}</dd>
              {r.designNotes && (
                <>
                  <dt className="font-medium text-burgundy">Design</dt>
                  <dd className="break-words whitespace-pre-line">{r.designNotes}</dd>
                </>
              )}
            </dl>
            {r.order ? (
              <p className="font-body text-small">
                Order{' '}
                <a
                  className="text-burgundy underline underline-offset-4"
                  href={`/admin/orders/?order=${r.order.id}`}
                >
                  {r.order.id}
                </a>
                : {customLabel(r)}, {formatINR(r.order.total)}.{' '}
                {r.order.paymentStatus === 'pending'
                  ? 'Don’t start yet. Open the order to see whether the money arrived.'
                  : 'Its address, bill, status and tracking number are there.'}
              </p>
            ) : (
              <Decision request={r} onSaved={loaded.reload} />
            )}
            <h3 className="font-body text-small font-medium text-burgundy">Messages</h3>
            <Conversation
              messages={r.messages}
              me="team"
              other={r.name.split(' ')[0]!}
              loadPhoto={(message) => getAdminCustomPhoto(id, message)}
              onSend={async (message) => show(await writeToCustomer(id, message))}
            />
          </>
        )}
      </Loaded>
    </section>
  );
}

type Field = 'quote' | 'makingDays' | 'message';

function Decision({ request: r, onSaved }: { request: CustomOrder; onSaved: () => void }) {
  const { save, saving } = useSave();
  const [form, setForm] = useState({
    quote: r.quote ? String(r.quote) : '',
    makingDays: r.makingDays ? String(r.makingDays) : '',
    message: '',
  });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});

  const show = (problems: Partial<Record<Field, string>>) =>
    focusFirstInvalid(
      () => setErrors(problems),
      document.getElementById('request-decision') ?? undefined,
    );
  const send = async (body: Parameters<typeof decideCustomRequest>[1], done: string) => {
    const problems = await save(() => decideCustomRequest(r.id, body), done);
    if (problems) return show(problems);
    setErrors({});
    setForm((f) => ({ ...f, message: '' }));
    onSaved();
  };
  const accept = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const number = (text: string) => (text.trim() ? Number(text) : undefined);
    const parsed = quoteSchema.safeParse({
      quote: number(form.quote),
      makingDays: number(form.makingDays),
      message: form.message,
    });
    if (!parsed.success) return show(firstIssues<Field>(parsed.error.issues));
    void send(parsed.data, `Accepted for ${formatINR(parsed.data.quote)}. ${r.name} gets an email`);
  };
  const decline = () => {
    const parsed = declineSchema.safeParse({ message: form.message });
    if (!parsed.success) return show(firstIssues<Field>(parsed.error.issues));
    void send({ status: 'declined', ...parsed.data }, `Declined. ${r.name} gets an email`);
  };
  const field = (name: Field) => ({
    id: `quote-${name}`,
    name,
    className: 'field-input',
    value: form[name],
    onChange: (event: { target: { value: string } }) =>
      setForm((f) => ({ ...f, [name]: event.target.value })),
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `quote-${name}-error` : undefined,
  });

  return (
    <form
      id="request-decision"
      noValidate
      onSubmit={accept}
      className="flex flex-col gap-md rounded-md border border-blush-mauve p-md"
    >
      <h3 className="font-body text-small font-medium text-burgundy">
        {r.status === 'quoted'
          ? 'Accepted. You can still change it until it is paid'
          : 'Your answer'}
      </h3>
      <div className="grid gap-md sm:grid-cols-2">
        <div>
          <label htmlFor="quote-quote" className="field-label">
            Price (₹)
          </label>
          <input {...field('quote')} inputMode="numeric" />
          <ErrorText id="quote-quote-error" message={errors.quote} />
        </div>
        <div>
          <label htmlFor="quote-makingDays" className="field-label">
            Business days to make it
          </label>
          <input {...field('makingDays')} inputMode="numeric" />
          <ErrorText id="quote-makingDays-error" message={errors.makingDays} />
        </div>
      </div>
      <div>
        <label htmlFor="quote-message" className="field-label">
          Note for {r.name.split(' ')[0]}
        </label>
        <textarea {...field('message')} rows={3} maxLength={1000} />
        <ErrorText id="quote-message-error" message={errors.message} />
      </div>
      <p className="font-body text-small text-charcoal-muted">
        They pay on their private page. Start making it only when it says “Paid”.
      </p>
      <div className="flex flex-wrap gap-sm">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {r.status === 'quoted' ? 'Send the new price' : 'Accept with this price'}
        </button>
        <button type="button" className="btn btn-secondary" disabled={saving} onClick={decline}>
          Decline
        </button>
      </div>
    </form>
  );
}
