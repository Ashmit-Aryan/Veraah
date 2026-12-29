// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import AdminOrders from '../src/components/admin/AdminOrders';
import { paidOrder } from './setup';

const parcel = { booked: true, pickup: null, problem: null };
const tracking = { courier: 'Delhivery', awb: '1490811000011' };
let order: object;
let sent: object[];

/** Like the backend: a refund cancels the parcel that is still in the shop. */
async function backend(address: string, init: RequestInit = {}) {
  if (address.endsWith('/auth/me'))
    return Response.json({ user: { name: 'Ana', email: 'ana@example.com', role: 'admin' } });
  if (init.method !== 'PATCH') return Response.json([order]);
  const edit = JSON.parse(String(init.body));
  sent.push(edit);
  order = { ...order, ...edit };
  if (edit.status === 'refunded')
    order = { ...order, tracking: undefined, parcel: { ...parcel, booked: false } };
  return Response.json(order);
}

beforeEach(() => {
  order = { ...paidOrder, status: 'packed', notes: '', parcel, tracking };
  sent = [];
  vi.stubGlobal('fetch', backend);
  window.history.replaceState(null, '', `/admin/orders/?order=${paidOrder.id}`);
});
afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

it('forgets the number of a parcel that was cancelled by a refund', async () => {
  render(<AdminOrders booksParcels />);
  const number = await screen.findByLabelText<HTMLInputElement>('Tracking number');
  expect(number.value).toBe(tracking.awb);
  const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'refunded' } });
  save();
  fireEvent.click(await screen.findByRole('button', { name: 'Refund ₹1,378' }));
  await waitFor(() => expect(number.value).toBe(''));

  fireEvent.change(screen.getByLabelText('Internal notes'), { target: { value: 'Paid back' } });
  await waitFor(() => {
    save();
    expect(sent).toHaveLength(2);
  });
  expect(sent[1]).toEqual({ notes: 'Paid back' });
});
