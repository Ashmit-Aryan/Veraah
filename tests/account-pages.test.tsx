// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AccountOrders from '../src/components/islands/AccountOrders';
import AuthForms from '../src/components/islands/AuthForms';
import OrderTracking from '../src/components/islands/OrderTracking';

afterEach(cleanup);

type Answer = { status?: number; body: unknown };
/** Answers per path; `undefined` means the backend can't be reached. */
function backend(answers: Record<string, Answer | undefined>) {
  const sent: { path: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const path = new URL(url).pathname;
    sent.push({ path, body: init.body ? JSON.parse(String(init.body)) : undefined });
    const answer = answers[path];
    if (!answer) throw new Error('offline');
    return Response.json(answer.body, { status: answer.status ?? 200 });
  });
  return sent;
}
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () =>
  act(async () => {
    fireEvent.submit(document.querySelector('form')!);
  });
const signedOut = { '/auth/me': { body: { user: null } } };

describe('sign-in', () => {
  it('shows why the backend refused', async () => {
    const error = 'That email and password don’t match.';
    backend({ ...signedOut, '/auth/sign-in': { status: 401, body: { error } } });
    render(<AuthForms />);
    type('Email', 'ananya@example.com');
    type('Password', 'wrong-password');
    await submit();
    expect(screen.getByRole('alert').textContent).toContain(error);
  });

  it('shows a refused field next to that field', async () => {
    window.history.replaceState(null, '', '/account/login/?mode=signup');
    const email = 'There is already an account with this email. Sign in instead';
    const body = { error: email, fields: { email } };
    backend({
      ...signedOut,
      '/auth/phone-code': { body: { sent: false } },
      '/auth/sign-up': { status: 409, body },
    });
    render(<AuthForms />);
    type('Full name', 'Ananya Mehta');
    type('Email', 'ananya@example.com');
    type('Mobile number', '98765 43210');
    type('Password', 'longenough');
    type('Confirm password', 'longenough');
    await submit();
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');
    expect(document.body.textContent).toContain('already an account');
  });
});

describe('create account', () => {
  it('asks for the code from WhatsApp before making the account', async () => {
    window.history.replaceState(null, '', '/account/login/?mode=signup');
    const sent = backend({
      ...signedOut,
      '/auth/phone-code': { body: { sent: true } },
      '/auth/sign-up': { status: 400, body: { error: 'x', fields: { code: 'Wrong code' } } },
    });
    render(<AuthForms />);
    type('Full name', 'Ananya Mehta');
    type('Email', 'ananya@example.com');
    type('Mobile number', '+91 98765 43210');
    type('Password', 'longenough');
    type('Confirm password', 'longenough');
    await submit();
    expect(sent.map(({ path }) => path)).not.toContain('/auth/sign-up');
    // Under the reader's eyes, though the button they pressed is further down.
    expect(document.activeElement).toBe(screen.getByLabelText('Code from WhatsApp'));
    type('Code from WhatsApp', '123456');
    await submit();
    expect(sent.at(-1)).toMatchObject({
      path: '/auth/sign-up',
      body: { phone: '9876543210', code: '123456' },
    });
    expect(document.body.textContent).toContain('Wrong code');
  });
});

describe('the link in the password email', () => {
  it('sends the new password with the token from the link', async () => {
    window.history.replaceState(null, '', '/account/reset/#the-token');
    const sent = backend({ '/auth/reset-password': { body: { message: 'Changed.' } } });
    render(<AuthForms newPassword />);
    type('New password', 'a-new-password');
    type('Confirm password', 'different');
    await submit();
    expect(sent).toEqual([]);
    type('Confirm password', 'a-new-password');
    await submit();
    expect(sent).toEqual([
      { path: '/auth/reset-password', body: { token: 'the-token', password: 'a-new-password' } },
    ]);
    expect(screen.getByRole('status').textContent).toContain('Changed.');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
      '/account/login/',
    );
  });

  it('asks for a new link when this one has no token', () => {
    window.history.replaceState(null, '', '/account/reset/');
    render(<AuthForms newPassword />);
    expect(document.querySelector('form')).toBeNull();
    expect(screen.getByRole('link', { name: 'Ask for a new link' })).toBeTruthy();
  });
});

describe('when the backend cannot be reached', () => {
  it('the account says so and can try again', async () => {
    backend({});
    await act(async () => void render(<AccountOrders />));
    expect(screen.getByRole('alert').textContent).toContain('couldn’t reach the shop');
    const user = { name: 'Ananya Mehta', email: 'ananya@example.com', role: 'shopper' };
    backend({
      '/auth/me': { body: { user } },
      '/account/orders': { body: [] },
      '/account/custom-orders': { body: [] },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(screen.getByRole('heading', { name: 'No orders yet' })).toBeTruthy();
  });

  it('tracking says so, and does not claim the order is missing', async () => {
    backend({});
    render(<OrderTracking />);
    type('Order number', 'VRH-2049');
    type('Email', 'ananya@example.com');
    await submit();
    expect(screen.getByRole('alert').textContent).toContain('couldn’t reach the shop');
    expect(document.body.textContent).not.toContain('find that order');
  });
});
