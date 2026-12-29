// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Conversation from '../src/components/islands/Conversation';
import { ApiError, type CustomMessageInput } from '../src/lib/api';
import type { CustomMessage } from '../src/lib/schemas';

afterEach(cleanup);

const write = (text: string) => {
  fireEvent.change(screen.getByLabelText('Write to Veraah'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
};

const saved = (id: number, { text = '', clientId }: CustomMessageInput): CustomMessage => ({
  id,
  sender: 'customer',
  createdAt: '2026-12-29T10:00:00.000Z',
  text,
  hasPhoto: false,
  clientId,
});

describe('Conversation', () => {
  it('shows a message the moment it is sent, and once only when it arrives', async () => {
    let arrive = () => {};
    const onSend = vi.fn<(message: CustomMessageInput) => Promise<void>>(
      () => new Promise<void>((resolve) => (arrive = () => resolve())),
    );
    const props = { me: 'customer', other: 'Veraah', loadPhoto: vi.fn(), onSend } as const;
    const { rerender } = render(<Conversation messages={[]} {...props} />);
    write('Can it be shorter?');
    expect(screen.getByRole('log').textContent).toContain('You · sending…Can it be shorter?');
    expect((screen.getByLabelText('Write to Veraah') as HTMLTextAreaElement).value).toBe('');

    const sent = onSend.mock.calls[0]![0];
    expect(sent.clientId).toMatch(/^[\w-]{8,64}$/);
    rerender(<Conversation messages={[saved(1, sent)]} {...props} />);
    arrive();
    await vi.waitFor(() => expect(screen.getByRole('log').textContent).not.toContain('sending'));
    expect(screen.getAllByText('Can it be shorter?')).toHaveLength(1);
  });

  it('says when a message didn’t go, and sends the same one again', async () => {
    const onSend = vi
      .fn<(message: CustomMessageInput) => Promise<void>>()
      .mockRejectedValueOnce(new ApiError('We couldn’t reach the shop. Please try again.'))
      .mockResolvedValueOnce();
    render(
      <Conversation
        messages={[]}
        me="customer"
        other="Veraah"
        loadPhoto={vi.fn()}
        onSend={onSend}
      />,
    );
    write('Hello');
    await screen.findByText('We couldn’t reach the shop. Please try again.');
    expect(screen.getByRole('log').textContent).toContain('You · not sent');

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await vi.waitFor(() => expect(onSend).toHaveBeenCalledTimes(2));
    expect(onSend.mock.calls[1]![0].clientId).toBe(onSend.mock.calls[0]![0].clientId);
    await vi.waitFor(() => expect(screen.queryByText('Hello')).toBeNull());
  });
});
