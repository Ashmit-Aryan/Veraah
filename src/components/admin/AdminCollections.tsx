/** Admin collections: every collection, and a form to add or change one. */
import { useState, type SyntheticEvent } from 'react';
import {
  createCollection,
  deleteCollection,
  getAdminProducts,
  getCollections,
  updateCollection,
} from '@/lib/api';
import { photoAddress } from '@/lib/drive-photo';
import { pluralize } from '@/lib/format';
import { Plus } from '@/lib/icons';
import type { Collection } from '@/lib/schemas';
import { ErrorText, focusFirstInvalid } from '../islands/formKit';
import { useLoad } from '../islands/useLoad';
import AdminGate from './AdminGate';
import { AdminSkeleton } from './AdminSkeleton';
import DeleteButton from './DeleteButton';
import { ALT_HINT, card, cardTitle, Loaded, PageAddress } from './parts';
import PhotoField from './PhotoField';
import { useSave } from './useSave';

export default function AdminCollections() {
  return (
    <AdminGate loading="grid">
      <Collections />
    </AdminGate>
  );
}

/** Can't be a collection's address: those are lowercase. */
const NEW = 'NEW';

function Collections() {
  const loaded = useLoad('collections', () => Promise.all([getCollections(), getAdminProducts()]));
  const [editing, setEditing] = useState<string | null>(null); // a collection's slug, or NEW

  const edit = (slug: string) => {
    setEditing(slug);
    requestAnimationFrame(() => document.getElementById('collection-editor')?.focus());
  };
  const done = () => {
    setEditing(null);
    loaded.reload();
  };

  return (
    <Loaded from={loaded} shapes={<AdminSkeleton kind="grid" />}>
      {([collections, products]) => {
        const selected = collections.find((c) => c.slug === editing);
        return (
          <div className="flex flex-col gap-lg">
            <button type="button" className="btn btn-primary self-start" onClick={() => edit(NEW)}>
              <Plus size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
              New collection
            </button>
            {(editing === NEW || selected) && (
              <CollectionEditor
                key={editing}
                collection={selected}
                onClose={() => setEditing(null)}
                onSaved={done}
              />
            )}
            <ul className="grid gap-lg lg:grid-cols-2 xl:grid-cols-3">
              {collections.map((collection) => {
                const { slug, title, mood, description, image } = collection;
                const count = products.filter((p) => p.collectionSlugs.includes(slug)).length;
                return (
                  <li key={slug}>
                    <section
                      className={`${card} flex h-full flex-col gap-sm`}
                      aria-labelledby={`collection-${slug}-title`}
                    >
                      <img
                        src={image.src}
                        alt=""
                        width={96}
                        height={120}
                        className="aspect-[4/5] w-24 rounded-xs object-cover"
                      />
                      <h2 id={`collection-${slug}-title`} className={cardTitle}>
                        {title}
                      </h2>
                      <p className="font-body text-small text-charcoal-muted">
                        {mood} · {pluralize(count, 'product')}
                      </p>
                      <p className="font-body text-small text-charcoal">{description}</p>
                      <div className="mt-auto flex flex-wrap gap-sm">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => edit(slug)}
                        >
                          Edit<span className="sr-only"> {title}</span>
                        </button>
                        <DeleteButton
                          name={title}
                          action={() => deleteCollection(slug)}
                          onDeleted={done}
                        >
                          Its page leaves the shop.
                          {count > 0 &&
                            ` ${pluralize(count, 'product')} in it will stay on sale, without a collection.`}
                        </DeleteButton>
                      </div>
                    </section>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      }}
    </Loaded>
  );
}

function CollectionEditor({
  collection,
  onClose,
  onSaved,
}: {
  collection: Collection | undefined;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { save: send, saving } = useSave();
  const [form, setForm] = useState({
    title: collection?.title ?? '',
    mood: collection?.mood ?? '',
    description: collection?.description ?? '',
    story: collection?.story ?? '',
    photo: collection?.image.src ?? '',
    photoAlt: collection?.image.alt ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const field = (name: keyof typeof form) => ({
    id: `collection-${name}`,
    className: 'field-input',
    value: form[name],
    onChange: (event: { target: { value: string } }) =>
      setForm((current) => ({ ...current, [name]: event.target.value })),
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `collection-${name}-error` : undefined,
  });
  const label = (name: keyof typeof form, text: string) => (
    <label htmlFor={`collection-${name}`} className="field-label">
      {text}
    </label>
  );
  const error = (name: keyof typeof form) => (
    <ErrorText id={`collection-${name}-error`} message={errors[name]} />
  );
  const photo = photoAddress(form.photo);

  const save = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { photoAlt, title, mood, description, story } = form;
    const body = { title, mood, description, story, image: { src: photo, alt: photoAlt.trim() } };
    const problems = await send(
      () => (collection ? updateCollection(collection.slug, body) : createCollection(body)),
      `Saved ${title}`,
    );
    if (!problems) {
      onSaved();
      return;
    }
    const { 'image.src': src, 'image.alt': alt, ...others } = problems;
    focusFirstInvalid(() =>
      setErrors({
        ...others,
        ...(src && { photo: src }),
        ...(alt && { photoAlt: alt }),
      }),
    );
  };

  return (
    <form
      id="collection-editor"
      tabIndex={-1}
      noValidate
      aria-labelledby="collection-editor-title"
      className={`${card} flex flex-col gap-md focus:outline-none`}
      onSubmit={(event) => void save(event)}
    >
      <h2 id="collection-editor-title" className={cardTitle}>
        {collection ? `Edit ${collection.title}` : 'New collection'}
      </h2>
      <div className="grid gap-md sm:grid-cols-2">
        <div>
          {label('title', 'Name')}
          <input {...field('title')} />
          {error('title')}
          <PageAddress
            path={collection && `/collections/${collection.slug}/`}
            open={collection !== undefined}
          />
        </div>
        <div>
          {label('mood', 'A few words for its tile, like “Rich & glossy”')}
          <input {...field('mood')} />
          {error('mood')}
        </div>
      </div>
      <div>
        {label('description', 'Description')}
        <textarea {...field('description')} rows={2} />
        {error('description')}
      </div>
      <div>
        {label('story', 'Its story (at the end of its page)')}
        <textarea {...field('story')} rows={3} />
        {error('story')}
      </div>
      <div className="grid gap-md sm:grid-cols-2">
        <div>
          <PhotoField
            id="collection-photo"
            value={form.photo}
            error={errors.photo}
            onChange={(photo) => setForm((current) => ({ ...current, photo }))}
          />
        </div>
        <div>
          {label('photoAlt', 'What the photo shows')}
          <input {...field('photoAlt')} />
          {error('photoAlt')}
          <p className="field-hint">{ALT_HINT}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-sm">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          Save collection
        </button>
        <button type="button" className="btn btn-text" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
