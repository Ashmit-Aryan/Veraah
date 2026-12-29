// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import CatalogExplorer from '../src/components/islands/CatalogExplorer';
import CatalogFilterPanel from '../src/components/islands/CatalogFilterPanel';
import { products } from '../src/data/products';
import { emptyFilters } from '../src/lib/catalog-filter';
import { stopFor, type PriceRange } from '../src/lib/price-scale';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

function Panel({ start }: { start: PriceRange | null }) {
  const [price, setPrice] = useState(start);
  return (
    <CatalogFilterPanel
      filters={{ ...emptyFilters(), price }}
      options={{ shapes: [], lengths: [], colours: [], finishes: [] }}
      showAttributes={false}
      onChange={() => {}}
      onPrice={setPrice}
    />
  );
}
const slider = (name: string) => screen.getAllByRole<HTMLInputElement>('slider', { name })[0]!;
const move = (name: string, price: number) =>
  fireEvent.change(slider(name), { target: { value: String(stopFor(price)) } });
const said = (name: string) => slider(name).getAttribute('aria-valuetext');

describe('the price slider of the shop', () => {
  it('says each price in rupees, and the range above it', () => {
    render(<Panel start={null} />);
    expect([said('Lowest price'), said('Highest price')]).toEqual(['₹0', '₹50,000+']);
    move('Lowest price', 800);
    move('Highest price', 2500);
    expect([said('Lowest price'), said('Highest price')]).toEqual(['₹800', '₹2,500']);
    expect(screen.getByText('₹800 – ₹2,500')).toBeTruthy();
  });

  it('never lets the two cross', () => {
    render(<Panel start={{ min: 800, max: 2500 }} />);
    move('Lowest price', 9000);
    expect(screen.getByText('₹2,500 – ₹2,500')).toBeTruthy();
    cleanup();
    render(<Panel start={{ min: 1240, max: 2500 }} />); // a price between two stops
    move('Highest price', 100);
    expect(screen.getByText('₹1,240 – ₹1,240')).toBeTruthy();
  });
});

it('the list follows at once, the URL when the slider rests, and a chip in between keeps both', async () => {
  render(<CatalogExplorer products={products} />);
  move('Highest price', 1200);
  expect(screen.getByText('Showing 2 of 2 sets')).toBeTruthy();
  expect(window.location.search).toBe('');
  await expect.poll(() => window.location.search).toBe('?price=0-1200');

  move('Highest price', 1300);
  const chip = screen.getAllByRole('button', { name: 'Square' })[0]!;
  fireEvent.click(chip);
  expect(window.location.search).toBe('?shape=square&price=0-1300');
  await new Promise((done) => setTimeout(done, 300)); // nothing late undoes it
  expect(window.location.search).toBe('?shape=square&price=0-1300');

  fireEvent.click(screen.getAllByRole('button', { name: 'Clear all' })[0]!);
  expect(window.location.search).toBe('');
  expect(said('Highest price')).toBe('₹50,000+');
});
