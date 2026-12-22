// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ContactForm from '../src/components/islands/ContactForm';

afterEach(cleanup);

const type = (container: HTMLElement, id: string, value: string) =>
  fireEvent.change(container.querySelector(`#${id}`)!, { target: { value } });

describe('ContactForm', () => {
  it('shows an error beside each invalid field and links it with aria-describedby', async () => {
    const { container } = render(<ContactForm />);
    fireEvent.submit(container.querySelector('form')!);

    for (const field of ['name', 'email', 'message']) {
      const input = container.querySelector(`#contact-${field}`)!;
      expect(input.getAttribute('aria-invalid')).toBe('true');
      const error = container.querySelector(`#${input.getAttribute('aria-describedby')}`);
      expect(error?.textContent?.length).toBeGreaterThan(0);
    }
    // The optional order number is fine when left empty.
    expect(
      container.querySelector('#contact-orderNumber')!.getAttribute('aria-invalid'),
    ).toBeNull();
    await waitFor(() => expect(document.activeElement?.id).toBe('contact-name')); // first invalid field
  });

  it('keeps what was typed and shows why when the backend refuses', async () => {
    const error = 'Too many tries. Please wait a few minutes.';
    vi.stubGlobal('fetch', async () => Response.json({ error }, { status: 429 }));
    const { container, findByRole } = render(<ContactForm />);
    type(container, 'contact-name', 'Ananya Mehta');
    type(container, 'contact-email', 'ananya@example.com');
    type(container, 'contact-message', 'Where is my order please?');
    fireEvent.submit(container.querySelector('form')!);
    expect((await findByRole('alert')).textContent).toContain(error);
    expect((container.querySelector('#contact-name') as HTMLInputElement).value).toBe(
      'Ananya Mehta',
    );
  });

  it('rejects a malformed order number', () => {
    const { container } = render(<ContactForm />);
    type(container, 'contact-name', 'Ananya Mehta');
    type(container, 'contact-email', 'ananya@example.com');
    type(container, 'contact-orderNumber', '12');
    type(container, 'contact-message', 'Where is my order please?');
    fireEvent.submit(container.querySelector('form')!);
    expect(container.querySelector('#contact-orderNumber')!.getAttribute('aria-invalid')).toBe(
      'true',
    );
  });

  it('shows "Note received" after a valid submit, and lets you send another', async () => {
    const sent: unknown[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      return Response.json({ message: 'We’ll write to ananya@example.com.' }, { status: 201 });
    });
    const { container, findByRole, getByText } = render(<ContactForm />);
    type(container, 'contact-name', 'Ananya Mehta');
    type(container, 'contact-email', 'ananya@example.com');
    type(container, 'contact-orderNumber', 'VRH-2048');
    type(container, 'contact-message', 'Where is my order please?');
    fireEvent.submit(container.querySelector('form')!);

    const status = await findByRole('status', {}, { timeout: 3000 });
    expect(status.textContent).toContain('Note received');
    expect(status.textContent).toContain('ananya@example.com');
    expect(sent).toEqual([
      {
        name: 'Ananya Mehta',
        email: 'ananya@example.com',
        orderNumber: 'VRH-2048',
        message: 'Where is my order please?',
      },
    ]);

    fireEvent.click(getByText('Send another note'));
    expect(container.querySelector('#contact-name')).not.toBeNull();
    expect((container.querySelector('#contact-name') as HTMLInputElement).value).toBe(''); // cleared
  });
});
