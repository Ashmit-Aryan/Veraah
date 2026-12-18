// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import ContactForm from '../src/components/islands/ContactForm';
import { submitContactForm } from '../src/lib/api/forms';

afterEach(cleanup);

const type = (container: HTMLElement, id: string, value: string) =>
  fireEvent.change(container.querySelector(`#${id}`)!, { target: { value } });

describe('submitContactForm', () => {
  it('accepts a valid note and refuses an invalid one', async () => {
    const input = {
      name: 'Ananya Mehta',
      email: 'ananya@example.com',
      orderNumber: '',
      message: 'Is size 4 right for me?',
    };
    await expect(submitContactForm(input)).resolves.toMatchObject({ ok: true });
    await expect(submitContactForm({ ...input, email: 'nope' })).rejects.toThrow();
    await expect(submitContactForm({ ...input, message: 'short' })).rejects.toThrow();
  });
});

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
    const { container, findByRole, getByText } = render(<ContactForm />);
    type(container, 'contact-name', 'Ananya Mehta');
    type(container, 'contact-email', 'ananya@example.com');
    type(container, 'contact-orderNumber', 'VRH-2048');
    type(container, 'contact-message', 'Where is my order please?');
    fireEvent.submit(container.querySelector('form')!);

    const status = await findByRole('status', {}, { timeout: 3000 });
    expect(status.textContent).toContain('Note received');
    expect(status.textContent).toContain('ananya@example.com');

    fireEvent.click(getByText('Send another note'));
    expect(container.querySelector('#contact-name')).not.toBeNull();
    expect((container.querySelector('#contact-name') as HTMLInputElement).value).toBe(''); // cleared
  });
});
