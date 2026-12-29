/** The announcements of the bar in Settings: add, change, move, hide and delete. Saved with the form. */
import { useId } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from '@/lib/icons';
import { MAX_ANNOUNCEMENTS, type Announcement } from '@/lib/schemas';
import { ErrorText } from '../islands/formKit';

/** Each with a key of its own, so a field keeps its focus when the list moves. */
export interface Row extends Announcement {
  key: string;
}

let made = 0;
export const rowsOf = (announcements: Announcement[]): Row[] =>
  announcements.map((announcement) => ({ ...announcement, key: `a${(made += 1)}` }));

interface Props {
  rows: Row[];
  onChange: (rows: Row[]) => void;
  /** By field name, e.g. "announcement.messages.0.text". */
  errors: Record<string, string>;
}

export default function AnnouncementsEditor({ rows, onChange, errors }: Props) {
  const id = useId();
  const change = (index: number, patch: Partial<Announcement>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...rows];
    [next[index], next[index + by]] = [next[index + by]!, next[index]!];
    onChange(next);
    // The button may be gone at the end of the list: keep the focus on the moved one.
    requestAnimationFrame(() => document.getElementById(`${id}-${next[index + by]!.key}`)?.focus());
  };
  const add = () => {
    const [row] = rowsOf([{ text: '', hidden: false }]);
    onChange([...rows, row!]);
    requestAnimationFrame(() => document.getElementById(`${id}-${row!.key}`)?.focus());
  };

  return (
    <div className="flex flex-col gap-md sm:col-span-2">
      <p className="font-body text-small text-charcoal-muted">
        The bar shows them one after another. Without any it shows the free shipping message.
      </p>
      {rows.length > 0 && (
        <ol className="flex flex-col gap-md">
          {rows.map((row, index) => {
            const name = `announcement.messages.${index}.text`;
            const field = `${id}-${row.key}`;
            return (
              <li key={row.key} className="flex flex-col gap-xs border-t border-blush-mauve pt-md">
                <label htmlFor={field} className="field-label">
                  Announcement {index + 1}
                </label>
                <input
                  id={field}
                  name={name}
                  className="field-input"
                  maxLength={120}
                  value={row.text}
                  onChange={(event) => change(index, { text: event.target.value })}
                  aria-invalid={errors[name] ? true : undefined}
                  aria-describedby={errors[name] ? `${field}-error` : undefined}
                />
                <ErrorText id={`${field}-error`} message={errors[name]} />
                <div className="flex flex-wrap items-center gap-x-md">
                  <label className="flex min-h-[44px] items-center gap-sm font-body text-small">
                    <input
                      type="checkbox"
                      checked={row.hidden}
                      onChange={(event) => change(index, { hidden: event.target.checked })}
                      className="h-5 w-5 shrink-0 accent-burgundy"
                    />
                    Hide it for now
                  </label>
                  <span className="flex flex-wrap">
                    <button
                      type="button"
                      className="btn btn-text"
                      disabled={index === 0}
                      aria-label={`Move up announcement ${index + 1}`}
                      onClick={() => move(index, -1)}
                    >
                      <ChevronUp size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
                      Move up
                    </button>
                    <button
                      type="button"
                      className="btn btn-text"
                      disabled={index === rows.length - 1}
                      aria-label={`Move down announcement ${index + 1}`}
                      onClick={() => move(index, 1)}
                    >
                      <ChevronDown
                        size={16}
                        strokeWidth={1.5}
                        aria-hidden="true"
                        focusable="false"
                      />
                      Move down
                    </button>
                    <button
                      type="button"
                      className="btn btn-text"
                      aria-label={`Delete announcement ${index + 1}`}
                      onClick={() => onChange(rows.filter((_, i) => i !== index))}
                    >
                      <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
                      Delete
                    </button>
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {rows.length < MAX_ANNOUNCEMENTS && (
        <button type="button" className="btn btn-secondary self-start" onClick={add}>
          <Plus size={16} strokeWidth={1.5} aria-hidden="true" focusable="false" />
          Add an announcement
        </button>
      )}
      <ErrorText message={errors['announcement.messages']} />
    </div>
  );
}
