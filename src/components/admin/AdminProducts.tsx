/**
 * Admin products (PLAN C-43): searchable list, "New set" drafts, the colours and finishes, and an
 * editor for the details, collection, publishing, SEO, photo (a Google Drive link) and variants.
 */
import { useState, type SyntheticEvent } from 'react';
import {
  createAdminProduct,
  deleteProduct,
  deleteVariant,
  getAdminProducts,
  getCollections,
  getProductOptions,
  saveAdminProduct,
  type AdminProduct,
  type ProductOptions,
} from '@/lib/api';
import { productFormSchema, type ProductForm } from '@/lib/admin';
import { photoAddress } from '@/lib/drive-photo';
import { formatINR } from '@/lib/format';
import { Plus } from '@/lib/icons';
import { formatVariantOptions, titleCase } from '@/lib/product-card';
import { LENGTHS, SHAPES, type Collection, type Product } from '@/lib/schemas';
import { ErrorText, firstIssues, focusFirstInvalid } from '../islands/formKit';
import { useLoad } from '../islands/useLoad';
import { setQuery, useUrlSearch } from '../islands/useUrlQuery';
import AddVariant from './AddVariant';
import AdminGate from './AdminGate';
import DeleteButton from './DeleteButton';
import { card, cardTitle, Loaded, td, th } from './parts';
import PhotoField from './PhotoField';
import ProductOptionLists from './ProductOptionLists';
import { useSave } from './useSave';

export default function AdminProducts() {
  return (
    <AdminGate>
      <Products />
    </AdminGate>
  );
}

