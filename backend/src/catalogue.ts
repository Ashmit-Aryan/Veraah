/** Products and their options, stock, collections, bundles and promo codes: what the admin edits. */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { SET_DETAILS, TOOL_DEFAULTS, TOOL_DETAILS } from '@/data/products';
import { storeConfig } from '@/data/store-config';
import {
  bundlePriceError,
  discountFormSchema,
  keptVariantPrices,
  productFormSchema,
  slugOf,
} from '@/lib/admin';
import { isPhotoAddress, photoAddress } from '@/lib/drive-photo';
import { findProduct, findVariant, needsNailSizes } from '@/lib/product-options';
import { photoAltFor } from '@/lib/seo';
import {
  bundleItemSchema,
  bundleSchema,
  collectionSchema,
  discountSchema,
  MAX_PRODUCT_PHOTOS,
  imageRefSchema,
  lengthSchema,
  LENGTHS,
  PRODUCT_CATEGORIES,
  productSchema,
  shapeSchema,
  SIZE_SETS,
  sizeSetSchema,
  type Bundle,
  type BundleItem,
  type Collection,
  type Discount,
  type Product,
  type SizeSet,
  type Variant,
} from '@/lib/schemas';
import { all, one, run, tx, type Db } from './db.ts';
import { ANSWER_BY_EMAIL, queueEmail } from './email.ts';
import { fieldError, HttpError } from './http.ts';

export type Status = 'active' | 'draft';

/** A product as the admin sees it: the shop's record plus what only the admin needs. */
export interface AdminProduct extends Product {
  status: Status;
}

/* Addresses ---------------------------------------------------------------------------------- */

const LONGEST_ADDRESS = 60;

/**
 * A page's address, made from its name: "Rosé Gold" → "rose-gold", or "rose-gold-2" when that is taken.
 * `fallback` is for a name without English letters or digits.
 */
