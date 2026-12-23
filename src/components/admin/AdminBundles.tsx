/**
 * Admin bundles: every bundle with its price and saving, and a form to build or change one from the
 * shop's own products. The saving is worked out from the parts' prices.
 */
import { useState, type SyntheticEvent } from 'react';
import {
  createBundle,
  deleteBundle,
  getAdminBundles,
  getAdminProducts,
  patchBundle,
  updateBundle,
  type AdminBundle,
  type AdminProduct,
} from '@/lib/api';
import { bundlePriceError, slugOf } from '@/lib/admin';
import { siteUrl } from '@/lib/config';
import { formatINR } from '@/lib/format';
import { Plus } from '@/lib/icons';
import { formatVariantOptions } from '@/lib/product-card';
import { ErrorText, focusFirstInvalid } from '../islands/formKit';
import { useLoad } from '../islands/useLoad';
import AdminGate from './AdminGate';
import DeleteButton from './DeleteButton';
import { card, cardTitle, Loaded } from './parts';
import { useSave } from './useSave';

export default function AdminBundles() {
  return (
    <AdminGate>
      <Bundles />
    </AdminGate>
  );
}

function Bundles() {
  const loaded = useLoad('bundles', () => Promise.all([getAdminBundles(), getAdminProducts()]));
  const [editing, setEditing] = useState<string | null>(null); // a bundle's slug, or 'new' for one
  const isNew = editing === NEW;

  const edit = (slug: string) => {
    setEditing(slug);
    requestAnimationFrame(() => document.getElementById('bundle-editor')?.focus());
  };

  return (
    <Loaded from={loaded}>
      {([bundles, products]) => {
        const selected = bundles.find((b) => b.slug === editing);
        return (
          <div className="flex flex-col gap-lg">
            <button type="button" className="btn btn-primary self-start" onClick={() => edit(NEW)}>
              <Plus size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
              New bundle
            </button>
            {(isNew || selected) && (
              <BundleEditor
                key={editing}
                bundle={selected}
                products={products}
                onClose={() => setEditing(null)}
                onSaved={() => {
                  setEditing(null);
                  loaded.reload();
                }}
              />
            )}
            <ul className="grid gap-lg lg:grid-cols-2 xl:grid-cols-3">
              {bundles.map((bundle) => (
                <li key={bundle.slug}>
                  <BundleCard
                    bundle={bundle}
                    onEdit={() => edit(bundle.slug)}
                    onSaved={loaded.reload}
                  />
                </li>
              ))}
            </ul>
          </div>
        );
      }}
    </Loaded>
  );
}

/** Can't be a bundle's address: those are lowercase. */
const NEW = 'NEW';

function BundleCard({
  bundle,
  onEdit,
  onSaved,
}: {
  bundle: AdminBundle;
  onEdit: () => void;
  onSaved: () => void;
}) {
  const { save, saving } = useSave();
  const onSale = bundle.status === 'active';
  const toggle = async () => {
    const status = onSale ? 'draft' : 'active';
    const done = `${bundle.name} is ${onSale ? 'off sale' : 'on sale'}`;
    if (!(await save(() => patchBundle(bundle.slug, { status }), done))) onSaved();
  };
  return (
    <section
      className={`${card} flex h-full flex-col gap-sm`}
      aria-labelledby={`bundle-${bundle.slug}-title`}
    >
      <h2 id={`bundle-${bundle.slug}-title`} className={cardTitle}>
        {bundle.name}
      </h2>
      <p className="font-body text-small text-charcoal-muted">
        {onSale ? 'On sale' : 'Draft, not in the shop'}
      </p>
      <ul className="font-body text-small text-charcoal-muted">
        {bundle.contents.map((part) => (
          <li key={part}>{part}</li>
        ))}
      </ul>
      <dl className="grid grid-cols-[1fr_auto] gap-x-sm gap-y-xs font-body text-small">
        <dt className="text-charcoal-muted">Bought alone</dt>
        <dd className="text-right tabular-nums">
          {formatINR(bundle.compareAtPrice ?? bundle.price)}
        </dd>
        <dt className="text-charcoal-muted">Bundle price</dt>
        <dd className="text-right font-medium tabular-nums">{formatINR(bundle.price)}</dd>
        <dt className="text-charcoal-muted">Saving</dt>
        <dd className="text-right tabular-nums">{formatINR(bundle.savings)}</dd>
      </dl>
      {onSale && bundle.savings === 0 && (
        <p className="field-hint">
          Hidden from the shop: it no longer costs less than its parts. Lower its price.
        </p>
      )}
      <div className="mt-auto flex flex-wrap gap-sm">
        <button type="button" className="btn btn-secondary" onClick={onEdit}>
          Edit<span className="sr-only"> {bundle.name}</span>
        </button>
        <button
          type="button"
          className="btn btn-text"
          disabled={saving}
          onClick={() => void toggle()}
        >
          {onSale ? 'Take off sale' : 'Put on sale'}
          <span className="sr-only">: {bundle.name}</span>
        </button>
        <DeleteButton
          name={bundle.name}
          action={() => deleteBundle(bundle.slug)}
          onDeleted={onSaved}
        >
          It leaves the shop. The products in it stay, and past orders don’t change.
        </DeleteButton>
      </div>
    </section>
  );
}

