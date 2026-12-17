import { describe, expect, it } from 'vitest';
import { renderRobotsTxt } from '../src/lib/robots';
import { isNavActive, isPrivatePath } from '../src/lib/config';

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
    expect(txt).toContain('Disallow: /styleguide/');
    expect(txt).toContain('Sitemap: https://veraah.in/sitemap-index.xml');
  });
});

describe('route helpers', () => {
  it('detects private routes with or without trailing slash and nested paths', () => {
    expect(isPrivatePath('/checkout/')).toBe(true);
    expect(isPrivatePath('/checkout')).toBe(true);
    expect(isPrivatePath('/account/orders/')).toBe(true);
    expect(isPrivatePath('/admin/products/')).toBe(true);
    expect(isPrivatePath('/styleguide/')).toBe(true);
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