function addressFor(name: string, fallback: string, taken: (slug: string) => boolean): string {
  let base = slugOf(name);
  if (base.length > LONGEST_ADDRESS) {
    base = base.slice(0, LONGEST_ADDRESS + 1).replace(/-[^-]*$/, ''); // cut between words
    base = base.slice(0, LONGEST_ADDRESS); // one very long word
  }
  base ||= fallback;
  let slug = base;
  for (let n = 2; taken(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}

const newCode = () => randomUUID().slice(0, 6);

/** For the tables that remember no former addresses. `own` is the record's address now, if it has one. */
export const addressIn = (
  db: Db,
  table: 'collections' | 'bundles' | 'posts',
  name: string,
  own?: string,
) =>
  addressFor(
    name,
    own ?? `${table.slice(0, -1)}-${newCode()}`, // "bundle-3fa92c"
    (slug) => slug !== own && one(db, `SELECT 1 FROM ${table} WHERE slug = ?`, slug) !== undefined,
  );

/* Products ----------------------------------------------------------------------------------- */

interface ProductRow {
  id: string;
  slug: string;
  status: Status;
  price: number;
  compare_at_price: number | null;
  published_at: string | null;
  data: string;
}
interface VariantRow {
  id: string;
  product_id: string;
  sku: string;
  shape: Variant['shape'];
  length: Variant['length'];
  size_set: SizeSet;
  price: number;
  compare_at_price: number | null;
  stock: number;
}

/** Product fields with a column (or table) of their own. The rest is kept together in `data`. */
const COLUMNS = [
  'id',
  'slug',
  'price',
  'compareAtPrice',
  'currency',
  'variants',
  'shapes',
  'lengths',
  'sizeSets',
  'status',
  'publishedAt',
] as const;
type ProductData = Omit<AdminProduct, (typeof COLUMNS)[number]>;

const productData = (product: AdminProduct) =>
  JSON.stringify(
    Object.fromEntries(
      Object.entries(product).filter(([key]) => !(COLUMNS as readonly string[]).includes(key)),
    ),
  );

/** The shop writes these now. An admin page opened before that refuses an answer without them, and the
 * owner would think that nothing was saved. Remove them once no such page can be open any more. */
const NO_SEARCH_TEXTS = { metaTitle: '', metaDescription: '' };

export function allProducts(db: Db): AdminProduct[] {
  const variants = Map.groupBy(
    all<VariantRow>(db, 'SELECT * FROM variants ORDER BY position'),
    (row) => row.product_id,
  );
  return all<ProductRow>(db, 'SELECT * FROM products ORDER BY position').map((row) => {
    const made = variants.get(row.id) ?? [];
    const data = JSON.parse(row.data) as ProductData;
    return {
      ...data,
      id: row.id,
      slug: row.slug,
      price: row.price,
      compareAtPrice: row.compare_at_price ?? undefined,
      currency: 'INR',
      // What the variants come in, so adding or deleting one can't leave these behind.
      shapes: [...new Set(made.map((v) => v.shape))],
      lengths: [...new Set(made.map((v) => v.length))],
      sizeSets: [...new Set(made.map((v) => v.size_set))],
      variants: made.map((v) => ({
        id: v.id,
        sku: v.sku,
        shape: v.shape,
        length: v.length,
        sizeSet: v.size_set,
        price: v.price,
        compareAtPrice: v.compare_at_price ?? undefined,
        stock: data.category !== 'sets' ? v.stock : data.soldOut ? 0 : MADE_TO_ORDER_STOCK,
      })),
      status: row.status,
      publishedAt: row.published_at ?? undefined,
      ...NO_SEARCH_TEXTS,
    };
  });
}

/** What the shop is told is left of a nail set. They are made to order: it is never the limit. */
const MADE_TO_ORDER_STOCK = 1000;

/** What is on sale. */
export const shopProducts = (db: Db) => allProducts(db).filter((p) => p.status === 'active');

/** Also by an address it had before: another admin page may have changed its name meanwhile. */
function productBySlug(db: Db, slug: string): AdminProduct {
  const product = findProduct(allProducts(db), slug);
  if (!product) throw new HttpError(404, 'No such product.');
  return product;
}

export function insertProduct(
  db: Db,
  product: AdminProduct,
  position: number,
  now = new Date(),
): void {
  const { id, variants } = product;
  run(
    db,
    `INSERT INTO products (id, slug, position, status, price, compare_at_price, published_at, data)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    product.slug,
    position,
    product.status,
    product.price,
    product.compareAtPrice ?? null,
    product.status === 'active' ? now.toISOString() : null,
    productData(product),
  );
  variants.forEach((v) => insertVariant(db, id, v));
}

/** Goes after the product's other variants. */
const insertVariant = (db: Db, productId: string, v: Variant) =>
  run(
    db,
    `INSERT INTO variants (id, product_id, position, sku, shape, length, size_set, price, compare_at_price, stock)
     VALUES (?, ?, (SELECT coalesce(max(position), 0) + 1 FROM variants WHERE product_id = ?), ?, ?, ?, ?, ?, ?, ?)`,
    v.id,
    productId,
    productId,
    v.sku,
    v.shape,
    v.length,
    v.sizeSet,
    v.price,
    v.compareAtPrice ?? null,
    v.stock,
  );

const newProductSchema = z.object({
  category: z.enum(PRODUCT_CATEGORIES).default('sets'),
  /** Left out: the first two shapes of the list. */
  shapes: z.array(shapeSchema).min(1, 'Choose a shape').optional(),
  lengths: z
    .array(lengthSchema)
    .min(1, 'Choose a length')
    .default([...LENGTHS.slice(0, 2)]),
});

/** A variant's id and SKU, from the product's id ("set-…" or "tool-…") and what it comes in. */
const variantOf = (id: string, options: Pick<Variant, 'shape' | 'length' | 'sizeSet'>) => {
  const { shape, length, sizeSet } = options;
  const size = sizeSet === '24-Nail Full Set' ? '24' : sizeSet;
  return {
    ...options,
    id: `${id}:${shape}:${length}:${sizeSet}`,
    sku: (id.startsWith('tool-')
      ? `VRH-${id.slice(5)}`
      : `VRH-${id.slice(4)}-${shape}-${length}-${size}`
    ).toUpperCase(),
  };
};

/** An empty nail set or tool to fill in. It stays a draft, out of the shop, until the admin makes it active. */
export function createProduct(db: Db, input: unknown): AdminProduct {
  const { category, shapes, lengths } = newProductSchema.parse(input ?? {});
  const kind = category === 'tools' ? 'tool' : 'set';
  return tx(db, () => {
    const products = allProducts(db);
    let n = 1;
    while (findProduct(products, `new-${kind}-${n}`)) n += 1;
    const code = newCode();
    const id = `${kind}-${code}`; // the slug follows the name; this never changes
    const price = kind === 'tool' ? 199 : 1499;
    const { colour, finish, shape: known } = allOptions(db);
    if (shapes) checkShapes(db, shapes, 'shapes');
    const product: AdminProduct = {
      id,
      slug: `new-${kind}-${n}`,
      name: `Untitled ${kind}`,
      category,
      collectionSlugs: [],
      shortDescription: '',
      description: '',
      price,
      currency: 'INR',
      colorFamily: colour.find((name) => name === 'assorted') ?? colour[0]!,
      finish: finish[0]!,
      shapes: [...new Set(shapes ?? known.slice(0, 2))],
      lengths: [...new Set(lengths)],
      sizeSets: [...SIZE_SETS],
      images: [],
      tags: ['new'],
      // What is in the box and how to apply it is the same for every set so far.
      details: products.find((p) => p.category === 'sets')?.details ?? SET_DETAILS,
      variants: [],
      status: 'draft',
      ...NO_SEARCH_TEXTS,
    };
    if (kind === 'tool') {
      Object.assign(product, TOOL_DEFAULTS, {
        eyebrow: 'Tools',
        colorFamily: product.colorFamily, // the owner may have deleted the usual ones
        finish: product.finish,
        details: TOOL_DETAILS,
      });
    }
    product.variants = product.shapes.flatMap((shape) =>
      product.lengths.flatMap((length) =>
        product.sizeSets.map((sizeSet) => ({
          ...variantOf(id, { shape, length, sizeSet }),
          price,
          stock: 0,
        })),
      ),
    );
    insertProduct(db, product, nextPosition(db, 'products'));
    return product;
  });
}

const nextPosition = (db: Db, table: 'products' | 'collections' | 'bundles' | 'discounts') =>
  one<{ next: number }>(db, `SELECT coalesce(max(position), 0) + 1 AS next FROM ${table}`)!.next;

/** A picture from the shop itself or from Google Drive: the pages refuse to load any other. What it
 * shows may be left empty: the shop then writes it. */
export const photoSchema = imageRefSchema.extend({
  src: z
    .string()
    .transform(photoAddress)
    .refine(isPhotoAddress, 'Upload a photo, or paste the Google Drive link of one'),
  alt: z.string().trim().default(''),
});

/** What a photo shows: the owner's own words, or else what the shop writes. `written` is what it wrote
 * for the name before: that follows the new name. */
export const altOr = (alt: string, written: string | undefined, now: string) =>
  alt && alt !== written ? alt : now;

/** The product editor's fields, plus the ones a new set needs before it can go on sale. */
const productInputSchema = productFormSchema.extend({
  /** Prices of the variants that cost something other than `price`. Left out: they keep theirs. */
  variantPrices: z.record(z.string(), z.number().int().positive()).optional(),
  /** The crossed-out "was" price; null removes it. */
  compareAtPrice: z.number().int().positive().nullable().optional(),
  images: z
    .array(photoSchema)
    .max(MAX_PRODUCT_PHOTOS, `A product can have at most ${MAX_PRODUCT_PHOTOS} photos`)
    .optional(),
  ...productSchema
    .pick({
      eyebrow: true,
      shortDescription: true,
      colorFamily: true,
      finish: true,
      tags: true,
      details: true,
      soldOut: true,
    })
    .partial().shape,
});

/** Home and the sizing guide find the kit by this address, so it never changes. */
const SIZING_KIT = 'sizing-kit';

export function updateProduct(
  db: Db,
  slug: string,
  input: unknown,
  now = new Date(),
): AdminProduct {
  const { variantPrices, compareAtPrice, collection, ...form } = productInputSchema.parse(input);
  return tx(db, () => {
    const before = productBySlug(db, slug);
    const rest = allProducts(db).filter((p) => p.id !== before.id);
    const address =
      before.publishedAt || before.slug === SIZING_KIT
        ? before.slug
        : addressFor(
            form.name,
            before.id,
            (s) => (s === SIZING_KIT && before.category !== 'tools') || !!findProduct(rest, s),
          );
    const unknown = Object.keys(variantPrices ?? {}).find(
      (id) => !before.variants.some((v) => v.id === id),
    );
    if (unknown) throw fieldError('variantPrices', `${unknown} is not part of this product`);
    // Someone may have deleted these while the editor was open.
    const { colour, finish } = allOptions(db);
    if (form.colorFamily !== undefined && !colour.includes(form.colorFamily)) {
      throw fieldError('colorFamily', 'This colour was deleted. Choose another');
    }
    if (form.finish !== undefined && !finish.includes(form.finish)) {
      throw fieldError('finish', 'This finish was deleted. Choose another');
    }
    if (collection !== '' && !allCollections(db).some((c) => c.slug === collection)) {
      throw fieldError('collection', 'This collection was deleted. Choose another');
    }

    // The same rule as the editor: a variant follows the base price unless it was priced apart.
    const apart =
      variantPrices ??
      keptVariantPrices(
        before.variants.map((v) => [v.id, v.price] as const),
        before.price,
        form.price,
      );
    const was =
      compareAtPrice === undefined ? before.compareAtPrice : (compareAtPrice ?? undefined);
    const wasFor = (price: number) => (was !== undefined && was > price ? was : undefined);

    const [primary, ...others] = before.collectionSlugs;
    const collectionSlugs =
      collection === ''
        ? []
        : collection === primary
          ? before.collectionSlugs
          : [collection, ...others.filter((c) => c !== collection)];

    const product: AdminProduct = {
      ...before,
      ...form,
      slug: address,
      // Also a draft's: the lookbook and the Journal may already name it.
      formerSlugs: [...new Set([...(before.formerSlugs ?? []), before.slug])].filter(
        (s) => s !== address,
      ),
      publishedAt: before.publishedAt ?? (form.status === 'active' ? now.toISOString() : undefined),
      updatedAt: now.toISOString(),
      shortDescription:
        form.shortDescription ??
        (before.shortDescription || form.description.split(/(?<=[.!?])\s/)[0]!),
      collectionSlugs,
      images: (form.images ?? before.images).map(({ src, alt }) => ({
        src,
        alt: altOr(alt, photoAltFor(before), photoAltFor({ ...before, ...form })),
      })),
      compareAtPrice: wasFor(form.price),
      variants: before.variants.map((v) => {
        const price = apart[v.id] ?? form.price;
        return { ...v, price, compareAtPrice: wasFor(price) };
      }),
    };
    if (product.status === 'active') {
      if (product.images.length === 0) {
        throw fieldError('images', 'Add a photo before putting it on sale');
      }
      productSchema.parse(product); // the shop refuses a product that doesn't fit
    }

    run(
      db,
      `UPDATE products SET slug = ?, status = ?, price = ?, compare_at_price = ?, published_at = ?,
         data = ? WHERE id = ?`,
      product.slug,
      product.status,
      product.price,
      product.compareAtPrice ?? null,
      product.publishedAt ?? null,
      productData(product),
      product.id,
    );
    for (const v of product.variants) {
      run(
        db,
        'UPDATE variants SET price = ?, compare_at_price = ? WHERE id = ?',
        v.price,
        v.compareAtPrice ?? null,
        v.id,
      );
      tellWaiting(db, v.id); // it may have been restocked while it was off sale
    }
    return productBySlug(db, product.slug);
  });
}

/** Refuses to delete what a bundle, on sale or not, still holds. `id` is a product's or a variant's. */
function checkNotInBundle(db: Db, id: string): void {
  const bundles = all<{ name: string }>(
    db,
    `SELECT DISTINCT json_extract(b.data, '$.name') AS name FROM bundles b
     JOIN bundle_items i ON i.bundle_slug = b.slug JOIN variants v ON v.id = i.variant_id
     WHERE v.id = ? OR v.product_id = ?`,
    id,
    id,
  );
  if (bundles.length === 0) return;
  const names = bundles.map((b) => b.name).join(', ');
  throw new HttpError(409, `It is in a bundle: ${names}. Change or delete that bundle first.`);
}

/** Its variants, reviews and "tell me when it's back" sign-ups go too. Orders keep their own copy. */
export function deleteProduct(db: Db, slug: string) {
  return tx(db, () => {
    const { id } = productBySlug(db, slug);
    checkNotInBundle(db, id);
    run(db, 'DELETE FROM products WHERE id = ?', id);
    return { ok: true };
  });
}

/* Variants ----------------------------------------------------------------------------------- */

const stockCount = z
  .number({ error: 'Enter a count' })
  .int('Whole numbers only')
  .nonnegative('Enter 0 or more')
  .max(100_000);

const variantInputSchema = z.object({
  shape: shapeSchema,
  length: lengthSchema,
  sizeSet: sizeSetSchema,
  price: productFormSchema.shape.price,
});

export function addVariant(db: Db, slug: string, input: unknown): Variant {
  const { price, ...options } = variantInputSchema.parse(input);
  return tx(db, () => {
    checkShapes(db, [options.shape], 'shape');
    const product = productBySlug(db, slug);
    if (product.category !== 'sets') throw new HttpError(400, 'Only nail sets have variants.');
    if (findVariant(product, options)) {
      throw fieldError('sizeSet', 'This set already comes in that shape, length and size', 409);
    }
    const was = product.compareAtPrice;
    const variant: Variant = {
      ...variantOf(product.id, options),
      price,
      compareAtPrice: was !== undefined && was > price ? was : undefined,
      stock: 0, // sets have no count
    };
    insertVariant(db, product.id, variant);
    return variant;
  });
}

export function deleteVariant(db: Db, variantId: string) {
  return tx(db, () => {
    const product = allProducts(db).find((p) => p.variants.some((v) => v.id === variantId));
    if (!product) throw new HttpError(404, 'No such variant.');
    if (product.variants.length === 1) {
      throw new HttpError(409, 'This is the last variant. Delete the whole product instead.');
    }
    checkNotInBundle(db, variantId);
    run(db, 'DELETE FROM variants WHERE id = ?', variantId);
    return { ok: true };
  });
}

/* Colours, finishes and shapes --------------------------------------------------------------- */

const optionKindSchema = z.enum(['colour', 'finish', 'shape']);
type OptionKind = z.infer<typeof optionKindSchema>;

export function allOptions(db: Db): Record<OptionKind, string[]> {
  const rows = all<{ kind: string; name: string }>(db, 'SELECT * FROM options ORDER BY id');
  const names = (kind: string) => rows.filter((o) => o.kind === kind).map((o) => o.name);
  return { colour: names('colour'), finish: names('finish'), shape: names('shape') };
}

/** Someone may have deleted a shape while a form with it was open. */
function checkShapes(db: Db, shapes: string[], field: string) {
  const known = allOptions(db).shape;
  if (shapes.some((shape) => !known.includes(shape))) {
    throw fieldError(field, 'This shape was deleted. Choose another');
  }
}

const usesOption = (product: Product, kind: OptionKind, name: string) =>
  kind === 'colour'
    ? product.colorFamily === name
    : kind === 'finish'
      ? product.finish === name
      : product.shapes.includes(name) || product.variants.some((v) => v.shape === name);

/** Saved the way web addresses are written ("Mint Green" → "mint-green"), as the shop's filters use it. */
export function addOption(db: Db, kindInput: string, input: unknown) {
  const kind = optionKindSchema.parse(kindInput);
  const name = slugOf(z.object({ name: z.string().max(30, 'Keep it short') }).parse(input).name);
  if (name.length < 2) throw fieldError('name', 'Enter a name in English letters');
  return tx(db, () => {
    if (allOptions(db)[kind].includes(name)) {
      throw fieldError('name', `This ${kind} is already there`, 409);
    }
    run(db, 'INSERT INTO options (kind, name) VALUES (?, ?)', kind, name);
    return allOptions(db);
  });
}

export function deleteOption(db: Db, kindInput: string, name: string) {
  const kind = optionKindSchema.parse(kindInput);
  return tx(db, () => {
    const names = allOptions(db)[kind];
    if (!names.includes(name)) throw new HttpError(404, `No such ${kind}.`);
    const users = allProducts(db).filter((p) => usesOption(p, kind, name));
    if (users.length > 0) {
      const list = users.map((p) => p.name).join(', ');
      throw new HttpError(409, `Still used by: ${list}. Give them another ${kind} first.`);
    }
    if (names.length === 1) throw new HttpError(409, `Keep at least one ${kind}.`);
    run(db, 'DELETE FROM options WHERE kind = ? AND name = ?', kind, name);
    return allOptions(db);
  });
}

/* Stock -------------------------------------------------------------------------------------- */

const MADE_TO_ORDER = "json_extract(p.data, '$.category') = 'sets'";
const SOLD_OUT = "coalesce(json_extract(p.data, '$.soldOut'), 0)";
/** Whether a variant (v) of a product (p) can be bought. */
const AVAILABLE = `CASE WHEN ${MADE_TO_ORDER} THEN NOT ${SOLD_OUT} ELSE v.stock > 0 END`;

/** Null when it is counted; otherwise whether it can be ordered. */
function madeToOrder(db: Db, variantId: string): { open: boolean } | null {
  const row = one<{ open: number }>(
    db,
    `SELECT NOT ${SOLD_OUT} AS open FROM variants v JOIN products p ON p.id = v.product_id
     WHERE v.id = ? AND ${MADE_TO_ORDER}`,
    variantId,
  );
  return row ? { open: row.open === 1 } : null;
}

/** Take units off the shelf. False, and nothing taken, when fewer are left or it is sold out. */
export const takeStock = (db: Db, variantId: string, qty: number): boolean =>
  madeToOrder(db, variantId)?.open ??
  run(
    db,
    'UPDATE variants SET stock = stock - ? WHERE id = ? AND stock >= ?',
    qty,
    variantId,
    qty,
  ) === 1;

export function returnStock(db: Db, variantId: string, qty: number): void {
  if (madeToOrder(db, variantId)) return;
  run(db, 'UPDATE variants SET stock = stock + ? WHERE id = ?', qty, variantId);
  tellWaiting(db, variantId);
}

/** Email everyone who asked to hear when a sold-out variant is back, once. */
function tellWaiting(db: Db, variantId: string): void {
  const back = one<{ slug: string; data: string }>(
    db,
    `SELECT p.slug, p.data FROM variants v JOIN products p ON p.id = v.product_id
     WHERE v.id = ? AND ${AVAILABLE} AND p.status = 'active'`,
    variantId,
  );
  if (!back) return;
  const { name } = JSON.parse(back.data) as ProductData;
  const waiting = all<{ email: string; phone: string | null }>(
    db,
    'DELETE FROM stock_alerts WHERE variant_id = ? RETURNING email, phone',
    variantId,
  );
  for (const { email, phone } of waiting) {
    queueEmail(
      db,
      email,
      `${name} is back in stock`,
      [
        `You asked us to tell you when ${name} was back. It is, in the size you wanted.`,
        { link: `/products/${back.slug}/` },
        ANSWER_BY_EMAIL,
      ],
      phone ?? undefined,
    );
  }
}

const stockInputSchema = z.object({
  stock: stockCount,
  /** The count the admin was looking at. If a sale has changed it since, nothing is saved. */
  from: z.number().int().optional(),
});

export function setStock(db: Db, variantId: string, input: unknown, now = new Date()): Variant {
  const { stock, from } = stockInputSchema.parse(input);
  return tx(db, () => {
    const product = allProducts(db).find((p) => p.variants.some((v) => v.id === variantId));
    const variant = product?.variants.find((v) => v.id === variantId);
    if (!product || !variant) throw new HttpError(404, 'No such variant.');
    if (product.category === 'sets') {
      throw new HttpError(409, `${product.name} is made to order, so it has no count.`);
    }
    if (from !== undefined && from !== variant.stock) {
      throw new HttpError(409, `The count is now ${variant.stock}. Check it and save again.`, {
        code: 'stock-changed',
        stock: variant.stock,
      });
    }
    if (stock !== variant.stock) {
      run(db, 'UPDATE variants SET stock = ? WHERE id = ?', stock, variantId);
      run(
        db,
        'INSERT INTO stock_log (at, variant_id, label, from_stock, to_stock) VALUES (?, ?, ?, ?, ?)',
        now.toISOString(),
        variantId,
        `${product.name} · ${variant.sku}`,
        variant.stock,
        stock,
      );
      tellWaiting(db, variantId);
    }
    return { ...variant, stock };
  });
}

export const stockLog = (db: Db) =>
  all<{ at: string; variantId: string; label: string; from: number; to: number }>(
    db,
    `SELECT at, variant_id AS variantId, label, from_stock AS "from", to_stock AS "to"
     FROM stock_log ORDER BY id DESC LIMIT 100`,
  );

/** What will soon be sold out, emptiest first. */
export const lowStock = (db: Db) =>
  all<{ variantId: string; sku: string; name: string; productSlug: string; stock: number }>(
    db,
    `SELECT v.id AS variantId, v.sku, json_extract(p.data, '$.name') AS name, p.slug AS productSlug, v.stock
     FROM variants v JOIN products p ON p.id = v.product_id
     WHERE p.status = 'active' AND NOT ${MADE_TO_ORDER} AND v.stock <= ? ORDER BY v.stock, p.position, v.position`,
    storeConfig.admin.lowStockThreshold,
  );

export function addStockAlert(
  db: Db,
  variantId: string,
  email: string,
  phone?: string,
  now = new Date(),
): void {
  if (!one(db, 'SELECT 1 FROM variants WHERE id = ?', variantId)) {
    throw new HttpError(404, 'That set is no longer available.');
  }
  run(
    db,
    // Asked again: a number typed now counts, and leaving it empty takes none away.
    `INSERT INTO stock_alerts (variant_id, email, created_at, phone) VALUES (?, ?, ?, ?)
     ON CONFLICT DO UPDATE SET phone = coalesce(excluded.phone, phone)`,
    variantId,
    email.toLowerCase(),
    now.toISOString(),
    phone ?? null,
  );
}

/* Collections -------------------------------------------------------------------------------- */

/** Numbered as they are listed, so deleting one leaves no gap. */
export const allCollections = (db: Db) =>
  all<{ data: string }>(db, 'SELECT data FROM collections ORDER BY position').map(
    (row, i): Collection => ({ ...(JSON.parse(row.data) as Collection), index: i + 1 }),
  );

const collectionInputSchema = collectionSchema
  .pick({ title: true, mood: true, description: true, story: true, image: true })
  .extend({
    title: z.string().trim().min(2, 'Enter a name').max(60, 'Keep it to 60 characters'),
    mood: z.string().trim().min(2, 'Enter a few words').max(60, 'Keep it to 60 characters'),
    description: z.string().trim().min(10, 'Write at least a sentence').max(300),
    story: z.string().trim().min(10, 'Write at least a sentence').max(1500),
    image: photoSchema,
  });

const collectionBySlug = (db: Db, slug: string) => {
  const found = allCollections(db).find((c) => c.slug === slug);
  if (!found) throw new HttpError(404, 'No such collection.');
  return found;
};

const collectionAlt = (title: string) => `${title} press-on nails`;
const readCollection = (input: unknown, before?: Collection) => {
  const { image, ...collection } = collectionInputSchema.parse(input);
  const written = before && collectionAlt(before.title);
  const alt = altOr(image.alt, written, collectionAlt(collection.title));
  return { ...collection, image: { ...image, alt } };
};

export function createCollection(db: Db, input: unknown, now = new Date()): Collection {
  const collection = readCollection(input);
  return tx(db, () => {
    const slug = addressIn(db, 'collections', collection.title);
    run(
      db,
      'INSERT INTO collections (slug, position, data) VALUES (?, ?, ?)',
      slug,
      nextPosition(db, 'collections'),
      JSON.stringify({ ...collection, slug, updatedAt: now.toISOString() }),
    );
    return collectionBySlug(db, slug);
  });
}

/** Its address stays, also under a new name: it is in the shop from the start. */
export function updateCollection(
  db: Db,
  slug: string,
  input: unknown,
  now = new Date(),
): Collection {
  return tx(db, () => {
    const before = collectionBySlug(db, slug);
    const data = { ...before, ...readCollection(input, before), updatedAt: now.toISOString() };
    run(db, 'UPDATE collections SET data = ? WHERE slug = ?', JSON.stringify(data), slug);
    return collectionBySlug(db, slug);
  });
}

/** Its products stay on sale, without it. */
export function deleteCollection(db: Db, slug: string) {
  return tx(db, () => {
    collectionBySlug(db, slug);
    run(db, 'DELETE FROM collections WHERE slug = ?', slug);
    for (const product of allProducts(db).filter((p) => p.collectionSlugs.includes(slug))) {
      const collectionSlugs = product.collectionSlugs.filter((c) => c !== slug);
      const data = productData({ ...product, collectionSlugs });
      run(db, 'UPDATE products SET data = ? WHERE id = ?', data, product.id);
    }
    return { ok: true };
  });
}

/* Bundles ------------------------------------------------------------------------------------ */

export interface AdminBundle extends Bundle {
  status: Status;
  /** When it was first on sale. From then on its address stays. */
  publishedAt?: string;
}

/** What `bundles.data` holds. `contents` is only there when the admin wrote their own list. */
interface BundleData {
  name: string;
  description: string;
  image: Bundle['image'];
  contents?: string[];
  updatedAt?: string;
}

interface Part {
  product: AdminProduct;
  variant: Variant;
  qty: number;
}

const contentsOf = (parts: Part[]) =>
  parts.map(({ product, variant, qty }) => {
    const what =
      product.category === 'sets'
        ? `${product.name}, ${variant.sizeSet === '24-Nail Full Set' ? '24-nail full set' : `size ${variant.sizeSet}`}`
        : product.name;
    return qty > 1 ? `${what} × ${qty}` : what;
  });

const worthOf = (parts: Part[]) => parts.reduce((sum, p) => sum + p.variant.price * p.qty, 0);

function bundlesWithParts(db: Db): { bundle: AdminBundle; parts: Part[] }[] {
  const byVariant = new Map(
    allProducts(db).flatMap((product) =>
      product.variants.map((variant) => [variant.id, { product, variant }] as const),
    ),
  );
  const items = Map.groupBy(
    all<{ bundle_slug: string; variant_id: string; qty: number }>(
      db,
      'SELECT * FROM bundle_items ORDER BY position',
    ),
    (row) => row.bundle_slug,
  );
  return all<{
    slug: string;
    status: Status;
    price: number;
    published_at: string | null;
    data: string;
  }>(db, 'SELECT * FROM bundles ORDER BY position').map((row) => {
    const { slug, status, price, data } = row;
    const parts = (items.get(slug) ?? []).map((i) => ({
      ...byVariant.get(i.variant_id)!,
      qty: i.qty,
    }));
    const { contents, ...rest } = JSON.parse(data) as BundleData;
    const worth = worthOf(parts); // from today's prices, so it can't go stale
    return {
      parts,
      bundle: {
        ...rest,
        slug,
        status,
        publishedAt: row.published_at ?? undefined,
        price,
        compareAtPrice: worth > price ? worth : undefined,
        savings: Math.max(0, worth - price),
        contents: contents ?? contentsOf(parts),
        items: parts.map(({ product, variant, qty }) => ({
          productSlug: product.slug,
          shape: variant.shape,
          length: variant.length,
          sizeSet: variant.sizeSet,
          qty,
        })),
      },
    };
  });
}

export const allBundles = (db: Db): AdminBundle[] => bundlesWithParts(db).map((b) => b.bundle);

/** Bundles on sale. Held back: one with a part that isn't, and one that costs no less than its parts. */
export const shopBundlesWithParts = (db: Db) =>
  bundlesWithParts(db).filter(
    ({ bundle, parts }) =>
      bundle.status === 'active' &&
      bundle.savings > 0 &&
      parts.every((p) => p.product.status === 'active'),
  );
export const shopBundles = (db: Db) => shopBundlesWithParts(db).map((b) => b.bundle);

export function insertBundle(
  db: Db,
  bundle: { slug: string; status: Status; price: number; data: BundleData },
  items: BundleItem[],
  position: number,
  now = new Date(),
): void {
  run(
    db,
    'INSERT INTO bundles (slug, position, status, price, published_at, data) VALUES (?, ?, ?, ?, ?, ?)',
    bundle.slug,
    position,
    bundle.status,
    bundle.price,
    bundle.status === 'active' ? now.toISOString() : null,
    JSON.stringify(bundle.data),
  );
  insertBundleItems(db, bundle.slug, partsFor(db, items));
}

function insertBundleItems(db: Db, slug: string, parts: Part[]): void {
  parts.forEach(({ variant, qty }, i) =>
    run(
      db,
      'INSERT INTO bundle_items (bundle_slug, variant_id, position, qty) VALUES (?, ?, ?, ?)',
      slug,
      variant.id,
      i,
      qty,
    ),
  );
}

function partsFor(db: Db, items: BundleItem[]): Part[] {
  const products = allProducts(db);
  const parts = items.map((item, i) => {
    const product = products.find((p) => p.slug === item.productSlug);
    const variant = product && findVariant(product, item);
    if (!product || !variant) {
      throw fieldError(`items.${i}`, `${item.productSlug} doesn’t come in that shape and size`);
    }
    // Nobody could type their sizes: a bundle goes into the bag with one click.
    if (needsNailSizes(product, variant)) {
      throw fieldError(`items.${i}`, `Choose XS to L for ${product.name}, not Custom`);
    }
    return { product, variant, qty: item.qty };
  });
  if (new Set(parts.map((p) => p.variant.id)).size !== parts.length) {
    throw fieldError('items', 'The same item is listed twice; raise its quantity instead');
  }
  return parts;
}

const bundleInputSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name').max(80),
  description: z.string().trim().min(10, 'Write at least a sentence').max(1000),
  price: z.number({ error: 'Enter a price' }),
  image: photoSchema.optional(),
  /** The list shown on the page. Left out, it is written from the items. */
  contents: bundleSchema.shape.contents.optional(),
  items: z.array(bundleItemSchema).min(2, 'Choose at least two items').max(12),
  status: z.enum(['active', 'draft']).default('draft'),
});

/** The checks every saved bundle passes, whether it is new, edited or only re-priced. */
function checkBundle(price: number, status: Status, parts: Part[]): void {
  const problem = bundlePriceError(price, worthOf(parts));
  if (problem) throw fieldError('price', problem);
  const draft = status === 'active' && parts.find((p) => p.product.status !== 'active');
  if (draft) throw fieldError('status', `${draft.product.name} isn’t on sale yet`);
}

const bundleBySlug = (db: Db, slug: string) => {
  const found = bundlesWithParts(db).find((b) => b.bundle.slug === slug);
  if (!found) throw new HttpError(404, 'No such bundle.');
  return found;
};

const FIRST_ON_SALE =
  "published_at = CASE WHEN ? = 'active' THEN coalesce(published_at, ?) ELSE published_at END";

const bundleImage = (image: Bundle['image'], name: string) => ({
  ...image,
  alt: image.alt || `${name}: press-on nail bundle`,
});

export function createBundle(db: Db, input: unknown, now = new Date()): AdminBundle {
  const { status, price, items, image, ...text } = bundleInputSchema.parse(input);
  return tx(db, () => {
    const slug = addressIn(db, 'bundles', text.name);
    const parts = partsFor(db, items);
    checkBundle(price, status, parts);
    const picture = image ?? parts.find((p) => p.product.images[0])?.product.images[0];
    if (!picture) throw fieldError('image', 'Add a photo');
    const data = {
      ...text,
      image: bundleImage(picture, text.name),
      updatedAt: now.toISOString(),
    };
    insertBundle(db, { slug, status, price, data }, items, nextPosition(db, 'bundles'), now);
    return bundleBySlug(db, slug).bundle;
  });
}

/** Replace a bundle's details. Once it was on sale its address stays: bags and links point at it. */
export function updateBundle(db: Db, slug: string, input: unknown, now = new Date()): AdminBundle {
  const { status, price, items, image, ...text } = bundleInputSchema.parse(input);
  return tx(db, () => {
    const { bundle } = bundleBySlug(db, slug);
    const address = bundle.publishedAt ? slug : addressIn(db, 'bundles', text.name, slug);
    const parts = partsFor(db, items);
    checkBundle(price, status, parts);
    const data = {
      ...text,
      image: bundleImage(image ?? bundle.image, text.name),
      updatedAt: now.toISOString(),
    } satisfies BundleData;
    run(db, 'DELETE FROM bundle_items WHERE bundle_slug = ?', slug); // before the address they name
    run(
      db,
      `UPDATE bundles SET slug = ?, status = ?, price = ?, data = ?, ${FIRST_ON_SALE} WHERE slug = ?`,
      address,
      status,
      price,
      JSON.stringify(data),
      status,
      now.toISOString(),
      slug,
    );
    insertBundleItems(db, address, parts);
    return bundleBySlug(db, address).bundle;
  });
}

const bundlePatchSchema = bundleInputSchema
  .pick({ price: true })
  .partial()
  .extend({ status: z.enum(['active', 'draft']).optional() });

/** Change only the price, or put a bundle on or off sale. */
export function patchBundle(db: Db, slug: string, input: unknown, now = new Date()): AdminBundle {
  const patch = bundlePatchSchema.parse(input);
  return tx(db, () => {
    const { bundle, parts } = bundleBySlug(db, slug);
    const { price, status } = { ...bundle, ...patch };
    // Taking a bundle off sale must always work, even when a price cut made it poor value.
    if (patch.price !== undefined || status === 'active') checkBundle(price, status, parts);
    run(
      db,
      `UPDATE bundles SET price = ?, status = ?, data = json_set(data, '$.updatedAt', ?), ${FIRST_ON_SALE}
       WHERE slug = ?`,
      price,
      status,
      now.toISOString(),
      status,
      now.toISOString(),
      slug,
    );
    return bundleBySlug(db, slug).bundle;
  });
}

export function deleteBundle(db: Db, slug: string) {
  if (run(db, 'DELETE FROM bundles WHERE slug = ?', slug) === 0) {
    throw new HttpError(404, 'No such bundle.');
  }
  return { ok: true };
}

/* Promo codes -------------------------------------------------------------------------------- */

export const allDiscounts = (db: Db) =>
  all<{ data: string }>(db, 'SELECT data FROM discounts ORDER BY position DESC').map(
    (row) => JSON.parse(row.data) as Discount,
  );

export function insertDiscount(db: Db, discount: Discount): void {
  run(
    db,
    'INSERT INTO discounts (code, position, data) VALUES (?, ?, ?)',
    discount.code,
    nextPosition(db, 'discounts'),
    JSON.stringify(discount),
  );
}

export function createDiscount(db: Db, input: unknown): Discount {
  const discount = discountFormSchema.parse(input);
  return tx(db, () => {
    if (one(db, 'SELECT 1 FROM discounts WHERE code = ?', discount.code)) {
      throw fieldError('code', 'This code already exists', 409);
    }
    insertDiscount(db, discount);
    return discount;
  });
}

export function patchDiscount(db: Db, code: string, input: unknown): Discount {
  const { status } = z.object({ status: discountSchema.shape.status.unwrap() }).parse(input);
  return tx(db, () => {
    const discount = allDiscounts(db).find((d) => d.code === code.toUpperCase());
    if (!discount) throw new HttpError(404, 'No such code.');
    const next = { ...discount, status };
    run(db, 'UPDATE discounts SET data = ? WHERE code = ?', JSON.stringify(next), discount.code);
    return next;
  });
}

/** Bags that use it go back to the full price; orders placed with it keep their discount. */
export function deleteDiscount(db: Db, code: string) {
  if (run(db, 'DELETE FROM discounts WHERE code = ?', code.toUpperCase()) === 0) {
    throw new HttpError(404, 'No such code.');
  }
  return { ok: true };
}
