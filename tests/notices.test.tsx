// @vitest-environment jsdom
/** Where a phone number is asked for, so that news can go by WhatsApp as well as by email. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import AdminWhatsApp from '../src/components/admin/AdminWhatsApp';
import NotifyMeForm from '../src/components/islands/NotifyMeForm';

let sent: { address: string; body: unknown }[];
let owner: string;

beforeEach(() => {
  sent = [];
  owner = '9820011122';
  vi.stubGlobal('fetch', async (address: string, init: RequestInit = {}) => {
    if (init.body) {
      const body = JSON.parse(String(init.body));
      sent.push({ address, body });
      if (address.endsWith('/owner')) owner = body.phone;
      return Response.json(address.endsWith('/owner') ? { phone: owner } : { message: 'Noted.' });
    }
    return Response.json(address.endsWith('/owner') ? { phone: owner } : { state: 'off' });
  });
});
afterEach(cleanup);

const type = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

it('back in stock: a phone number may be added while the shop has WhatsApp', async () => {
  render(<NotifyMeForm productSlug="p" variantId="v" whatsapp />);
  type(/Email me/, 'ana@example.com');
  type(/WhatsApp number/, '12');
  press('Notify me');
  expect(screen.getByLabelText(/WhatsApp number/).getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByLabelText(/Email me/).getAttribute('aria-invalid')).toBeNull();
  expect(sent).toEqual([]);

  type(/WhatsApp number/, '+91 98200 11122');
  press('Notify me');
  await screen.findByText('Noted.');
  expect(sent[0]!.body).toEqual({
    productSlug: 'p',
    variantId: 'v',
    email: 'ana@example.com',
    phone: '9820011122',
  });
});

it('back in stock: the number can stay empty, and isn’t asked for without WhatsApp', async () => {
  const { rerender } = render(<NotifyMeForm productSlug="p" variantId="v" whatsapp={false} />);
  expect(screen.queryByLabelText(/WhatsApp number/)).toBeNull();
  rerender(<NotifyMeForm productSlug="p" variantId="v" whatsapp />);
  type(/Email me/, 'ana@example.com');
  press('Notify me');
  await screen.findByText('Noted.');
  expect(sent[0]!.body).not.toHaveProperty('phone');
});

it('the owner types the number for the shop’s own news once', async () => {
  render(<AdminWhatsApp />);
  const field = await screen.findByLabelText<HTMLInputElement>('Your own WhatsApp number');
  expect(field.value).toBe('9820011122');
  type('Your own WhatsApp number', '12');
  press('Save number');
  expect(field.getAttribute('aria-invalid')).toBe('true');
  expect(sent).toEqual([]);
  type('Your own WhatsApp number', '98765 43210');
  press('Save number');
  await waitFor(() => expect(sent.map(({ body }) => body)).toEqual([{ phone: '9876543210' }]));
  await waitFor(() => expect(field.value).toBe('9876543210'));
});
