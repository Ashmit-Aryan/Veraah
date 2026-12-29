import { beforeAll, describe, expect, it } from 'vitest';
import { bundleLine, getBundle, getCollections, getProduct, getProducts } from '../src/lib/api';
import { faqEntries } from '../src/lib/faq';
import type { Bundle, Collection, Product } from '../src/lib/schemas';
import {
  articleJsonLd,
  breadcrumbJsonLd,
  bundleJsonLd,
  bundleMetaDescription,
  bundleTitle,
  collectionMetaDescription,
  collectionsMetaDescription,
  collectionTitle,
  faqJsonLd,
  itemListJsonLd,
  jsonLdHtml,
  nameAmong,
  organizationJsonLd,
  pageTitle,
  photoAltFor,
  policyMetaDescription,
  postMetaDescription,
  postTitle,
  productJsonLd,
  productMetaDescription,
  productTitle,
  websiteJsonLd,
} from '../src/lib/seo';
import { settings } from './setup';

const site = new URL('https://veraah.in');
const FAQ_ENTRIES = faqEntries(settings);

describe('structured data', () => {
  it('cannot be broken out of its <script> tag', () => {
    const html = jsonLdHtml({ name: '</script><script>alert(1)</script>' });
    expect(html).not.toContain('</script>');
    expect(JSON.parse(html).name).toBe('</script><script>alert(1)</script>');
  });

  it('numbers breadcrumbs and points the last one at the page itself', () => {
    const data = breadcrumbJsonLd(
      [
        { label: 'Home', href: '/' },
        { label: 'Shop', href: '/shop/' },
        { label: 'Velvet Oxblood' },
      ],
      new URL('https://veraah.in/products/velvet-oxblood/?utm=x'),
      site,
    );
    expect(data.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://veraah.in/' },
      { '@type': 'ListItem', position: 2, name: 'Shop', item: 'https://veraah.in/shop/' },
      {
        '@type': 'ListItem',
        position: 3,
        name: 'Velvet Oxblood',
        item: 'https://veraah.in/products/velvet-oxblood/',
      },
    ]);
  });

  it('lists every FAQ answer', () => {
    const data = faqJsonLd(FAQ_ENTRIES) as { mainEntity: { name: string }[] };
    expect(data.mainEntity).toHaveLength(FAQ_ENTRIES.length);
    expect(data.mainEntity[0].name).toBe(FAQ_ENTRIES[0].question);
  });

  it('describes a product with absolute URLs, price and stock', async () => {
    const product = (await getProduct('velvet-oxblood'))!;
    const data = productJsonLd(product, site) as {
      image: string[];
      offers: { url: string; price: number; availability: string };
    };
    expect(data.image.every((src) => src.startsWith('https://veraah.in/'))).toBe(true);
    expect(data.offers).toMatchObject({
      url: 'https://veraah.in/products/velvet-oxblood/',
      price: product.price,
      availability: 'https://schema.org/InStock',
    });
    const soldOut = {
      ...product,
      variants: product.variants.map((variant) => ({ ...variant, stock: 0 })),
    };
    expect((productJsonLd(soldOut, site) as typeof data).offers.availability).toBe(
      'https://schema.org/OutOfStock',
    );
  });

  it('sells a bundle at its own price, in stock only while every part is', async () => {
    const bundle = (await getBundle('evening-duo'))!;
    const offers = (stock: number) =>
      (bundleJsonLd(bundle, stock, site) as { offers: { url: string; availability: string } })
        .offers;
    expect(offers(bundleLine(bundle, await getProducts()).stock ?? 0)).toMatchObject({
      url: 'https://veraah.in/bundles/evening-duo/',
      price: bundle.price,
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
    });
    expect(offers(0).availability).toBe('https://schema.org/OutOfStock');
  });

  it('lists the pages of a list in order, and tells when a post was changed', () => {
    expect(itemListJsonLd(['/products/a/', '/products/b/'], site)).toMatchObject({
      '@type': 'ItemList',
      numberOfItems: 2,
      itemListElement: [
        { position: 1, url: 'https://veraah.in/products/a/' },
        { position: 2, url: 'https://veraah.in/products/b/' },
      ],
    });
    const article = {
      title: 'Prep',
      description: 'Clean nails first.',
      publishedAt: '2026-12-01',
      image: '/photos/a.webp',
      path: '/journal/prep/',
    };
    expect(articleJsonLd(article, site)).not.toHaveProperty('dateModified');
    expect(articleJsonLd({ ...article, updatedAt: '2026-12-05' }, site)).toMatchObject({
      dateModified: '2026-12-05',
      image: 'https://veraah.in/photos/a.webp',
    });
  });

  it('names the shop and its search box', () => {
    expect(organizationJsonLd(site, settings.contact)).toMatchObject({
      url: 'https://veraah.in/',
      logo: 'https://veraah.in/icon-512.png',
    });
    expect(JSON.stringify(websiteJsonLd(site))).toContain(
      'https://veraah.in/search/?q={search_term_string}',
    );
  });
});

