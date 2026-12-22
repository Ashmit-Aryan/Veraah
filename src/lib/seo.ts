/**
 * Structured data (schema.org JSON-LD) for search engines. Pure builders, unit-tested; pages print
 * them with `jsonLdHtml`, which makes the JSON safe inside a <script> tag.
 */
import type { FaqEntry } from '@/lib/faq';
import type { Bundle, Product, ShopSettings } from '@/lib/schemas';
import { storeConfig } from '@/lib/config';
import { formatINR } from '@/lib/format';

type JsonLd = Record<string, unknown>;

/** JSON for a <script type="application/ld+json">: `<` is escaped so text can't close the tag. */
export function jsonLdHtml(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

const absolute = (path: string, site: URL) => new URL(path, site).href;

export function organizationJsonLd(site: URL, contact: ShopSettings['contact']): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: storeConfig.brand.name,
    url: absolute('/', site),
    logo: absolute('/icon-512.png', site),
    email: contact.supportEmail,
    sameAs: [contact.instagramUrl],
  };
}

/** The site, with the search box Google can show under the result. */
export function websiteJsonLd(site: URL): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Veraah',
    url: absolute('/', site),
    inLanguage: 'en-IN',
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${absolute('/search/', site)}?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

/** Breadcrumb trail; the last crumb has no link on the page, so it points at the page itself. */
export function breadcrumbJsonLd(
  crumbs: { label: string; href?: string }[],
  pageUrl: URL,
  site: URL,
): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.label,
      item: crumb.href ? absolute(crumb.href, site) : absolute(pageUrl.pathname, site),
    })),
  };
}

export function faqJsonLd(entries: FaqEntry[]): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: entries.map((entry) => ({
      '@type': 'Question',
      name: entry.question,
      acceptedAnswer: { '@type': 'Answer', text: entry.answer },
    })),
  };
}

/** A search-result snippet for a product: the admin's, or its own line plus what it is and what it costs. */
export function productMetaDescription(product: Product): string {
  if (product.metaDescription) return product.metaDescription;
  const kind =
    product.category === 'tools' ? 'Press-on nail essential' : 'Reusable press-on nail set';
  return `${product.shortDescription} ${kind}, ${formatINR(product.price)}, delivered across India.`;
}

/** `rating` comes from the product's visible reviews; without any, no rating is claimed. */
export function productJsonLd(
  product: Product,
  site: URL,
  rating?: { average: number; count: number },
): JsonLd {
  const inStock = product.variants.some((variant) => variant.stock > 0);
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    image: product.images.map((image) => absolute(image.src, site)),
    sku: product.variants[0]?.sku,
    brand: { '@type': 'Brand', name: 'Veraah' },
    offers: {
      '@type': 'Offer',
      url: absolute(`/products/${product.slug}/`, site),
      priceCurrency: product.currency,
      price: product.price,
      availability: `https://schema.org/${inStock ? 'InStock' : 'OutOfStock'}`,
    },
    ...(rating &&
      rating.count > 0 && {
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: rating.average,
          reviewCount: rating.count,
        },
      }),
  };
}

export interface ArticleInfo {
  title: string;
  description: string;
  publishedAt: string;
  image: string;
  path: string;
}

/** A Journal post, published by the brand. */
export function articleJsonLd(article: ArticleInfo, site: URL): JsonLd {
  const publisher = { '@type': 'Organization', name: storeConfig.brand.name };
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    datePublished: article.publishedAt,
    image: absolute(article.image, site),
    url: absolute(article.path, site),
    author: publisher,
    publisher,
  };
}

/** A bundle sells as one product. `stock` is how many whole bundles its scarcest part allows. */
export function bundleJsonLd(bundle: Bundle, stock: number, site: URL): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: bundle.name,
    description: bundle.description,
    image: [absolute(bundle.image.src, site)],
    brand: { '@type': 'Brand', name: 'Veraah' },
    offers: {
      '@type': 'Offer',
      url: absolute(`/bundles/${bundle.slug}/`, site),
      priceCurrency: storeConfig.brand.currency,
      price: bundle.price,
      availability: `https://schema.org/${stock > 0 ? 'InStock' : 'OutOfStock'}`,
    },
  };
}
