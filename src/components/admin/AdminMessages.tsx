/** Admin messages: contact notes and return requests, to answer by email and tick off, and the newsletter list. */
import { useState } from 'react';
import { getAdminMessages, getSubscribers, patchMessage, type AdminMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { RETURN_REASON_LABELS, RETURN_RESOLUTION_LABELS } from '@/lib/account';
import { useLoad } from '../islands/useLoad';
import AdminGate from './AdminGate';
import { card, cardTitle, link, Loaded } from './parts';
import { useSave } from './useSave';

export default function AdminMessages() {
  return (
    <AdminGate>
      <Messages />
    </AdminGate>
  );
}

const LABELS = { open: 'Open', done: 'Done' };

function Messages() {
  const loaded = useLoad('messages', () => Promise.all([getAdminMessages(), getSubscribers()]));
  const [status, setStatus] = useState<AdminMessage['status']>('open');
  return (
    <Loaded from={loaded}>
      {([messages, subscribers]) => {
        const shown = messages.filter((m) => m.status === status);
        return (
          <div className="flex flex-col gap-lg">
            <div className="flex flex-wrap gap-xs" role="group" aria-label="Message status">
              {(['open', 'done'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  className="chip"
                  aria-pressed={status === value}
                  onClick={() => setStatus(value)}
                >
                  {LABELS[value]} ({messages.filter((m) => m.status === value).length})
                </button>
              ))}
            </div>
            {shown.length === 0 ? (
              <p className="font-body text-body text-charcoal-muted">No messages here.</p>
            ) : (
              <ul className="grid gap-md lg:grid-cols-2">
                {shown.map((message) => (
                  <li key={message.id}>
                    <MessageCard message={message} onSaved={loaded.reload} />
                  </li>
                ))}
              </ul>
            )}

            <section className={card} aria-labelledby="newsletter-title">
              <h2 id="newsletter-title" className={cardTitle}>
                Newsletter ({subscribers.length})
              </h2>
              {subscribers.length === 0 ? (
                <p className="mt-sm font-body text-body text-charcoal-muted">Nobody yet.</p>
              ) : (
                <ul className="mt-sm max-h-80 divide-y divide-blush-mauve/60 overflow-y-auto">
                  {subscribers.map((s) => (
                    <li
                      key={s.email}
                      className="flex flex-wrap justify-between gap-sm py-sm font-body text-small"
                    >
                      <span className="break-all">{s.email}</span>
                      <span className="text-charcoal-muted">{formatDate(s.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        );
      }}
    </Loaded>
  );
}

function MessageCard({ message: m, onSaved }: { message: AdminMessage; onSaved: () => void }) {
  const { save, saving } = useSave();
  const next = m.status === 'open' ? 'done' : 'open';
  const move = async () => {
    const done = next === 'done' ? 'Marked as done' : 'Opened again';
    if (!(await save(() => patchMessage(m.id, next), done))) onSaved();
  };
  const isReturn = m.kind === 'return';
  return (
    <article
      className={`${card} flex h-full flex-col gap-sm`}
      aria-labelledby={`message-${m.id}-title`}
    >
      <h2
        id={`message-${m.id}-title`}
        className="font-body text-body font-medium break-words text-burgundy"
      >
        {isReturn ? `Return ${m.id}: ${m.item}` : `Message from ${m.name}`}
      </h2>
      <p className="font-body text-small text-charcoal-muted">
        {formatDate(m.createdAt)}
        {m.orderNumber && (
          <>
            {' '}
            · Order{' '}
            <a
              className="text-burgundy underline"
              href={`/admin/orders/?order=${encodeURIComponent(m.orderNumber.replace('#', ''))}`}
            >
              {m.orderNumber}
            </a>
          </>
        )}
      </p>
      {isReturn && (
        <p className="font-body text-body">
          {RETURN_REASON_LABELS[m.reason]}. Wants: {RETURN_RESOLUTION_LABELS[m.resolution]}.
        </p>
      )}
      <p className="font-body text-body break-words whitespace-pre-line">
        {isReturn ? m.notes : m.message}
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-md">
        <a className={`${link} break-all`} href={`mailto:${m.email}`}>
          {m.email}
        </a>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={saving}
          onClick={() => void move()}
        >
          {next === 'done' ? 'Mark as done' : 'Open again'}
        </button>
      </div>
    </article>
  );
}
