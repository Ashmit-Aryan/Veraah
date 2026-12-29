// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import SearchExperience from '../src/components/islands/SearchExperience';
import { products } from '@/data/products';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
});

it('keeps the space when a shopper stops for a moment between two words', () => {
  render(<SearchExperience products={products} collections={[]} bundles={false} />);
  const field = screen.getByRole<HTMLInputElement>('searchbox');
  const type = (keys: string) => {
    fireEvent.change(field, { target: { value: field.value + keys } });
    act(() => void vi.advanceTimersByTime(300));
  };
  type('velvet ');
  expect(field.value).toBe('velvet ');
  type('oxblood');
  expect(field.value).toBe('velvet oxblood');
  expect(screen.getAllByRole('link', { name: /Velvet Oxblood/ }).length).toBeGreaterThan(0);
});