function Products() {
  const loaded = useLoad('products', () =>
    Promise.all([getAdminProducts(), getProductOptions(), getCollections()]),
  );
  const selectedId = new URLSearchParams(useUrlSearch()).get('product');
  const [query, setQueryText] = useState('');

  const select = (id: string) => {
    setQuery(new URLSearchParams({ product: id }));
    requestAnimationFrame(() => document.getElementById('product-editor')?.focus());
  };

  return (
    <Loaded from={loaded}>
      {([products, options, collections]) => {
        const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const shown = products.filter((p) => words.every((w) => p.name.toLowerCase().includes(w)));
        const selected = products.find((p) => p.id === selectedId);
        return (
          <div className="grid gap-lg lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-md">
              <NewProduct
                onCreated={(id) => {
                  loaded.reload();
                  select(id);
                }}
              />
              <ProductOptionLists options={options} products={products} onSaved={loaded.reload} />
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
                  <li key={product.id}>
                    <button
                      type="button"
                      onClick={() => select(product.id)}
                      aria-current={product.id === selectedId ? 'true' : undefined}
                      className="flex w-full items-center gap-sm rounded-md border border-blush-mauve bg-ivory p-sm text-left hover:border-burgundy aria-[current=true]:border-burgundy"
                    >
                      {product.images[0] ? (
                        <img
                          src={product.images[0].src}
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
                          {formatINR(product.price)}
                          {product.category === 'tools' &&
                            ` · ${product.variants.reduce((sum, v) => sum + v.stock, 0)} in stock`}
                        </span>
                      </span>
                      <span
                        className={`badge ${inShop(product) === 'active' ? 'badge-success' : 'badge-soft'}`}
                      >
                        {IN_SHOP[inShop(product)]}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {selected ? (
              <div key={selected.id} className="flex h-fit min-w-0 flex-col gap-lg">
                <ProductEditor
                  product={selected}
                  options={options}
                  collections={collections}
                  onSaved={loaded.reload}
                />
                {selected.category === 'sets' && (
                  <AddVariant product={selected} onSaved={loaded.reload} />
                )}
                <section className={card} aria-labelledby="delete-product-title">
                  <h2 id="delete-product-title" className={cardTitle}>
                    Delete this product
                  </h2>
                  <p className="mt-xs font-body text-small text-charcoal-muted">
                    To only hide it from the shop, choose Draft above and save.
                  </p>
                  <DeleteButton
                    name={selected.name}
                    action={() => deleteProduct(selected.slug)}
                    onDeleted={() => {
                      setQuery(new URLSearchParams());
                      loaded.reload();
                    }}
                  >
                    It leaves the shop, and its variants and reviews go with it. Past orders stay as
                    they are.
                  </DeleteButton>
                </section>
              </div>
            ) : (
              <p className={`${card} h-fit font-body text-body text-charcoal-muted`}>
                Choose a product to edit, or start a new one.
              </p>
            )}
          </div>
        );
      }}
    </Loaded>
  );
}

/** Chips to switch options on and off; at least one stays on. */
function Options<T extends string>({
  label,
  all,
  chosen,
  onChange,
}: {
  label: string;
  all: readonly T[];
  chosen: T[];
  onChange: (next: T[]) => void;
}) {
  return (
    <fieldset>
      <legend className="field-label">{label}</legend>
      <div className="flex flex-wrap gap-xs">
        {all.map((value) => (
          <button
            key={value}
            type="button"
            className="chip"
            aria-pressed={chosen.includes(value)}
            onClick={() => {
              const next = all.filter((v) => (v === value) !== chosen.includes(v));
              if (next.length > 0) onChange(next);
            }}
          >
            {titleCase(value)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Starts a draft: a tool, or a set with every combination of the chosen shapes and lengths, in every size. */
function NewProduct({ onCreated }: { onCreated: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [shapes, setShapes] = useState<Product['shapes']>([...SHAPES.slice(0, 2)]);
  const [lengths, setLengths] = useState<Product['lengths']>([...LENGTHS.slice(0, 2)]);
  const { save, saving } = useSave();
  const create = async (input: Parameters<typeof createAdminProduct>[0], done: string) => {
    let id = '';
    const failed = await save(async () => {
      ({ id } = await createAdminProduct(input));
    }, done);
    if (failed) return;
    setOpen(false);
    onCreated(id);
  };
  return (
    <>
      <div className="flex flex-wrap gap-sm">
        <button
          type="button"
          className="btn btn-primary"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Plus size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
          New set
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={saving}
          onClick={() => void create({ category: 'tools' }, 'Draft tool added')}
        >
          <Plus size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
          New tool
        </button>
      </div>
      {open && (
        <div className={`${card} flex flex-col gap-md`}>
          <Options label="Shapes" all={SHAPES} chosen={shapes} onChange={setShapes} />
          <Options label="Lengths" all={LENGTHS} chosen={lengths} onChange={setLengths} />
          <p className="font-body text-small text-charcoal-muted">
            Each comes in sizes XS to L and Custom. You can add and delete variants later.
          </p>
          <button
            type="button"
            className="btn btn-secondary self-start"
            disabled={saving}
            onClick={() => void create({ shapes, lengths }, 'Draft set added')}
          >
            Create draft
          </button>
        </div>
      )}
    </>
  );
}

/** A nail set has no count that runs out, so "sold out" is chosen by hand. */
const IN_SHOP = { active: 'Published', 'sold-out': 'Sold out', draft: 'Draft' };
const inShop = ({ status, category, soldOut }: AdminProduct): keyof typeof IN_SHOP =>
  status === 'active' && category === 'sets' && soldOut ? 'sold-out' : status;

type Field =
  | keyof ProductForm
  | 'shortDescription'
  | 'colorFamily'
  | 'finish'
  | 'photo'
  | 'photoAlt'
  | 'inTheBox';

function ProductEditor({
  product,
  options,
  collections,
  onSaved,
}: {
  product: AdminProduct;
  options: ProductOptions;
  collections: Collection[];
  onSaved: () => void;
}) {
  const [photo, ...otherPhotos] = product.images;
  const { save: send, saving } = useSave();
  const [form, setForm] = useState<Record<Field, string>>({
    name: product.name,
    description: product.description,
    price: String(product.price),
    collection: product.collectionSlugs[0] ?? '',
    status: inShop(product),
    slug: product.slug,
    metaTitle: product.metaTitle,
    metaDescription: product.metaDescription,
    colorFamily: product.colorFamily,
    finish: product.finish,
    shortDescription: product.shortDescription,
    photo: photo?.src ?? '',
    photoAlt: photo?.alt ?? '',
    inTheBox: product.details.inTheBox,
  });
  const [prices, setPrices] = useState<Record<string, string>>({}); // only those typed since the last save
  /** What will be saved, so it is what the table shows: a variant at the base price follows it. */
  const priceOf = (variant: Product['variants'][number]) =>
    prices[variant.id] ?? (variant.price === product.price ? form.price : String(variant.price));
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

  const save = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const element = event.currentTarget;
    const parsed = productFormSchema.safeParse({
      ...form,
      status: form.status === 'draft' ? 'draft' : 'active',
      price: form.price.trim() === '' ? undefined : Number(form.price),
    });
    const variantNumbers = product.variants.map((v) => [v.id, Number(priceOf(v))] as const);
    const badPrice = variantNumbers.some(([, n]) => !Number.isInteger(n) || n <= 0);
    setPriceError(badPrice ? 'Every variant needs a whole-rupee price above ₹0' : '');
    if (!parsed.success) {
      setErrors(firstIssues<Field>(parsed.error.issues));
      focusFirstInvalid(undefined, element);
      return;
    }
    if (product.shortDescription && !form.shortDescription.trim()) {
      setErrors({ shortDescription: 'Write a short line' });
      focusFirstInvalid(undefined, element);
      return;
    }
    if (!form.inTheBox.trim()) {
      setErrors({ inTheBox: 'Write what the customer gets' });
      focusFirstInvalid(undefined, element);
      return;
    }
    setErrors({});
    if (badPrice) return;
    const newPhoto = { src: photoAddress(form.photo), alt: form.photoAlt.trim() };
    const photoChanged = newPhoto.src !== (photo?.src ?? '') || newPhoto.alt !== (photo?.alt ?? '');
    let written = '';
    const problems = await send(async () => {
      const saved = await saveAdminProduct(product.slug, {
        ...parsed.data,
        // A new set may leave it empty: the backend then takes the description's first sentence.
        shortDescription: form.shortDescription.trim() || undefined,
        colorFamily: form.colorFamily,
        finish: form.finish,
        ...(product.category === 'sets'
          ? { soldOut: form.status === 'sold-out' }
          : { details: { ...product.details, inTheBox: form.inTheBox.trim() } }),
        variantPrices: Object.fromEntries(
          variantNumbers.filter(([, price]) => price !== parsed.data.price),
        ),
        ...(photoChanged && {
          images: newPhoto.src || newPhoto.alt ? [newPhoto, ...otherPhotos] : otherPhotos,
        }),
      });
      written = saved.shortDescription;
    }, `Saved ${parsed.data.name}`);
    if (problems) {
      const { images, 'images.0.src': src, 'images.0.alt': alt, ...others } = problems;
      focusFirstInvalid(
        () => setErrors({ ...others, photo: src ?? images, photoAlt: alt }),
        element,
      );
      return;
    }
    setPrices({});
    setForm((f) => (f.shortDescription.trim() ? f : { ...f, shortDescription: written }));
    onSaved();
  };

  return (
    <form
      id="product-editor"
      tabIndex={-1}
      noValidate
      onSubmit={(event) => void save(event)}
      aria-labelledby="product-editor-title"
      className={`${card} flex min-w-0 flex-col gap-md focus:outline-none`}
    >
      <h2 id="product-editor-title" className={cardTitle}>
        {product.name}
      </h2>
      <div>
        <label htmlFor="product-name" className="field-label">
          Name
        </label>
        <input {...field('name')} className="field-input" />
        {error('name')}
      </div>
      <div>
        <label htmlFor="product-shortDescription" className="field-label">
          Short line (under the name, and in search results)
        </label>
        <input {...field('shortDescription')} className="field-input" />
        {error('shortDescription')}
      </div>
      <div>
        <label htmlFor="product-description" className="field-label">
          Description
        </label>
        <textarea {...field('description')} rows={4} className="field-input" />
        {error('description')}
      </div>
      {product.category === 'tools' && (
        <div>
          <label htmlFor="product-inTheBox" className="field-label">
            What’s in the box
          </label>
          <input {...field('inTheBox')} className="field-input" />
          {error('inTheBox')}
        </div>
      )}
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
            {collections.map(({ slug, title }) => (
              <option key={slug} value={slug}>
                {title}
              </option>
            ))}
          </select>
          {error('collection')}
        </div>
      </div>
      <div className="grid gap-md sm:grid-cols-2">
        <div>
          <label htmlFor="product-colorFamily" className="field-label">
            Colour
          </label>
          <select {...field('colorFamily')} className="field-input">
            {options.colour.map((value) => (
              <option key={value} value={value}>
                {titleCase(value)}
              </option>
            ))}
          </select>
          {error('colorFamily')}
        </div>
        <div>
          <label htmlFor="product-finish" className="field-label">
            Finish
          </label>
          <select {...field('finish')} className="field-input">
            {options.finish.map((value) => (
              <option key={value} value={value}>
                {titleCase(value)}
              </option>
            ))}
          </select>
          {error('finish')}
        </div>
        <div>
          <PhotoField
            id="product-photo"
            value={form.photo}
            error={errors.photo}
            onChange={(photo) => setForm((f) => ({ ...f, photo }))}
          />
        </div>
        <div>
          <label htmlFor="product-photoAlt" className="field-label">
            What the photo shows
          </label>
          <input {...field('photoAlt')} className="field-input" />
          {error('photoAlt')}
        </div>
      </div>
      <fieldset>
        <legend className="field-label">In the shop</legend>
        <div className="flex flex-wrap gap-xs">
          {(Object.keys(IN_SHOP) as (keyof typeof IN_SHOP)[])
            .filter((value) => value !== 'sold-out' || product.category === 'sets')
            .map((value) => (
              <button
                key={value}
                type="button"
                className="chip"
                aria-pressed={form.status === value}
                onClick={() => setForm((f) => ({ ...f, status: value }))}
              >
                {IN_SHOP[value]}
              </button>
            ))}
        </div>
        {!photo && <p className="field-hint">Add a photo before you put this in the shop.</p>}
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

      <div>
        <h3 className="font-body text-small font-medium text-burgundy">
          Variants ({product.variants.length})
        </h3>
        <ErrorText alert message={priceError} />
        <div className="mt-xs max-h-96 overflow-auto rounded-sm border border-blush-mauve/60">
          <table className="w-full min-w-[28rem]">
            <thead className="sticky top-0 bg-ivory">
              <tr>
                <th className={th}>Variant</th>
                <th className={th}>SKU</th>
                <th className={th}>Price (₹)</th>
                {product.category === 'tools' && <th className={th}>Stock</th>}
                <th className={th}>
                  <span className="sr-only">Delete</span>
                </th>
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
                      value={priceOf(variant)}
                      onChange={(event) =>
                        setPrices((p) => ({ ...p, [variant.id]: event.target.value }))
                      }
                    />
                  </td>
                  {product.category === 'tools' && <td className={td}>{variant.stock}</td>}
                  <td className={td}>
                    {product.variants.length > 1 && (
                      <DeleteButton
                        name={variant.sku}
                        action={() => deleteVariant(variant.id)}
                        onDeleted={onSaved}
                      >
                        {product.name} no longer comes in {formatVariantOptions(variant)}.
                      </DeleteButton>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-xs font-body text-small text-charcoal-muted">
          {product.category === 'sets' ? (
            'Sets are made to order, so they have no stock count. In the size Custom the shopper chooses a size for each finger.'
          ) : (
            <>
              Change stock on the{' '}
              <a className="text-burgundy underline" href="/admin/inventory/">
                Inventory
              </a>{' '}
              page.
            </>
          )}
        </p>
      </div>

      <button type="submit" className="btn btn-primary self-start" disabled={saving}>
        Save changes
      </button>
    </form>
  );
}
