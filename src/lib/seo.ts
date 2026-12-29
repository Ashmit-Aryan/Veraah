/**
 * What search engines read: titles, descriptions, photo descriptions and structured data (schema.org
 * JSON-LD). The shop writes all of it from what the owner typed; nobody fills in SEO fields. Pure
 * builders, unit-tested; pages print JSON-LD with `jsonLdHtml`, which makes it safe inside a <script>.
 */
import type { FaqEntry } from '@/lib/faq';
import {
  LENGTHS,
  type Bundle,
  type Collection,
  type Post,
  type Product,
  type ShopSettings,
} from '@/lib/schemas';
import { storeConfig } from '@/lib/config';
import { formatINR } from '@/lib/format';
import { postLines } from '@/lib/post-text';

/* Titles ------------------------------------------------------------------------------------- */

const { name: BRAND } = storeConfig.brand;
/** Google cuts longer ones off. */
export const TITLE_MAX = 60;
export const DESCRIPTION_MIN = 70;
export const DESCRIPTION_MAX = 155;

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The start of a text in whole words, without a loose "and" or comma at the end. */
function wholeWords(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1).replace(/\s+\S*$/, '');
  if (cut.length > max) return ''; // one endless word
  return withoutLooseEnd(cut);
}

const LOOSE = /[\s,;:&(–—-]/;
const LOOSE_WORDS = new Set('a an and at for in is of on or the to with your'.split(' '));

/** A text without the commas, dashes and little words ("and", "the") it would end on. */
function withoutLooseEnd(text: string): string {
  let end = text.length;
  for (;;) {
    while (end > 0 && LOOSE.test(text[end - 1]!)) end--;
    let start = end;
    while (start > 0 && !/\s/.test(text[start - 1]!)) start--;
    if (start === 0 || !LOOSE_WORDS.has(text.slice(start, end).toLowerCase())) {
      return text.slice(0, end);
    }
    end = start - 1;
  }
}

/** The whole <title>: the brand is added when there is room and the title doesn't say it. */
export function pageTitle(title: string): string {
  const full = title.includes(BRAND) ? title : `${title} — ${BRAND}`;
  return full.length <= TITLE_MAX ? full : wholeWords(title, TITLE_MAX) || BRAND;
}

/** The words of a text that a title shouldn't say twice. "Press-on" is one word, "nails" is "nail". */
const wordsOf = (text: string) =>
  new Set(
    text
      .toLowerCase()
      .replace(/press[\s-]?ons?/g, 'presson')
      .split(/[^\p{L}\p{N}]+/u)
      .map((word) => word.replace(/s$/, '')),
  );

/** A name and what it is, in the first words that repeat none of the name's: "Ruby Nails press-on set". */
function called(name: string, kinds: string[]): string {
  const said = wordsOf(name);
  const kind = kinds.find((words) => [...wordsOf(words)].every((word) => !said.has(word)));
  return kind ? `${name} ${kind}` : name;
}

/** The first that fits, so list the fullest first. The last is cut between words. */
const fitting = (titles: string[], otherwise: string) =>
  titles.find((title) => title.length <= TITLE_MAX) ||
  wholeWords(titles.at(-1)!, TITLE_MAX) ||
  otherwise;

const SET_KINDS = ['press-on nails', 'press-on set', 'press-ons'];
/** For more than one set. */
const MANY_KINDS = ['press-on nails', 'press-ons'];

/** Two records may have the same name. The second is called "Rose (2)", so no two pages say the same. */
export function nameAmong<T extends { slug: string }>(
  records: T[],
  record: T,
  nameOf: (record: T) => string,
): string {
  const same = records.filter((r) => nameOf(r).toLowerCase() === nameOf(record).toLowerCase());
  const place = same.findIndex((r) => r.slug === record.slug);
  return place > 0 ? `${nameOf(record)} (${place + 1})` : nameOf(record);
}

/** "Velvet Oxblood almond press-on nails", "Cuticle Pusher for press-on nails" */
export function productTitle({ name: typed, category, shapes }: Product): string {
  const name = oneLine(typed);
  if (category === 'tools') {
    const kinds = ['for press-on nails', 'for press-ons'];
    return fitting([called(name, kinds), name], 'Press-on nail tool');
  }
  const withShape = SET_KINDS.map((kind) => `${shapes[0]} ${kind}`);
  return fitting(
    [called(name, [...withShape, ...SET_KINDS]), called(name, SET_KINDS), name],
    'Press-on nail set',
  );
}

export const bundleTitle = ({ name }: Pick<Bundle, 'name'>) =>
  fitting(
    [
      called(oneLine(name), ['press-on nail bundle', ...MANY_KINDS]),
      called(oneLine(name), ['bundle']),
      oneLine(name),
    ],
    'Press-on nail bundle',
  );

export const collectionTitle = ({ title }: Pick<Collection, 'title'>) =>
  fitting(
    [
      called(oneLine(title), ['press-on nail collection', ...MANY_KINDS]),
      called(oneLine(title), ['collection']),
      oneLine(title),
    ],
    'Press-on nail collection',
  );

export const postTitle = ({ title }: Pick<Post, 'title'>) =>
  fitting([oneLine(title)], 'Press-on nail journal');

/* Descriptions ------------------------------------------------------------------------------- */

/** Added when there is too little to say. */
const ABOUT = `${BRAND} is a reusable press-on nail atelier in India.`;

/**
 * The owner's text as whole sentences: each line, list item or sentence is one. Left out are emoji,
 * words typed twice in a row, one or two loose words, and lines that lead to something ("You get:").
 */
function sentencesOf(text: string): string[] {
  const parts = text
    .replace(/\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f/gu, ' ')
    // Only before a capital: "approx. 10 nails" goes on.
    .split(/\n+|(?<=[.!?…।])\s+(?=["“‘(]?[\p{Lu}\p{Lo}])/u)
    .map((part) =>
      oneLine(part)
        .replace(/^[-*•·]\s+/, '')
        .replace(/ (?=[,.!?])/g, '')
        .replace(/(?<![\p{L}\p{N}-])(\p{L}+)(?: \1)+(?![\p{L}\p{N}-])/giu, '$1'),
    )
    .filter((part) => part.split(' ').length > 2 && !/[:;,(–—-]$/.test(part))
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .map((part) => (/[.!?…।]["”’)]?$/.test(part) ? part : `${part}.`));
  return [...new Set(parts)];
}

/** As many of the first sentences as fit. */
function opening(sentences: string[], room: number): string {
  let text = '';
  for (const sentence of sentences) {
    const longer = text ? `${text} ${sentence}` : sentence;
    if (longer.length > room) break;
    text = longer;
  }
  return text;
}

/**
 * A description of 70 to 155 characters, always whole sentences: the owner's own words from the first
 * text that fits, then the fullest of the shop's `endings` there is room for ('' for none).
 */
function describe(texts: string[], endings: string[]): string {
  for (const sentences of texts.map(sentencesOf)) {
    for (const ending of endings) {
      const start = opening(sentences, DESCRIPTION_MAX - (ending ? ending.length + 1 : 0));
      const full = [start, ending].filter(Boolean).join(' ');
      if (start && full.length >= DESCRIPTION_MIN) return full;
    }
  }
  return [...endings, `${endings.at(-1)} ${ABOUT}`].find(
    (text) => text.length >= DESCRIPTION_MIN && text.length <= DESCRIPTION_MAX,
  )!;
}

const orList = new Intl.ListFormat('en-IN', { type: 'disjunction' });
const DELIVERED = 'delivered across India';
/** A name for the middle of a sentence. */
const nameIn = (name: string, otherwise: string) => wholeWords(oneLine(name), 50) || otherwise;
const withThe = (name: string) => name.replace(/^(the )?/i, 'the ');

export function productMetaDescription(product: Product): string {
  const { category, shapes, lengths, variants } = product;
  const prices = variants.map((variant) => variant.price);
  const least = Math.min(...prices);
  const price = `${least < Math.max(...prices) ? 'from' : 'for'} ${formatINR(least)}`;
  const texts = [product.shortDescription, product.description];
  if (category === 'tools') {
    const get = `Get ${withThe(nameIn(product.name, 'tool'))} ${price}, ${DELIVERED}`;
    return describe(texts, [`${get} with your press-on nails.`, `${get}.`]);
  }
  const get = `Get ${called(nameIn(product.name, 'these'), SET_KINDS)}`;
  const long = LENGTHS.filter((length) => lengths.includes(length));
  const span = long.length > 1 ? `${long[0]} to ${long.at(-1)}` : `${long[0]} length`;
  return describe(texts, [
    `${get} in ${orList.format(shapes)}, ${span}, ${price}, ${DELIVERED}.`,
    `${get} in ${orList.format(shapes)} ${price}, ${DELIVERED}.`,
    `${get} ${price}, ${DELIVERED}.`,
  ]);
}

export function bundleMetaDescription({ name, description, price, savings }: Bundle): string {
  const get = `Get ${withThe(nameIn(name, 'press-on nail bundle'))} for ${formatINR(price)}`;
  return describe(
    [description],
    [
      `${get} and save ${formatINR(savings)} on press-on nails, ${DELIVERED}.`,
      `${get} and save ${formatINR(savings)}, ${DELIVERED}.`,
      `${get}, ${DELIVERED}.`,
    ],
  );
}

/** `products` are the sets of the collection that are on sale. */
export function collectionMetaDescription(
  { title, description }: Collection,
  products: Pick<Product, 'price'>[],
): string {
  const shop = `Shop ${called(nameIn(title, 'our'), MANY_KINDS)}`;
  const least = formatINR(Math.min(...products.map((product) => product.price)));
  const sets =
    products.length === 1 ? `1 set for ${least}` : `${products.length} sets from ${least}`;
  return describe(
    [description],
    [...(products.length ? [`${shop}: ${sets}, ${DELIVERED}.`] : []), `${shop}, ${DELIVERED}.`],
  );
}

/** Names the collections when they fit. */
export function collectionsMetaDescription(collections: Pick<Collection, 'title'>[]): string {
  const names = new Intl.ListFormat('en-IN').format(collections.map(({ title }) => title));
  const shop = `Shop ${BRAND}’s reusable press-on nail collections`;
  const plain = `${shop}, hand-finished in small batches and ${DELIVERED}.`;
  return describe([], [...(names ? [`${shop}: ${names}, ${DELIVERED}.`] : []), plain]);
}

export function postMetaDescription({ title, text }: Pick<Post, 'title' | 'text'>): string {
  const read = `Read “${oneLine(title)}” in the ${BRAND} Journal`;
  return describe(
    [postLines(text).join('\n')],
    ['', `${read}, with tips on reusable press-on nails.`, `${read}.`],
  );
}

export const policyMetaDescription = ({ title, lead }: { title: string; lead: string }) =>
  describe([lead], ['', `Read the ${BRAND} ${title.toLowerCase()} in plain language.`]);

/** What a product's photo shows, for a photo the owner didn't describe. */
export const photoAltFor = ({ name, category }: Pick<Product, 'name' | 'category'>) =>
  category === 'tools' ? name : called(name, ['press-on nail set', ...SET_KINDS]);

/* Structured data ---------------------------------------------------------------------------- */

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
    name: BRAND,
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
    name: BRAND,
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

/** The records a page lists, by their addresses, in the order it shows them. */
export function itemListJsonLd(paths: string[], site: URL): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    numberOfItems: paths.length,
    itemListElement: paths.map((path, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: absolute(path, site),
    })),
  };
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
    brand: { '@type': 'Brand', name: BRAND },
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
  updatedAt?: string;
  image: string;
  path: string;
}

/** A Journal post, published by the brand. */
export function articleJsonLd(article: ArticleInfo, site: URL): JsonLd {
  const publisher = { '@type': 'Organization', name: BRAND, url: absolute('/', site) };
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    datePublished: article.publishedAt,
    ...(article.updatedAt && { dateModified: article.updatedAt }),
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
    brand: { '@type': 'Brand', name: BRAND },
    offers: {
      '@type': 'Offer',
      url: absolute(`/bundles/${bundle.slug}/`, site),
      priceCurrency: storeConfig.brand.currency,
      price: bundle.price,
      availability: `https://schema.org/${stock > 0 ? 'InStock' : 'OutOfStock'}`,
    },
  };
}
