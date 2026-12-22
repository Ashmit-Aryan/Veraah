/** Catalogue services: products, collections and bundles, read from the backend. */
import { z } from 'zod';
import { findVariant } from '@/lib/product-options';
import {
  bundleSchema,
  collectionSchema,
  productSchema,
  type Bundle,
  type CartItem,
  type Collection,
  type CollectionSlug,
  type Product,
  type Variant,
} from '@/lib/schemas';
import { request, requestOrNull } from './http';

export interface ProductQuery {
  collection?: CollectionSlug;
  category?: Product['category'];
  /** Products carrying every listed tag. */
  tags?: Product['tags'];
  limit?: number;
}

export async function getProducts(query: ProductQuery = {}): Promise<Product[]> {
  const { collection, category, tags = [], limit } = query;
  const products = await request('products', z.array(productSchema));
  const matches = products.filter(
    (product) =>
      (!collection || product.collectionSlugs.includes(collection)) &&
      (!category || product.category === category) &&
      tags.every((tag) => product.tags.includes(tag)),
  );
  return limit === undefined ? matches : matches.slice(0, limit);
}

export async function getCollections(): Promise<Collection[]> {
  return request('collections', z.array(collectionSchema));
}

export async function getProduct(slug: string): Promise<Product | null> {
  return requestOrNull(`products/${encodeURIComponent(slug)}`, productSchema);
}

export async function getCollection(slug: string): Promise<Collection | null> {
  return requestOrNull(`collections/${encodeURIComponent(slug)}`, collectionSchema);
}

/** Same-collection sets first, then bestsellers; never the product itself. */
export async function getRelatedProducts(slug: string, limit = 4): Promise<Product[]> {
  const products = await getProducts();
  const current = products.find((product) => product.slug === slug);
  const sets = products.filter((product) => product.category === 'sets' && product.slug !== slug);
  const shared = (product: Product) =>
    product.collectionSlugs.some((c) => current?.collectionSlugs.includes(c));
  const rank = (product: Product) =>
    shared(product) ? 0 : product.tags.includes('bestseller') ? 1 : 2;
  return [...sets].sort((a, b) => rank(a) - rank(b)).slice(0, limit);
}

/** Tools that go with a set; tools themselves get none. */
export async function getCompleteTheLook(slug: string, limit = 3): Promise<Product[]> {
  const products = await getProducts();
  const current = products.find((product) => product.slug === slug);
  return current?.category === 'sets'
    ? products.filter((product) => product.category === 'tools').slice(0, limit)
    : [];
}

export async function getBundles(): Promise<Bundle[]> {
  return request('bundles', z.array(bundleSchema));
}

export async function getBundle(slug: string): Promise<Bundle | null> {
  return requestOrNull(`bundles/${encodeURIComponent(slug)}`, bundleSchema);
}

/**
 * The catalogue variant each bundle item points at (throws if the data is wrong). The catalogue
 * is passed in (from `getProducts()`), so it can come from the API.
 */
export function bundleVariants(
  bundle: Bundle,
  catalogue: Product[],
): { product: Product; variant: Variant; qty: number }[] {
  return bundle.items.map((item) => {
    const product = catalogue.find((p) => p.slug === item.productSlug);
    const variant = product && findVariant(product, item);
    if (!product || !variant)
      throw new Error(`${bundle.slug}: ${item.productSlug} has no such variant`);
    return { product, variant, qty: item.qty };
  });
}

/** A bundle's bag line, built from the catalogue. `bundleItems` holds one variant id per unit. */
export function bundleLine(bundle: Bundle, catalogue: Product[], qty = 1): CartItem {
  const parts = bundleVariants(bundle, catalogue);
  return {
    key: `bundle:${bundle.slug}`,
    kind: 'bundle',
    name: bundle.name,
    image: bundle.image.src,
    optionsLabel: `${parts.length} items`,
    unitPrice: bundle.price,
    compareAtPrice: bundle.compareAtPrice,
    qty,
    // How many whole bundles the stock of its scarcest part allows.
    stock: Math.min(...parts.map((p) => Math.floor(p.variant.stock / p.qty))),
    bundleItems: parts.flatMap((p) => Array<string>(p.qty).fill(p.variant.id)),
  };
}
