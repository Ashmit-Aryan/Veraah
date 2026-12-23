/** The colours and finishes products can have: add one, or delete one that no product uses. */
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
        Colours and finishes
      </button>
      {open && (
        <div className={`${card} flex flex-col gap-lg`}>
          <OptionList
            kind="colour"
            title="Colours"
            names={options.colour}
            used={products.map((p) => p.colorFamily)}
            onSaved={onSaved}
          />
          <OptionList
            kind="finish"
            title="Finishes"
            names={options.finish}
            used={products.map((p) => p.finish)}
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
  used,
  onSaved,
}: {
  kind: keyof ProductOptions;
  title: string;
  names: string[];
  /** One entry for each product. */
  used: string[];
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
          const count = used.filter((value) => value === option).length;
          return (
            <li key={option} className="flex items-center justify-between gap-sm">
              <span className="font-body text-small">{titleCase(option)}</span>
              {count > 0 || names.length === 1 ? (
                <span className="inline-flex min-h-[44px] items-center font-body text-small text-charcoal-muted">
                  {count > 0 ? `Used by ${count}` : 'Keep at least one'}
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
