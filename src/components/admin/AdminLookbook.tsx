/** Admin lookbook: the photos of the Lookbook page, and the Instagram tiles on Home. */
import { useState, type ReactNode, type SyntheticEvent } from 'react';
import {
  getAdminLooks,
  getAdminProducts,
  getInstagramTiles,
  saveInstagramTiles,
  saveLooks,
} from '@/lib/api';
import { photoAddress } from '@/lib/drive-photo';
import { ChevronDown, ChevronUp, Plus } from '@/lib/icons';
import { findProduct } from '@/lib/product-options';
import { ErrorText, focusFirstInvalid } from '../islands/formKit';
import { useLoad } from '../islands/useLoad';
import AdminGate from './AdminGate';
import AdminInstagram from './AdminInstagram';
import { AdminSkeleton } from './AdminSkeleton';
import { card, cardTitle, Loaded } from './parts';
import PhotoField from './PhotoField';
import { useSave } from './useSave';

export default function AdminLookbook() {
  return (
    <AdminGate loading="form">
      <Lists />
    </AdminGate>
  );
}

function Lists() {
  const loaded = useLoad('lookbook', () =>
    Promise.all([getAdminLooks(), getInstagramTiles(), getAdminProducts()]),
  );
  return (
    <Loaded from={loaded} shapes={<AdminSkeleton kind="form" />}>
      {([looks, tiles, products]) => {
        const sets = products.filter((product) => product.category === 'sets');
        return (
          <div className="flex flex-col gap-lg">
            <PhotoList
              id="lookbook"
              title="Lookbook"
              max={60}
              // A set's address may have changed since.
              saved={looks.map((look) => ({
                ...look,
                productSlug: findProduct(sets, look.productSlug)?.slug ?? '',
              }))}
              empty={{ photo: '', title: '', productSlug: '' }}
              onSave={saveLooks}
              fields={[
                { name: 'title', label: 'Title, like “Sangeet night”' },
                {
                  name: 'productSlug',
                  label: 'The set in the photo',
                  options: sets.map(({ slug, name, status }) => [
                    slug,
                    status === 'draft' ? `${name} (draft: hidden until it is published)` : name,
                  ]),
                },
              ]}
            >
              The Lookbook page shows once it has a photo of a set that is on sale.
            </PhotoList>
            <PhotoList
              id="instagram"
              title="Instagram on Home"
              max={6}
              saved={tiles}
              empty={{ photo: '', alt: '', url: '' }}
              onSave={saveInstagramTiles}
              fields={[
                { name: 'url', label: 'Link of the Instagram post' },
                { name: 'alt', label: 'What the photo shows (left empty, the shop writes it)' },
              ]}
            >
              Up to 6 photos. Home shows this part once there is one. With your Instagram account
              connected, paste a post’s link and save: the shop fills in its first photo.
            </PhotoList>
            <AdminInstagram />
          </div>
        );
      }}
    </Loaded>
  );
}

interface Field<T> {
  name: keyof T & string;
  label: string;
  /** For a list to choose from: each value and its name. */
  options?: [string, string][];
}

/** Photos in order, each with a few fields. One button saves the whole list. */
function PhotoList<T extends Record<keyof T, string> & { photo: string }>({
  id,
  title,
  children,
  max,
  saved,
  empty,
  fields,
  onSave,
}: {
  id: string;
  title: string;
  children: ReactNode;
  max: number;
  saved: T[];
  empty: T;
  fields: Field<T>[];
  onSave: (rows: T[]) => Promise<unknown>;
}) {
  const { save: send, saving } = useSave();
  // The key stays with a row when it moves or another one goes.
  const [rows, setRows] = useState(() => saved.map((row, key) => ({ key, row })));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const change = (next: typeof rows) => {
    setErrors({}); // they are numbered by place
    setRows(next);
  };
  const edit = (key: number, name: string, value: string) =>
    setRows((all) =>
      all.map((r) => (r.key === key ? { key, row: { ...r.row, [name]: value } } : r)),
    );
  const swap = (i: number, j: number) =>
    change(rows.map((r, n) => (n === i ? rows[j]! : n === j ? rows[i]! : r)));

  const save = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const list = rows.map(({ row }) => ({ ...row, photo: photoAddress(row.photo) }));
    const problems = await send(async () => {
      // What the server kept, e.g. a photo it fetched. A row changed meanwhile stays as typed.
      const kept = await onSave(list);
      if (!Array.isArray(kept)) return;
      setRows((all) =>
        all.map((r) => {
          const i = rows.findIndex((sent) => sent.row === r.row);
          return i < 0 ? r : { key: r.key, row: kept[i] as T };
        }),
      );
    }, `Saved ${title}`);
    if (problems) focusFirstInvalid(() => setErrors(problems), form);
    else setErrors({});
  };

  return (
    <form
      noValidate
      aria-labelledby={`${id}-title`}
      className={`${card} flex min-w-0 flex-col gap-md`}
      onSubmit={(event) => void save(event)}
    >
      <h2 id={`${id}-title`} className={cardTitle}>
        {title}
      </h2>
      <p className="font-body text-small text-charcoal-muted">{children}</p>
      {rows.map(({ key, row }, i) => (
        <fieldset key={key} className="rounded-xs border border-blush-mauve p-md">
          <legend className="field-label px-xs">Photo {i + 1}</legend>
          <div className="grid gap-md sm:grid-cols-2">
            <div>
              <PhotoField
                id={`${id}-${key}-photo`}
                value={row.photo}
                error={errors[`${i}.photo`]}
                onChange={(photo) => edit(key, 'photo', photo)}
              />
            </div>
            <div className="flex flex-col gap-md">
              {fields.map(({ name, label, options }) => {
                const error = errors[`${i}.${name}`];
                const field = {
                  id: `${id}-${key}-${name}`,
                  className: 'field-input',
                  value: row[name] as string,
                  onChange: (event: { target: { value: string } }) =>
                    edit(key, name, event.target.value),
                  'aria-invalid': error ? true : undefined,
                  'aria-describedby': error ? `${id}-${key}-${name}-error` : undefined,
                };
                return (
                  <div key={name}>
                    <label htmlFor={field.id} className="field-label">
                      {label}
                    </label>
                    {options ? (
                      <select {...field}>
                        <option value="">Choose</option>
                        {options.map(([value, text]) => (
                          <option key={value} value={value}>
                            {text}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input {...field} />
                    )}
                    <ErrorText id={`${field.id}-error`} message={error} />
                  </div>
                );
              })}
              <div className="mt-auto flex flex-wrap gap-xs">
                <button
                  type="button"
                  className="chip min-w-[44px] justify-center"
                  aria-label={`Move photo ${i + 1} up`}
                  disabled={i === 0}
                  onClick={() => swap(i, i - 1)}
                >
                  <ChevronUp size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
                </button>
                <button
                  type="button"
                  className="chip min-w-[44px] justify-center"
                  aria-label={`Move photo ${i + 1} down`}
                  disabled={i === rows.length - 1}
                  onClick={() => swap(i, i + 1)}
                >
                  <ChevronDown size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
                </button>
                <button
                  type="button"
                  className="btn btn-text"
                  onClick={() => change(rows.filter((r) => r.key !== key))}
                >
                  Remove<span className="sr-only"> photo {i + 1}</span>
                </button>
              </div>
            </div>
          </div>
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-sm">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={rows.length >= max}
          onClick={() =>
            change([...rows, { key: Math.max(-1, ...rows.map((r) => r.key)) + 1, row: empty }])
          }
        >
          <Plus size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
          Add a photo
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          Save {title}
        </button>
      </div>
    </form>
  );
}
