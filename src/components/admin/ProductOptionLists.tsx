/** The colours, finishes and shapes products can have: add one, or delete one that no product uses. */
import { useState, type SyntheticEvent } from 'react';
import {
  addProductOption,
  deleteProductOption,
  type AdminProduct,
  type ProductOptions,
} from '@/lib/api';
import { titleCase } from '@/lib/product-card';
import { ErrorText, focusFirstInvalid } from '../islands/formKit';
import { card } from './parts';
import { useSave } from './useSave';

interface Props {
  options: ProductOptions;
  products: AdminProduct[];
  onSaved: () => void;
}

export default function ProductOptionLists({ options, products, onSaved }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn btn-secondary self-start"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Colours, finishes and shapes
      </button>
      {open && (
        <div className={`${card} flex flex-col gap-lg`}>
          <OptionList
            kind="colour"
            title="Colours"
            names={options.colour}
            usedBy={(colour) => products.filter((p) => p.colorFamily === colour)}
            onSaved={onSaved}
          />
          <OptionList
            kind="finish"
            title="Finishes"
            names={options.finish}
            usedBy={(finish) => products.filter((p) => p.finish === finish)}
            onSaved={onSaved}
          />
          <OptionList
            kind="shape"
            title="Shapes"
            names={options.shape}
            usedBy={(shape) =>
              products.filter(
                (p) => p.shapes.includes(shape) || p.variants.some((v) => v.shape === shape),
              )
            }
            onSaved={onSaved}
          />
        </div>
      )}
    </>
  );
}

function OptionList({
  kind,
  title,
  names,
  usedBy,
  onSaved,
}: {
  kind: keyof ProductOptions;
  title: string;
  names: string[];
  usedBy: (name: string) => AdminProduct[];
  onSaved: () => void;
}) {
  const { save, saving } = useSave();
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const add = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const problems = await save(() => addProductOption(kind, name), `${name.trim()} added`);
    if (problems) {
      focusFirstInvalid(() => setError(problems.name ?? ''), form);
      return;
    }
    setError('');
    setName('');
    onSaved();
  };
  // Nothing is lost with an unused name, and it is typed again in a second: no question first.
  const remove = async (option: string) => {
    if (!(await save(() => deleteProductOption(kind, option), `${titleCase(option)} deleted`))) {
      onSaved();
    }
  };

  return (
    <section aria-labelledby={`${kind}-list-title`}>
      <h2 id={`${kind}-list-title`} className="font-body text-small font-medium text-burgundy">
        {title}
      </h2>
      <ul className="mt-xs divide-y divide-blush-mauve/60">
        {names.map((option) => {
          const users = usedBy(option).map((p) => p.name);
          const others = users.length - 2;
          return (
            <li key={option} className="flex items-center justify-between gap-sm">
              <span className="font-body text-small">{titleCase(option)}</span>
              {users.length > 0 || names.length === 1 ? (
                <span className="flex min-h-[44px] items-center text-right font-body text-small text-charcoal-muted">
                  {users.length > 0
                    ? `Used by ${users.slice(0, 2).join(', ')}${others > 0 ? ` and ${others} more` : ''}`
                    : 'Keep at least one'}
                </span>
              ) : (
                <button
                  type="button"
                  className="btn btn-text"
                  aria-label={`Delete ${titleCase(option)}`}
                  disabled={saving}
                  onClick={() => void remove(option)}
                >
                  Delete
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <form noValidate className="mt-sm" onSubmit={(event) => void add(event)}>
        <label htmlFor={`new-${kind}`} className="field-label">
          New {kind}
        </label>
        <div className="flex gap-sm">
          <input
            id={`new-${kind}`}
            className="field-input min-w-0 flex-1"
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `new-${kind}-error` : undefined}
          />
          <button type="submit" className="btn btn-secondary" disabled={saving}>
            Add<span className="sr-only"> {kind}</span>
          </button>
        </div>
        <ErrorText id={`new-${kind}-error`} message={error} />
      </form>
    </section>
  );
}
