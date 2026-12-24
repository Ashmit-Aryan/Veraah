/** Admin journal: every post, and an editor with buttons for the marks of src/lib/post-text.ts. */
import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';
import {
  deletePost,
  getAdminPosts,
  getAdminProducts,
  savePost,
  type AdminProduct,
} from '@/lib/api';
import { photoAddress } from '@/lib/drive-photo';
import { formatDate } from '@/lib/format';
import { Plus } from '@/lib/icons';
import { findProduct } from '@/lib/product-options';
import type { AdminPost } from '@/lib/schemas';
import { ErrorText, focusFirstInvalid } from '../islands/formKit';
import { useLoad } from '../islands/useLoad';
import PostText from '../ui/PostText';
import AdminGate from './AdminGate';
import DeleteButton from './DeleteButton';
import { card, cardTitle, link, Loaded } from './parts';
import PhotoField from './PhotoField';
import { useSave } from './useSave';

export default function AdminJournal() {
  return (
    <AdminGate>
      <Journal />
    </AdminGate>
  );
}

function Journal() {
  const loaded = useLoad('journal', () => Promise.all([getAdminPosts(), getAdminProducts()]));
  const [editing, setEditing] = useState<AdminPost | 'new' | null>(null);

  const edit = (post: AdminPost | 'new') => {
    setEditing(post);
    requestAnimationFrame(() => document.getElementById('post-editor')?.focus());
  };

  return (
    <Loaded from={loaded}>
      {([posts, products]) =>
        editing ? (
          <PostEditor
            post={editing === 'new' ? null : editing}
            products={products}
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
              New post
            </button>
            {posts.length === 0 && (
              <p className="font-body text-body text-charcoal-muted">
                No posts yet. The Journal shows in the shop once you publish the first one.
              </p>
            )}
            <ul className="flex flex-col gap-md">
              {posts.map((post) => (
                <li key={post.slug} className={`${card} flex flex-wrap items-center gap-md`}>
                  <div className="min-w-0 flex-1 basis-60">
                    <h2 className={cardTitle}>{post.title}</h2>
                    <p className="font-body text-small text-charcoal-muted">
                      {post.status === 'draft' ? 'Draft, not in the shop' : 'Published'}
                      {post.publishedAt && ` · ${formatDate(post.publishedAt)}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-sm">
                    {post.status === 'published' && (
                      <a className={`${link} min-w-[44px]`} href={`/journal/${post.slug}/`}>
                        See it<span className="sr-only">: {post.title}</span>
                      </a>
                    )}
                    <button type="button" className="btn btn-secondary" onClick={() => edit(post)}>
                      Edit<span className="sr-only"> {post.title}</span>
                    </button>
                    <DeleteButton
                      name={post.title}
                      action={() => deletePost(post.slug)}
                      onDeleted={loaded.reload}
                    >
                      Its text is gone for good. To only hide it, edit it and choose Draft.
                    </DeleteButton>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )
      }
    </Loaded>
  );
}

const STATUS = { draft: 'Draft', published: 'Published' } as const;

function PostEditor({
  post,
  products,
  onSaved,
  onClose,
}: {
  post: AdminPost | null;
  products: AdminProduct[];
  onSaved: () => void;
  onClose: () => void;
}) {
  const { save: send, saving } = useSave();
  const [slug, setSlug] = useState(post?.slug ?? null); // a new post has none until it is saved
  const [form, setForm] = useState({
    title: post?.title ?? '',
    text: post?.text ?? '',
    cover: post?.cover?.src ?? '',
    coverAlt: post?.cover?.alt ?? '',
    // A product's address may have changed since.
    products: (post?.products ?? []).flatMap((old) => findProduct(products, old)?.slug ?? []),
    status: post?.status ?? 'draft',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [savedForm, setSavedForm] = useState(form);
  const unsaved = JSON.stringify(form) !== JSON.stringify(savedForm);
  const change = (part: Partial<typeof form>) => setForm((current) => ({ ...current, ...part }));

  // Asks before a closed tab or another page takes an unsaved text with it.
  useEffect(() => {
    if (!unsaved) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [unsaved]);

  const save = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const src = photoAddress(form.cover);
    const problems = await send(
      async () => {
        const saved = await savePost(slug, {
          title: form.title,
          text: form.text,
          cover: src ? { src, alt: form.coverAlt } : null,
          products: form.products,
          status: form.status,
        });
        setSlug(saved.slug);
        setSavedForm(form);
      },
      form.status === 'published' ? 'Saved. It is in the shop' : 'Draft saved',
    );
    if (!problems) {
      setErrors({});
      onSaved();
      return;
    }
    const { cover, 'cover.src': badPhoto, 'cover.alt': alt, ...others } = problems;
    focusFirstInvalid(() =>
      setErrors({
        ...others,
        ...((cover || badPhoto) && { cover: (cover || badPhoto)! }),
        ...(alt && { coverAlt: alt }),
      }),
    );
  };

  return (
    <form
      id="post-editor"
      tabIndex={-1}
      noValidate
      aria-labelledby="post-editor-title"
      className={`${card} flex min-w-0 flex-col gap-md focus:outline-none`}
      onSubmit={(event) => void save(event)}
    >
      <h2 id="post-editor-title" className={cardTitle}>
        {slug ? `Edit ${savedForm.title}` : 'New post'}
      </h2>
      <div>
        <label htmlFor="post-title" className="field-label">
          Title
        </label>
        <input
          id="post-title"
          className="field-input"
          value={form.title}
          onChange={(event) => change({ title: event.target.value })}
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={errors.title ? 'post-title-error' : 'post-title-hint'}
        />
        <ErrorText id="post-title-error" message={errors.title} />
        <p id="post-title-hint" className="field-hint">
          The first title you save makes the post’s web address, which then stays.
        </p>
      </div>
      <fieldset className="grid gap-md sm:grid-cols-2">
        <legend className="field-label">Cover photo</legend>
        <div>
          <PhotoField
            id="post-cover"
            value={form.cover}
            error={errors.cover}
            onChange={(cover) => change({ cover })}
          />
        </div>
        <div>
          <label htmlFor="post-coverAlt" className="field-label">
            What the cover shows
          </label>
          <input
            id="post-coverAlt"
            className="field-input"
            value={form.coverAlt}
            onChange={(event) => change({ coverAlt: event.target.value })}
            aria-invalid={errors.coverAlt ? true : undefined}
            aria-describedby={errors.coverAlt ? 'post-coverAlt-error' : undefined}
          />
          <ErrorText id="post-coverAlt-error" message={errors.coverAlt} />
        </div>
      </fieldset>
      <TextEditor value={form.text} error={errors.text} onChange={(text) => change({ text })} />
      <fieldset>
        <legend className="field-label">Products under the post (up to 8)</legend>
        {products.length === 0 && <p className="field-hint">You have no products yet.</p>}
        <div className="flex flex-wrap gap-x-lg">
          {products.map((product) => (
            <label
              key={product.id}
              className="flex min-h-[44px] items-center gap-sm font-body text-small"
            >
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-burgundy"
                checked={form.products.includes(product.slug)}
                onChange={(event) =>
                  change({
                    products: event.target.checked
                      ? [...form.products, product.slug]
                      : form.products.filter((other) => other !== product.slug),
                  })
                }
              />
              {product.name}
              {product.status === 'draft' && ' (draft: hidden until it is published)'}
            </label>
          ))}
        </div>
        <ErrorText alert message={errors.products} />
      </fieldset>
      <fieldset>
        <legend className="field-label">In the shop</legend>
        <div className="flex flex-wrap gap-xs">
          {(['draft', 'published'] as const).map((status) => (
            <button
              key={status}
              type="button"
              className="chip"
              aria-pressed={form.status === status}
              onClick={() => change({ status })}
            >
              {STATUS[status]}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-sm">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          Save post
        </button>
        <button type="button" className="btn btn-text" onClick={onClose}>
          {unsaved ? 'Close without saving' : 'Back to all posts'}
        </button>
      </div>
    </form>
  );
}

/** Each button writes its marks around the selected words, or an example when nothing is selected. */
const BUTTONS = [
  { label: 'Heading', before: '\n\n## ', example: 'Your heading', after: '\n\n' },
  { label: 'Bold', before: '**', example: 'bold words', after: '**' },
  { label: 'List', before: '\n\n- ', example: 'First\nSecond', after: '\n\n' },
  { label: 'Link', before: '[', example: 'words to tap', after: '](https://)' },
] as const;

function TextEditor({
  value,
  error,
  onChange,
}: {
  value: string;
  error: string | undefined;
  onChange: (text: string) => void;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [photo, setPhoto] = useState<{ src: string; alt: string } | null>(null);

  const insert = (before: string, example: string, after: string) => {
    const { selectionStart: from, selectionEnd: to } = area.current!;
    // No empty lines at the very start.
    const lead = value.slice(0, from).trim() ? before : before.trimStart();
    let words = value.slice(from, to) || example;
    if (before.endsWith('- ')) words = words.trim().replace(/\n\s*/g, '\n- '); // every line of a list
    // At once, not in the next frame: letters typed in between would be lost.
    flushSync(() => onChange(value.slice(0, from) + lead + words + after + value.slice(to)));
    area.current!.focus();
    area.current!.setSelectionRange(from + lead.length, from + lead.length + words.length);
  };
  const src = photo && photoAddress(photo.src);

  return (
    <div className="flex flex-col gap-sm">
      <label htmlFor="post-text" className="field-label mb-0">
        Text
      </label>
      <div className="flex flex-wrap gap-xs" role="group" aria-label="Add to the text">
        {BUTTONS.map(({ label, before, example, after }) => (
          <button
            key={label}
            type="button"
            className="chip"
            onClick={() => insert(before, example, after)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className="chip"
          aria-expanded={photo !== null}
          onClick={() => setPhoto(photo ? null : { src: '', alt: '' })}
        >
          Photo
        </button>
      </div>
      {photo && (
        <fieldset className="rounded-xs border border-blush-mauve p-md">
          <legend className="field-label px-xs">A photo in the text</legend>
          <PhotoField
            id="post-photo"
            value={photo.src}
            onChange={(next) => setPhoto((current) => ({ alt: current?.alt ?? '', src: next }))}
          />
          <label htmlFor="post-photo-alt" className="field-label mt-md">
            What the photo shows
          </label>
          <input
            id="post-photo-alt"
            className="field-input"
            value={photo.alt}
            onChange={(event) => setPhoto({ ...photo, alt: event.target.value })}
          />
          <button
            type="button"
            className="btn btn-secondary mt-md"
            disabled={!src || !photo.alt.trim()}
            onClick={() => {
              const alt = photo.alt.replace(/[[\]\n]/g, ' ').trim(); // these would end it early
              insert('\n\n', `![${alt}](${src})`, '\n\n');
              setPhoto(null);
            }}
          >
            Put it in the text
          </button>
        </fieldset>
      )}
      <div className="grid gap-md lg:grid-cols-2">
        <div>
          <textarea
            ref={area}
            id="post-text"
            rows={18}
            className="field-input"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'post-text-error' : 'post-text-hint'}
          />
          <ErrorText id="post-text-error" message={error} />
          <p id="post-text-hint" className="field-hint">
            Leave an empty line between paragraphs.
          </p>
        </div>
        <section aria-labelledby="post-preview-title" className="min-w-0">
          <h3 id="post-preview-title" className="field-label">
            How it will look
          </h3>
          <div className="prose-veraah prose [overflow-wrap:anywhere]">
            <PostText text={value} />
          </div>
        </section>
      </div>
    </div>
  );
}
