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
