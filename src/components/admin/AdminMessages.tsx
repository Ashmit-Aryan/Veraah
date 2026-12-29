/** Admin messages: contact notes and reported problems, to answer by email and tick off. */
import { useState } from 'react';
import { getAdminMessages, patchMessage, type AdminMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { RETURN_REASON_LABELS } from '@/lib/account';
import { useLoad } from '../islands/useLoad';
import AdminGate from './AdminGate';
import { AdminSkeleton } from './AdminSkeleton';
import { card, link, Loaded } from './parts';
import { useSave } from './useSave';

export default function AdminMessages() {
  return (
    <AdminGate loading="list">
      <Messages />
    </AdminGate>
  );
}

const LABELS = { open: 'Open', done: 'Done' };

function Messages() {
  const loaded = useLoad('messages', getAdminMessages);
  const [status, setStatus] = useState<AdminMessage['status']>('open');
  return (
    <Loaded from={loaded} shapes={<AdminSkeleton kind="list" />}>
      {(messages) => {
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
        {isReturn ? `Problem ${m.id}: ${m.item}` : `Message from ${m.name}`}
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
          {(RETURN_REASON_LABELS as Record<string, string>)[m.reason] ?? m.reason}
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
