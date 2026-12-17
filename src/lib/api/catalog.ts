/**
 * Catalogue services. Async so a real backend can replace the mock data
 * without changing call sites. Milestone (d) adds the full ProductQuery
 * (shape/length/colour/finish/price filters, sort, paging).
 */
import { products } from '@/data/products';
import { collections } from '@/data/collections';
import type { Collection, CollectionSlug, Product } from '@/lib/schemas';

export interface ProductQuery {
  collection?: CollectionSlug;
  category?: Product['category'];
  /** Products carrying every listed tag. */
  tags?: Product['tags'];
  limit?: number;
}

export async function getProducts(query: ProductQuery = {}): Promise<Product[]> {
  const { collection, category, tags = [], limit } = query;
  const matches = products.filter(
    (product) =>
      (!collection || product.collectionSlugs.includes(collection)) &&
      (!category || product.category === category) &&
      tags.every((tag) => product.tags.includes(tag)),
  );
  return limit === undefined ? matches : matches.slice(0, limit);
}

export async function getCollections(): Promise<Collection[]> {
  return collections;
}

export async function getProduct(slug: string): Promise<Product | null> {
  return products.find((product) => product.slug === slug) ?? null;
}

export async function getCollection(slug: string): Promise<Collection | null> {
  return collections.find((collection) => collection.slug === slug) ?? null;
}

/** Same-collection sets first, then bestsellers; never the product itself. */
export async function getRelatedProducts(slug: string, limit = 4): Promise<Product[]> {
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
  const current = products.find((product) => product.slug === slug);
  return current?.category === 'sets'
    ? products.filter((product) => product.category === 'tools').slice(0, limit)
    : [];
}
