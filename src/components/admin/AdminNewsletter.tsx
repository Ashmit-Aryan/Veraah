/** Admin newsletter: write one, send it to everyone who signed up, see how far it got, and the list of people. */
import { useState, type SyntheticEvent } from 'react';
import {
  deleteLetter,
  getLetters,
  getSubscribers,
  removeSubscriber,
  saveLetter,
  sendLetter,
  stopLetter,
} from '@/lib/api';
import { formatDate, pluralize } from '@/lib/format';
import { Plus } from '@/lib/icons';
import type { AdminLetter } from '@/lib/schemas';
import { ErrorText, focusFirstInvalid } from '../islands/formKit';
import { useLoad } from '../islands/useLoad';
import AdminGate from './AdminGate';
import { AdminSkeleton } from './AdminSkeleton';
import DeleteButton from './DeleteButton';
import { card, cardTitle, Loaded } from './parts';
import { useSave, useWarnBeforeLeaving } from './useSave';

export default function AdminNewsletter() {
  return (
    <AdminGate loading="list">
      <Newsletter />
    </AdminGate>
  );
}

const people = (n: number) => pluralize(n, 'person', 'people');

function Newsletter() {
  const loaded = useLoad('letters', () => Promise.all([getLetters(), getSubscribers()]));
  const [editing, setEditing] = useState<AdminLetter | 'new' | null>(null);

  const edit = (letter: AdminLetter | 'new') => {
    setEditing(letter);
    requestAnimationFrame(() => document.getElementById('letter-editor')?.focus());
  };

  return (
    <Loaded from={loaded} shapes={<AdminSkeleton kind="list" />}>
      {([letters, subscribers]) =>
        editing ? (
          <LetterEditor
            letter={editing === 'new' ? null : editing}
            onSaved={loaded.reload}
            onClose={() => setEditing(null)}
          />
        ) : (
          <div className="flex flex-col gap-lg">
            <button
              type="button"
              className="btn btn-primary self-start"
              onClick={() => edit('new')}
            >
              <Plus size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
              New newsletter
            </button>
            {letters.length === 0 && (
              <p className="font-body text-body text-charcoal-muted">No newsletters yet.</p>
            )}
            <ul className="flex flex-col gap-md">
              {letters.map((letter) => (
                <li key={letter.id} className={`${card} flex flex-col gap-sm`}>
                  <h2 className={`${cardTitle} [overflow-wrap:anywhere]`}>{letter.subject}</h2>
                  <p className="font-body text-small text-charcoal-muted">{progress(letter)}</p>
                  <div className="flex flex-wrap items-center gap-sm">
                    {letter.startedAt ? (
                      <>
                        <details className="w-full font-body text-body">
                          <summary className="flex min-h-[44px] cursor-pointer items-center text-small font-medium text-burgundy">
                            Read it
                          </summary>
                          <p className="[overflow-wrap:anywhere] whitespace-pre-line">
                            {letter.text}
                          </p>
                        </details>
                        {letter.waiting > 0 && (
                          <DeleteButton
                            verb="Stop"
                            done="stopped"
                            name={letter.subject}
                            action={() => stopLetter(letter.id)}
                            onDeleted={loaded.reload}
                          >
                            {people(letter.waiting)} won’t get it.
                          </DeleteButton>
                        )}
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => edit(letter)}
                        >
                          Edit<span className="sr-only"> {letter.subject}</span>
                        </button>
                        <DeleteButton
                          verb="Send"
                          done="is on its way"
                          name={letter.subject}
                          action={() => sendLetter(letter.id)}
                          onDeleted={loaded.reload}
                        >
                          It goes to everyone who signed up: {people(subscribers.length)}.
                        </DeleteButton>
                        <DeleteButton
                          name={letter.subject}
                          action={() => deleteLetter(letter.id)}
                          onDeleted={loaded.reload}
                        >
                          Its text is gone for good.
                        </DeleteButton>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            <section className={card} aria-labelledby="subscribers-title">
              <h2 id="subscribers-title" className={cardTitle}>
                Who gets it ({subscribers.length})
              </h2>
              {subscribers.length === 0 ? (
                <p className="mt-sm font-body text-body text-charcoal-muted">Nobody yet.</p>
              ) : (
                <ul className="mt-sm divide-y divide-blush-mauve/60">
                  {subscribers.map((s) => (
                    <li
                      key={s.email}
                      className="flex flex-wrap items-center justify-between gap-x-sm font-body text-small"
                    >
                      <span className="min-w-0 break-all">{s.email}</span>
                      <span className="flex items-center gap-sm text-charcoal-muted">
                        {formatDate(s.createdAt)}
                        <DeleteButton
                          name={s.email}
                          action={() => removeSubscriber(s.email)}
                          onDeleted={loaded.reload}
                        >
                          They get no more newsletters, unless they sign up again.
                        </DeleteButton>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )
      }
    </Loaded>
  );
}

function progress({ startedAt, sent, waiting, failed }: AdminLetter) {
  if (!startedAt) return 'Draft, not sent';
  return [
    `Sent to ${people(sent)}`,
    waiting > 0 && `${waiting} waiting`,
    failed > 0 && `${failed} could not be sent`,
    formatDate(startedAt),
  ]
    .filter(Boolean)
    .join(' · ');
}

function LetterEditor({
  letter,
  onSaved,
  onClose,
}: {
  letter: AdminLetter | null;
  onSaved: () => void;
  onClose: () => void;
}) {
  const { save: send, saving } = useSave();
  const [form, setForm] = useState({ subject: letter?.subject ?? '', text: letter?.text ?? '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const unsaved = form.subject !== (letter?.subject ?? '') || form.text !== (letter?.text ?? '');
  useWarnBeforeLeaving(unsaved);

  const save = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problems = await send(() => saveLetter(letter?.id ?? null, form), 'Draft saved');
    if (problems) focusFirstInvalid(() => setErrors(problems));
    else {
      onSaved();
      onClose();
    }
  };

  return (
    <form
      id="letter-editor"
      tabIndex={-1}
      noValidate
      aria-labelledby="letter-editor-title"
      className={`${card} flex min-w-0 flex-col gap-md focus:outline-none`}
      onSubmit={(event) => void save(event)}
    >
      <h2 id="letter-editor-title" className={cardTitle}>
        {letter ? 'Edit newsletter' : 'New newsletter'}
      </h2>
      <div>
        <label htmlFor="letter-subject" className="field-label">
          Subject
        </label>
        <input
          id="letter-subject"
          className="field-input"
          value={form.subject}
          onChange={(event) => setForm({ ...form, subject: event.target.value })}
          aria-invalid={errors.subject ? true : undefined}
          aria-describedby={errors.subject ? 'letter-subject-error' : undefined}
        />
        <ErrorText id="letter-subject-error" message={errors.subject} />
      </div>
      <div>
        <label htmlFor="letter-text" className="field-label">
          Text
        </label>
        <textarea
          id="letter-text"
          rows={16}
          className="field-input"
          value={form.text}
          onChange={(event) => setForm({ ...form, text: event.target.value })}
          aria-invalid={errors.text ? true : undefined}
          aria-describedby={errors.text ? 'letter-text-error' : 'letter-text-hint'}
        />
        <ErrorText id="letter-text-error" message={errors.text} />
        <p id="letter-text-hint" className="field-hint">
          Plain text only, no photos. Paste links in full, starting with https://. “Veraah” and a
          link to stop the newsletter are added at the end.
        </p>
      </div>
      <div className="flex flex-wrap gap-sm">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          Save draft
        </button>
        <button type="button" className="btn btn-text" onClick={onClose}>
          {unsaved ? 'Close without saving' : 'Back to all newsletters'}
        </button>
      </div>
    </form>
  );
}
