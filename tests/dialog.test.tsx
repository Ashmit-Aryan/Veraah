// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import Modal from '../src/components/islands/Modal';

// jsdom has no layout, so useDialog's visibility filter would see no focusable elements.
HTMLElement.prototype.getClientRects = () => [new DOMRect()] as unknown as DOMRectList;

afterEach(cleanup);

function renderModal() {
  return (
    <Modal open onClose={() => {}} title="Size guide">
      <button type="button">First</button>
      <button type="button">Second</button>
    </Modal>
  );
}

describe('useDialog', () => {
  it('keeps focus where it is when the parent re-renders with a new onClose', () => {
    const { getByText, rerender } = render(renderModal());
    getByText('Second').focus();

    rerender(renderModal());

    expect(document.activeElement).toBe(getByText('Second'));
  });
});
