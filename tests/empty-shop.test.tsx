// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import AuthForms from '../src/components/islands/AuthForms';
import CatalogExplorer from '../src/components/islands/CatalogExplorer';
import SearchExperience from '../src/components/islands/SearchExperience';
import { products } from '@/data/products';
import { isOpenPage } from '@/lib/config';
import { settings } from './setup';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});
const linkTo = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
const tools = products.filter(({ category }) => category === 'tools');

describe('a shop with nothing on sale yet', () => {
  it('offers a custom set instead of filters for nothing', () => {
    render(<CatalogExplorer products={[]} allowTools />);
    expect(linkTo('Ask for a custom set')).toBe('/custom-order/');
    expect(screen.queryByText(/filter/i)).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('still leads to its tools', () => {
    render(<CatalogExplorer products={tools} allowTools />);
    expect(linkTo('Ask for a custom set')).toBe('/custom-order/');
    expect(screen.getByRole('button', { name: 'Tools' })).toBeTruthy();
  });

  it('suggests no search that finds nothing', () => {
    render(<SearchExperience products={[]} collections={[]} bundles={false} />);
    expect(screen.queryByText('Popular')).toBeNull();
    cleanup();
    render(<SearchExperience products={products} collections={[]} bundles={false} />);
    expect(screen.getByRole('button', { name: 'Oxblood' })).toBeTruthy();
    cleanup();
    window.history.replaceState(null, '', '/search/?q=pearl');
    render(<SearchExperience products={[]} collections={[]} bundles={false} />);
    expect(linkTo('Ask for a custom set')).toBe('/custom-order/');
  });

  it('has no link to a sizing kit nobody can buy', () => {
    const kit = '/sizing-guide/#sizing-kit';
    expect(isOpenPage(kit, settings)).toBe(true);
    const has = { ...settings.has, sizingKit: false };
    expect(isOpenPage(kit, { ...settings, has })).toBe(false);
    expect(isOpenPage('/sizing-guide/', { ...settings, has })).toBe(true);
  });
});

describe('the way past signing in', () => {
  it('leads to the shop, or back to the checkout for someone who was paying', () => {
    render(<AuthForms />);
    expect(linkTo('Go to the shop')).toBe('/shop/');
    cleanup();
    window.history.replaceState(null, '', '/account/login/?redirect=%2Fcheckout%2F');
    render(<AuthForms />);
    expect(linkTo('continue as a guest')).toBe('/checkout/');
  });
});