/** What every description must be, whatever the owner typed. */
function expectGood(text: string, about = text) {
  expect(text.length, about).toBeGreaterThanOrEqual(70);
  expect(text.length, about).toBeLessThanOrEqual(155);
  expect(text, about).toMatch(/^[\p{Lu}\p{Lo}].*[.!?…।]["”’)]?$/u);
  expect(text, about).not.toMatch(/\s\s|\n|undefined|Infinity|NaN|…$/);
  expect(text, about).not.toMatch(/(?<![\p{L}-])(\p{L}+) \1(?![\p{L}-])/iu);
}

const LONG_TEXT = 'Our softest pink yet, made for slow mornings and long lunches. '.repeat(100);
/** What an owner might type, or paste from Instagram. */
const TEXTS = [
  '',
  'Nice',
  'Red red red.',
  'glossy red nails, handmade',
  '✨ Glossy & bold ✨\n\n💅 10 nails\n💌 A handwritten card',
  'You get:\n- 10 nails\n- glue\n- a kit',
  'So   many    spaces .  And   the the same word twice.',
  'A set of approx. 10 nails. No. 1 in Noida!',
  'word '.repeat(1000),
  LONG_TEXT,
  'शादी के लिए हाथ से बनाए गए नाखून। हर दिन के लिए भी।',
];

describe('titles', () => {
  let oxblood: Product;
  beforeAll(async () => void (oxblood = (await getProduct('velvet-oxblood'))!));
  const titleOf = (name: string, patch: Partial<Product> = {}) =>
    pageTitle(productTitle({ ...oxblood, name, ...patch }));

  it('say the name and what it is, in shoppers’ words', () => {
    expect(titleOf('Velvet Oxblood')).toBe('Velvet Oxblood almond press-on nails — Veraah');
    expect(titleOf('Cuticle Pusher', { category: 'tools' })).toBe(
      'Cuticle Pusher for press-on nails — Veraah',
    );
    expect(pageTitle(bundleTitle({ name: 'Evening Duo' }))).toBe(
      'Evening Duo press-on nail bundle — Veraah',
    );
    expect(pageTitle(collectionTitle({ title: 'French Atelier' }))).toBe(
      'French Atelier press-on nail collection — Veraah',
    );
  });

  it('never say a word of the name again', () => {
    expect(titleOf('Almond Blush')).toBe('Almond Blush press-on nails — Veraah');
    expect(titleOf('Ruby Nails')).toBe('Ruby Nails almond press-on set — Veraah');
    expect(titleOf('Ruby Press On Nails')).toBe('Ruby Press On Nails — Veraah');
    expect(titleOf('Brush-On Nail Glue', { category: 'tools' })).toBe(
      'Brush-On Nail Glue for press-ons — Veraah',
    );
    expect(bundleTitle({ name: 'Bridal Bundle' })).toBe('Bridal Bundle press-on nails');
    expect(collectionTitle({ title: 'The Nail Collection' })).toBe('The Nail Collection press-ons');
    expect(titleOf('Nails by Veraah')).toBe('Nails by Veraah almond press-on set');
  });

  it('fit in 60 characters: the end goes first, and no word is cut', () => {
    expect(titleOf('Midnight Garden Heritage Bridal')).toBe(
      'Midnight Garden Heritage Bridal almond press-on nails',
    );
    expect(titleOf('Midnight Garden Heritage Bridal Edition Two')).toBe(
      'Midnight Garden Heritage Bridal Edition Two press-on nails',
    );
    expect(titleOf('The hand-painted midnight garden set for sangeet and the reception')).toBe(
      'The hand-painted midnight garden set for sangeet — Veraah',
    );
    expect(titleOf('x'.repeat(80))).toBe('Press-on nail set — Veraah');
    expect(
      postTitle({ title: 'How to look after your press-on nails, so that they last for years' }),
    ).toBe('How to look after your press-on nails, so that they last');
    for (const name of [
      'Om',
      ' Rose   Gold ',
      'गुलाब',
      ...Array.from({ length: 40 }, (_, i) => 'Rosy '.repeat(i + 1)),
    ]) {
      const title = titleOf(name);
      expect(title.length, name).toBeLessThanOrEqual(60);
      expect(title).not.toMatch(/\s\s|^\s|\s$/);
    }
  });

  it('tell two records with the same name apart', () => {
    const records = ['a', 'b', 'c'].map((slug) => ({ slug, name: slug === 'b' ? 'Lily' : 'Rose' }));
    records[2]!.name = 'rose';
    expect(records.map((r) => nameAmong(records, r, (x) => x.name))).toEqual([
      'Rose',
      'Lily',
      'rose (2)',
    ]);
  });
});

describe('descriptions', () => {
  it('of every product: the owner’s line, the price and where we deliver', async () => {
    const all = (await getProducts()).map((product) => {
      const text = productMetaDescription(product);
      expectGood(text, product.slug);
      expect(text).toContain(product.shortDescription);
      expect(text).toContain(`₹${product.price.toLocaleString('en-IN')}`);
      expect(text).toContain('delivered across India');
      return text;
    });
    expect(new Set(all).size).toBe(all.length);
    expect(all[0]).toBe(
      'Deep oxblood gloss with a whisper of champagne at the cuticle. Get Velvet Oxblood press-on nails for ₹1,299, delivered across India.',
    );
    expect(all[4]).toBe(
      'Soft lavender with a pearl-glaze finish. Get Lavender Mist press-on nails in squoval, oval or almond, short to medium, for ₹1,249, delivered across India.',
    );
  });

  it('are good whatever the owner typed', async () => {
    const set = (await getProduct('velvet-oxblood'))!;
    const tool = (await getProduct('cuticle-pusher'))!;
    const bundle: Bundle = (await getBundle('evening-duo'))!;
    const [collection] = (await getCollections()) as [Collection];
    const names = [
      'Om',
      'Ruby Nails',
      'Midnight Garden',
      'गुलाब',
      'A Long Name '.repeat(8),
      'x'.repeat(100),
    ];
    for (const text of TEXTS) {
      for (const name of names) {
        const typed = { name, title: name, description: text, shortDescription: text };
        const one = [set.variants[0]!];
        const written = [
          productMetaDescription({ ...set, ...typed }),
          productMetaDescription({
            ...set,
            ...typed,
            shapes: ['oval'],
            lengths: ['short'],
            variants: one,
          }),
          productMetaDescription({ ...tool, ...typed }),
          bundleMetaDescription({ ...bundle, ...typed }),
          collectionMetaDescription({ ...collection, ...typed }, [set, tool]),
          collectionMetaDescription({ ...collection, ...typed }, [set]),
          collectionMetaDescription({ ...collection, ...typed }, []),
          postMetaDescription({ title: name, text }),
          policyMetaDescription({ title: 'Shipping policy', lead: text }),
        ];
        for (const description of written) expectGood(description, `${name}: ${description}`);
      }
    }
  });

  it('of the collections page: their names, while they fit', async () => {
    const collections = await getCollections();
    expect(collectionsMetaDescription(collections)).toBe(
      'Shop Veraah’s reusable press-on nail collections: Evening Oxblood, Swan Lake Pearl and French Atelier, delivered across India.',
    );
    for (const list of [[], [...collections, ...collections]]) {
      expectGood(collectionsMetaDescription(list));
    }
  });

  it('keep whole sentences and leave out what is not one', async () => {
    const set = (await getProduct('velvet-oxblood'))!;
    const written = (description: string) =>
      productMetaDescription({ ...set, shortDescription: '', description });
    expect(written('✨ glossy and bold red\nYou get:\n- glue')).toMatch(
      /^Glossy and bold red\. Get Velvet Oxblood press-on nails in almond, /,
    );
    expect(written('Nice')).toBe(
      'Get Velvet Oxblood press-on nails in almond, coffin, oval or square, short to long, for ₹1,299, delivered across India.',
    );
    expect(written('A set of approx. 10 nails for every day of the week.')).toMatch(
      /^A set of approx\. 10 nails for every day of the week\. Get /,
    );
    const apart = set.variants.map((v, i) => ({ ...v, price: i ? 1299 : 999 }));
    expect(productMetaDescription({ ...set, variants: apart })).toContain('from ₹999,');
  });
});

it('describes a photo of a product nobody described', () => {
  expect(photoAltFor({ name: 'Rose', category: 'sets' })).toBe('Rose press-on nail set');
  expect(photoAltFor({ name: 'Ruby Nails', category: 'sets' })).toBe('Ruby Nails press-on set');
  expect(photoAltFor({ name: 'Nail File', category: 'tools' })).toBe('Nail File');
});
