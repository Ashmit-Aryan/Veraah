import { describe, expect, it } from 'vitest';
import { bundleLine, getBundle, getProduct, getProducts } from '../src/lib/api';
import { faqEntries } from '../src/lib/faq';
import {
  breadcrumbJsonLd,
  bundleJsonLd,
  faqJsonLd,
  jsonLdHtml,
  organizationJsonLd,
  productJsonLd,
  productMetaDescription,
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

  it('gives every product a search snippet of a useful length', async () => {
    const { getProducts } = await import('../src/lib/api');
    const catalogue = await getProducts();
    for (const product of catalogue) {
      const text = productMetaDescription(product);
      expect(text.length, product.slug).toBeGreaterThanOrEqual(50);
      expect(text.length, product.slug).toBeLessThanOrEqual(170);
      expect(text).toContain(product.shortDescription);
    }
    const own = { ...catalogue[0]!, metaDescription: 'Written in the admin.' };
    expect(productMetaDescription(own)).toBe('Written in the admin.');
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
