/**
 * Admin products (PLAN C-43): searchable list, "New set" drafts, and an editor for the details,
 * collection, publishing, SEO and per-variant prices (and, for a draft, its shapes and lengths).
 * shortcut: no image upload or reorder; every catalogue product has one image until photos exist.
 */
import { useState, type SyntheticEvent } from 'react';
import { addDraft, productFormSchema, type AdminProduct, type ProductForm } from '@/lib/admin';
import { formatINR } from '@/lib/format';
import { Plus } from '@/lib/icons';
import { formatVariantOptions } from '@/lib/product-card';
import { COLLECTION_SLUGS, LENGTHS, SHAPES, type Product } from '@/lib/schemas';
import { adminStore, updateAdmin } from '@/stores/admin';
import { showToast } from '@/stores/ui';
import { ErrorText, firstIssues, focusFirstInvalid } from '../islands/formKit';
import { setQuery, useUrlSearch } from '../islands/useUrlQuery';
import AdminGate from './AdminGate';
import { card, cardTitle, td, th } from './parts';
import { useAdminProducts } from './useAdmin';

const titleCase = (slug: string) =>
  slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export default function AdminProducts({ catalogue }: { catalogue: Product[] }) {
  const products = useAdminProducts(catalogue);
  const selectedKey = new URLSearchParams(useUrlSearch()).get('product');
  const [query, setQueryText] = useState('');

  const select = (key: string) => {
    setQuery(new URLSearchParams({ product: key }));
    requestAnimationFrame(() => document.getElementById('product-editor')?.focus());
  };
  const newSet = () => {
    const taken = (products ?? []).map((p) => p.slug);
    const { state, slug } = addDraft(adminStore.get(), taken);
    adminStore.set(state);
    showToast('Draft set added', 'success');
    select(slug);
  };

  return (
    <AdminGate>
      {() => {
        if (!products) return <p className="font-body text-body">Loading…</p>;
        const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const shown = products.filter((p) => words.every((w) => p.name.toLowerCase().includes(w)));
        const selected = products.find((p) => p.key === selectedKey);
        return (
          <div className="grid gap-lg lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-md">
              <button type="button" className="btn btn-primary self-start" onClick={newSet}>
                <Plus size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
                New set
              </button>
              <div>
                <label htmlFor="products-search" className="field-label">
                  Search products
                </label>
                <input
                  id="products-search"
                  type="search"
                  className="field-input"
                  value={query}
                  onChange={(event) => setQueryText(event.target.value)}
                />
              </div>
              <ul className="flex flex-col gap-sm">
                {shown.map((product) => (
                  <li key={product.key}>
                    <button
                      type="button"
                      onClick={() => select(product.key)}
                      aria-current={product.key === selectedKey ? 'true' : undefined}
                      className="flex w-full items-center gap-sm rounded-md border border-blush-mauve bg-ivory p-sm text-left hover:border-burgundy aria-[current=true]:border-burgundy"
                    >
                      {product.image ? (
                        <img
                          src={product.image.src}
                          alt=""
                          width={48}
                          height={48}
                          className="size-12 rounded-xs object-cover"
                        />
                      ) : (
                        <span aria-hidden="true" className="size-12 rounded-xs bg-blush-mauve/40" />
                      )}
                      <span className="min-w-0 flex-1 font-body text-small">
                        <span className="block truncate font-medium text-burgundy">
                          {product.name}
                        </span>
                        <span className="text-charcoal-muted">
                          {formatINR(product.price)} ·{' '}
                          {product.variants.reduce((sum, v) => sum + v.stock, 0)} in stock
                        </span>
                      </span>
                      <span
                        className={`badge ${product.status === 'active' ? 'badge-success' : 'badge-soft'}`}
                      >
                        {product.status === 'active' ? 'Active' : 'Draft'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {selected ? (
              <ProductEditor
                key={selected.key}
                product={selected}
                takenSlugs={products.filter((p) => p !== selected).map((p) => p.slug)}
              />
            ) : (
              <p className={`${card} h-fit font-body text-body text-charcoal-muted`}>
                Choose a product to edit, or start a new set.
              </p>
            )}
          </div>
        );
      }}
    </AdminGate>
  );
}

type Field = keyof ProductForm;

function ProductEditor({ product, takenSlugs }: { product: AdminProduct; takenSlugs: string[] }) {
  const [form, setForm] = useState<Record<Field, string>>({
    name: product.name,
    description: product.description,
    price: String(product.price),
    collection: product.collection,
    status: product.status,
    slug: product.slug,
    metaTitle: product.metaTitle,
    metaDescription: product.metaDescription,
  });
  const [prices, setPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(product.variants.map((v) => [v.id, String(v.price)])),
  );
  const draft = adminStore.get().drafts.find((d) => d.slug === product.key);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [priceError, setPriceError] = useState('');

  const set = (name: Field) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [name]: event.target.value }));
  const field = (name: Field) => ({
    id: `product-${name}`,
    name,
    value: form[name],
    onChange: set(name),
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `product-${name}-error` : undefined,
  });
  const error = (name: Field) => <ErrorText id={`product-${name}-error`} message={errors[name]} />;

  const toggleOption = (key: 'shapes' | 'lengths', value: string) =>
    updateAdmin((state) => ({
      ...state,
      drafts: state.drafts.map((d) => {
        if (d.slug !== product.key) return d;
        const list = d[key] as string[];
        const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
        return next.length ? { ...d, [key]: next } : d; // keep at least one
      }),
    }));

  const save = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = productFormSchema.safeParse({
      ...form,
      price: form.price.trim() === '' ? undefined : Number(form.price),
    });
    const variantNumbers = Object.entries(prices).map(
      ([id, value]) => [id, Number(value)] as const,
    );
    const badPrice = variantNumbers.some(([, n]) => !Number.isInteger(n) || n <= 0);
    setPriceError(badPrice ? 'Every variant needs a whole-rupee price above ₹0' : '');
    if (!parsed.success) {
      setErrors(firstIssues<Field>(parsed.error.issues));
      focusFirstInvalid();
      return;
    }
    setErrors({});
    if (badPrice) return;
    if (takenSlugs.includes(parsed.data.slug)) {
      setErrors({ slug: 'Another product uses this slug' });
      focusFirstInvalid();
      return;
    }
    // Keep only prices set apart from the base (old or new); the rest follow the base price.
    const variantPrices = Object.fromEntries(
      variantNumbers.filter(([, n]) => n !== product.price && n !== parsed.data.price),
    );
    updateAdmin((state) => ({
      ...state,
      products: { ...state.products, [product.key]: { ...parsed.data, variantPrices } },
    }));
    showToast(`Saved ${parsed.data.name}`, 'success');
  };

  return (
    <form
      id="product-editor"
      tabIndex={-1}
      noValidate
      onSubmit={save}
      aria-labelledby="product-editor-title"
      className={`${card} flex h-fit min-w-0 flex-col gap-md focus:outline-none`}
    >
      <h2 id="product-editor-title" className={cardTitle}>
        {product.isNew ? 'New set (draft)' : product.name}
      </h2>
      <div>
        <label htmlFor="product-name" className="field-label">
          Name
        </label>
        <input {...field('name')} className="field-input" />
        {error('name')}
      </div>
      <div>
        <label htmlFor="product-description" className="field-label">
          Description
        </label>
        <textarea {...field('description')} rows={4} className="field-input" />
        {error('description')}
      </div>
      <div className="grid gap-md sm:grid-cols-2">
        <div>
          <label htmlFor="product-price" className="field-label">
            Base price (₹)
          </label>
          <input {...field('price')} inputMode="numeric" className="field-input" />
          {error('price')}
        </div>
        <div>
          <label htmlFor="product-collection" className="field-label">
            Collection
          </label>
          <select {...field('collection')} className="field-input">
            <option value="">None</option>
            {COLLECTION_SLUGS.map((slug) => (
              <option key={slug} value={slug}>
                {titleCase(slug)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <fieldset>
        <legend className="field-label">In the shop</legend>
        <div className="flex flex-wrap gap-xs">
          {(['active', 'draft'] as const).map((value) => (
            <button
              key={value}
              type="button"
              className="chip"
              aria-pressed={form.status === value}
              disabled={product.isNew && value === 'active'}
              onClick={() => setForm((f) => ({ ...f, status: value }))}
            >
              {value === 'active' ? 'Published' : 'Draft'}
            </button>
          ))}
        </div>
        {product.isNew && (
          <p className="field-hint">A new set is published once it has photos and stock.</p>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-md">
        <legend className="mb-xs font-body text-small font-medium text-burgundy">
          Search engines
        </legend>
        <div>
          <label htmlFor="product-slug" className="field-label">
            URL slug
          </label>
          <input {...field('slug')} className="field-input" />
          {error('slug')}
        </div>
        <div>
          <label htmlFor="product-metaTitle" className="field-label">
            Page title
          </label>
          <input {...field('metaTitle')} className="field-input" placeholder={product.name} />
          {error('metaTitle')}
        </div>
        <div>
          <label htmlFor="product-metaDescription" className="field-label">
            Meta description
          </label>
          <textarea {...field('metaDescription')} rows={2} className="field-input" />
          {error('metaDescription')}
        </div>
      </fieldset>

      {draft && (
        <fieldset className="flex flex-col gap-sm">
          <legend className="mb-xs font-body text-small font-medium text-burgundy">
            Variants: shapes and lengths
          </legend>
          <div className="flex flex-wrap gap-xs">
            {SHAPES.map((shape) => (
              <button
                key={shape}
                type="button"
                className="chip"
                aria-pressed={draft.shapes.includes(shape)}
                onClick={() => toggleOption('shapes', shape)}
              >
                {titleCase(shape)}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-xs">
            {LENGTHS.map((length) => (
              <button
                key={length}
                type="button"
                className="chip"
                aria-pressed={draft.lengths.includes(length)}
                onClick={() => toggleOption('lengths', length)}
              >
                {titleCase(length)}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div>
        <h3 className="font-body text-small font-medium text-burgundy">
          Variant prices ({product.variants.length})
        </h3>
        <ErrorText alert message={priceError} />
        <div className="mt-xs max-h-96 overflow-auto rounded-sm border border-blush-mauve/60">
          <table className="w-full min-w-[28rem]">
            <thead className="sticky top-0 bg-ivory">
              <tr>
                <th className={th}>Variant</th>
                <th className={th}>SKU</th>
                <th className={th}>Price (₹)</th>
                <th className={th}>Stock</th>
              </tr>
            </thead>
            <tbody>
              {product.variants.map((variant) => (
                <tr key={variant.id}>
                  <td className={td}>
                    {product.category === 'sets' ? formatVariantOptions(variant) : 'Tool'}
                  </td>
                  <td className={td}>{variant.sku}</td>
                  <td className={td}>
                    <input
                      aria-label={`Price for ${variant.sku}`}
                      inputMode="numeric"
                      className="field-input w-24"
                      value={prices[variant.id] ?? String(variant.price)}
                      onChange={(event) =>
                        setPrices((p) => ({ ...p, [variant.id]: event.target.value }))
                      }
                    />
                  </td>
                  <td className={td}>{variant.stock}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-xs font-body text-small text-charcoal-muted">
          Change stock on the{' '}
          <a className="text-burgundy underline" href="/admin/inventory/">
            Inventory
          </a>{' '}
          page.
        </p>
      </div>

      <button type="submit" className="btn btn-primary self-start">
        Save changes
      </button>
    </form>
  );
}
