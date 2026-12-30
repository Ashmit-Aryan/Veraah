// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import AdminProducts from '../src/components/admin/AdminProducts';
import { products } from '../src/data/products';

const photo = (n: number) => ({ src: `/images/products/${n}.svg`, alt: `Photo of ${n}` });
let product: (typeof products)[number] & { status: string };
let sent: { images?: object[] }[];

async function backend(address: string, init: RequestInit = {}) {
  if (address.endsWith('/auth/me'))
    return Response.json({ user: { name: 'Ana', email: 'ana@example.com', role: 'admin' } });
  if (init.method === 'PUT') {
    const edit = JSON.parse(String(init.body));
    sent.push(edit);
    product = { ...product, ...(edit.images && { images: edit.images }) };
    return Response.json(product);
  }
  if (address.endsWith('/admin/products')) return Response.json([product]);
  if (address.endsWith('/admin/options'))
    return Response.json({ colour: [product.colorFamily], finish: [product.finish], shape: [] });
  return Response.json([]);
}

async function editor(...images: ReturnType<typeof photo>[]) {
  product = { ...products[0]!, status: 'active', images };
  window.history.replaceState(null, '', `/admin/products/?product=${product.id}`);
  render(<AdminProducts />);
  await screen.findByRole('button', { name: 'Save changes' });
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const saved = async () => {
  press('Save changes');
  await waitFor(() => expect(sent).toHaveLength(1));
  return sent[0]!.images;
};

beforeEach(() => {
  sent = [];
  vi.stubGlobal('fetch', backend);
});
afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

it('puts the photos in order, takes one away and says what each shows', async () => {
  await editor(photo(1), photo(2), photo(3));
  expect(screen.getByRole('group', { name: 'Photo 1 (the main photo)' })).toBeTruthy();
  press('Move photo 3 earlier');
  press('Move photo 2 earlier');
  press('Remove photo 2');
  const second = screen.getByRole('group', { name: 'Photo 2' });
  fireEvent.change(within(second).getByLabelText('What the photo shows'), {
    target: { value: 'On a hand' },
  });
  expect(await saved()).toEqual([photo(3), { ...photo(2), alt: 'On a hand' }]);
});

it('adds a pasted link, also when only Save is pressed', async () => {
  await editor(photo(1));
  const link = screen.getByLabelText<HTMLInputElement>(/Google Drive link/);
  fireEvent.change(link, { target: { value: photo(2).src } });
  press('Add this link');
  expect(screen.getByRole('group', { name: 'Photo 2' })).toBeTruthy();
  expect(link.value).toBe('');
  fireEvent.change(link, { target: { value: photo(3).src } });
  expect(await saved()).toEqual([photo(1), { ...photo(2), alt: '' }, { ...photo(3), alt: '' }]);
});

it('stops at 8 photos', async () => {
  await editor(...[1, 2, 3, 4, 5, 6, 7, 8].map(photo));
  expect(screen.queryByLabelText(/Google Drive link/)).toBeNull();
  expect(screen.queryByLabelText(/Upload photos/)).toBeNull();
  press('Remove photo 8');
  expect(screen.getByLabelText(/Upload photos/)).toBeTruthy();
});

it('leaves the photos out of a save that did not change them', async () => {
  await editor(photo(1), photo(2));
  expect(await saved()).toBeUndefined();
});
