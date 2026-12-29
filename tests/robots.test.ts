import { describe, expect, it } from 'vitest';
import { renderRobotsTxt, robotsFor } from '../src/lib/robots';
import { isNavActive, isPrivatePath } from '../src/lib/config';
import { settings } from './setup';

describe('robots.txt rendering', () => {
  it('disallows everything when indexing is off', () => {
    const txt = renderRobotsTxt({ allowIndexing: false, sitemapUrl: 'https://veraah.in' });
    expect(txt).toBe('User-agent: *\nDisallow: /\n');
    expect(txt).not.toContain('Sitemap:');
  });

  it('allows public routes and blocks private routes when indexing is on', () => {
    const txt = renderRobotsTxt({ allowIndexing: true, sitemapUrl: 'https://veraah.in' });
    expect(txt).toContain('User-agent: *\nAllow: /');
    expect(txt).toContain('Disallow: /checkout/');
    expect(txt).toContain('Disallow: /cart/');
    expect(txt).toContain('Disallow: /account/');
    expect(txt).toContain('Disallow: /admin/');
    expect(txt).toContain('Disallow: /search/');
    expect(txt).toContain('Sitemap: https://veraah.in/sitemap-index.xml');
  });
});

describe('the robots tag of a page', () => {
  const robots = (path: string, patch: Partial<Parameters<typeof robotsFor>[0]> = {}) =>
    robotsFor({ allowIndexing: true, url: new URL(path, 'https://veraah.in'), settings, ...patch });

  it('keeps everything out of search engines until the shop opens', () => {
    expect(robots('/', { allowIndexing: false })).toBe('noindex, nofollow');
  });

  it('shows public pages, also when a link was tagged for counting', () => {
    for (const path of ['/', '/shop/', '/products/velvet-oxblood/?utm_source=instagram']) {
      expect(robots(path), path).toBeNull();
    }
  });

  it('hides private, empty and filtered pages, but follows their links', () => {
    const has = { ...settings.has, bundles: false };
    expect(robots('/cart/')).toBe('noindex, follow');
    expect(robots('/search/?q=red')).toBe('noindex, follow');
    expect(robots('/shop/?shape=almond&price=under-1200')).toBe('noindex, follow');
    expect(robots('/bundles/', { settings: { ...settings, has } })).toBe('noindex, follow');
    expect(robots('/reviews/', { noindex: true })).toBe('noindex, follow');
    expect(robots('/404/', { noindex: true, nofollow: true })).toBe('noindex, nofollow');
    expect(robots('/500/', { settings: undefined })).toBe('noindex, follow');
  });
});

describe('route helpers', () => {
  it('detects private routes with or without trailing slash and nested paths', () => {
    expect(isPrivatePath('/checkout/')).toBe(true);
    expect(isPrivatePath('/checkout')).toBe(true);
    expect(isPrivatePath('/account/orders/')).toBe(true);
    expect(isPrivatePath('/admin/products/')).toBe(true);
    expect(isPrivatePath('/shop/')).toBe(false);
    expect(isPrivatePath('/collections/evening-oxblood/')).toBe(false);
  });

  it('marks primary navigation active only within its own section', () => {
    expect(isNavActive('/shop/', '/shop/')).toBe(true);
    expect(isNavActive('/collections/evening-oxblood/', '/collections/')).toBe(true);
    expect(isNavActive('/sizing-guide/', '/sizing-guide/')).toBe(true);
    expect(isNavActive('/journal/', '/shop/')).toBe(false);
    expect(isNavActive('/about/', '/about/')).toBe(true);
  });
});