interface PartRow {
  key: number;
  variantId: string;
  qty: string;
}

function BundleEditor({
  bundle,
  products,
  onClose,
  onSaved,
}: {
  bundle: AdminBundle | undefined;
  products: AdminProduct[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { save: send, saving } = useSave();
  const variants = new Map(
    products.flatMap((product) =>
      product.variants.map((variant) => [variant.id, { product, variant }]),
    ),
  );
  const [name, setName] = useState(bundle?.name ?? '');
  const [slug, setSlug] = useState<string | null>(bundle?.slug ?? null); // null: follows the name
  const [description, setDescription] = useState(bundle?.description ?? '');
  const [price, setPrice] = useState(bundle ? String(bundle.price) : '');
  const [rows, setRows] = useState<PartRow[]>(() => {
    const parts = (bundle?.items ?? []).map((item, key) => ({
      key,
      variantId:
        products
          .find((p) => p.slug === item.productSlug)
          ?.variants.find(
            (v) => v.shape === item.shape && v.length === item.length && v.sizeSet === item.sizeSet,
          )?.id ?? '',
      qty: String(item.qty),
    }));
    return parts.length > 0 ? parts : [0, 1].map((key) => ({ key, variantId: '', qty: '1' }));
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const worth = rows.reduce(
    (sum, row) => sum + (variants.get(row.variantId)?.variant.price ?? 0) * (Number(row.qty) || 0),
    0,
  );
  const change = (key: number, edit: Partial<PartRow>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...edit } : row)));

  const describe = (field: string) => ({
    id: `bundle-${field}`,
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `bundle-${field}-error` : undefined,
  });
  const error = (field: string) => (
    <ErrorText id={`bundle-${field}-error`} message={errors[field]} />
  );

  const save = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problems: Record<string, string> = {};
    const items = rows.flatMap(({ variantId, qty }, i) => {
      const found = variants.get(variantId);
      const count = Number(qty);
      if (!found) problems[`items.${i}`] = 'Choose an item';
      else if (!Number.isInteger(count) || count < 1) problems[`items.${i}`] = 'Enter 1 or more';
      if (!found) return [];
      const { shape, length, sizeSet } = found.variant;
      return [{ productSlug: found.product.slug, shape, length, sizeSet, qty: count }];
    });
    const amount = price.trim() === '' ? Number.NaN : Number(price);
    const priceProblem = Object.keys(problems).length === 0 && bundlePriceError(amount, worth);
    if (priceProblem) problems.price = priceProblem;
    let failed: Record<string, string> | null = problems;
    if (Object.keys(problems).length === 0) {
      const body = { slug: slug ?? slugOf(name), name, description, price: amount, items };
      failed = await send(
        () =>
          bundle
            ? updateBundle(bundle.slug, { ...body, status: bundle.status })
            : createBundle(body),
        bundle ? `Saved ${name}` : `${name} added as a draft`,
      );
    }
    if (failed) focusFirstInvalid(() => setErrors(failed));
    else onSaved();
  };

  return (
    <form
      id="bundle-editor"
      tabIndex={-1}
      noValidate
      aria-labelledby="bundle-editor-title"
      className={`${card} flex flex-col gap-md focus:outline-none`}
      onSubmit={(event) => void save(event)}
    >
      <h2 id="bundle-editor-title" className={cardTitle}>
        {bundle ? `Edit ${bundle.name}` : 'New bundle'}
      </h2>
      <div className="grid gap-md sm:grid-cols-2">
        <div>
          <label htmlFor="bundle-name" className="field-label">
            Name
          </label>
          <input
            {...describe('name')}
            className="field-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          {error('name')}
        </div>
        {!bundle && (
          <div>
            <label htmlFor="bundle-slug" className="field-label">
              Web address
            </label>
            <input
              {...describe('slug')}
              className="field-input"
              value={slug ?? slugOf(name)}
              onChange={(event) => setSlug(event.target.value)}
            />
            {error('slug')}
            <p className="field-hint break-words">
              The page’s link: {siteUrl.replace('https://', '')}/bundles/{slug ?? slugOf(name)}/. It
              follows the name, so you can leave it. It can’t change later.
            </p>
          </div>
        )}
      </div>
      <div>
        <label htmlFor="bundle-description" className="field-label">
          Description
        </label>
        <textarea
          {...describe('description')}
          rows={3}
          className="field-input"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        {error('description')}
      </div>

      <fieldset>
        <legend className="field-label">What is in it (at least two items)</legend>
        <ul className="flex flex-col gap-sm">
          {rows.map((row, i) => (
            <li key={row.key}>
              <div className="flex flex-wrap items-center gap-sm">
                <select
                  {...describe(`items.${i}`)}
                  aria-label={`Item ${i + 1}`}
                  className="field-input min-w-0 flex-1 basis-60"
                  value={row.variantId}
                  onChange={(event) => change(row.key, { variantId: event.target.value })}
                >
                  <option value="">Choose…</option>
                  {products.map((product) => (
                    <optgroup key={product.id} label={product.name}>
                      {product.variants.map((variant) => (
                        <option key={variant.id} value={variant.id}>
                          {product.name}, {formatVariantOptions(variant)} (
                          {formatINR(variant.price)})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <input
                  aria-label={`How many of item ${i + 1}`}
                  inputMode="numeric"
                  className="field-input w-20 text-center"
                  value={row.qty}
                  onChange={(event) => change(row.key, { qty: event.target.value })}
                />
                <button
                  type="button"
                  className="btn btn-text"
                  disabled={rows.length <= 2}
                  onClick={() => setRows(rows.filter((r) => r !== row))}
                >
                  Remove<span className="sr-only"> item {i + 1}</span>
                </button>
              </div>
              {error(`items.${i}`)}
            </li>
          ))}
        </ul>
        {error('items')}
        <button
          type="button"
          className="btn btn-text"
          disabled={rows.length >= 12}
          onClick={() =>
            setRows([
              ...rows,
              { key: Math.max(...rows.map((r) => r.key)) + 1, variantId: '', qty: '1' },
            ])
          }
        >
          Add an item
        </button>
      </fieldset>

      <div className="sm:max-w-60">
        <label htmlFor="bundle-price" className="field-label">
          Bundle price (₹)
        </label>
        <input
          {...describe('price')}
          inputMode="numeric"
          className="field-input"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
        />
        {error('price')}
        <p className="field-hint">
          Bought alone: {formatINR(worth)}
          {Number(price) > 0 && Number(price) < worth && (
            <>. The shopper saves {formatINR(worth - Number(price))}</>
          )}
        </p>
      </div>
      <ErrorText alert message={errors.status ?? errors.image} />
      <div className="flex flex-wrap gap-sm">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {bundle ? 'Save bundle' : 'Create draft'}
        </button>
        <button type="button" className="btn btn-text" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
