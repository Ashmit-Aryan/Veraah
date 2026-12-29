// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Announcements, { TURN_MS } from '../src/components/islands/Announcements';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const shown = () => screen.getAllByRole('listitem', { hidden: true }).find((li) => !li.hidden);

describe('Announcements', () => {
  it('shows them in turn, and stops while paused or held', () => {
    vi.useFakeTimers();
    render(<Announcements texts={['First', 'Second', 'Third']} />);
    expect(shown()?.textContent).toBe('First');
    act(() => vi.advanceTimersByTime(TURN_MS));
    expect(shown()?.textContent).toBe('Second');

    fireEvent.click(screen.getByRole('button', { name: 'Pause the announcements' }));
    act(() => vi.advanceTimersByTime(TURN_MS * 3));
    expect(shown()?.textContent).toBe('Second');

    fireEvent.click(screen.getByRole('button', { name: 'Play the announcements' }));
    act(() => vi.advanceTimersByTime(TURN_MS));
    expect(shown()?.textContent).toBe('Third');

    // On it with the keyboard: it waits, so it can be read.
    fireEvent.focus(screen.getByRole('button'));
    act(() => vi.advanceTimersByTime(TURN_MS * 2));
    expect(shown()?.textContent).toBe('Third');
    fireEvent.blur(screen.getByRole('button'));
    act(() => vi.advanceTimersByTime(TURN_MS));
    expect(shown()?.textContent).toBe('First');
  });
});
