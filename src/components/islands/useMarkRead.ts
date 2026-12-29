/**
 * Tells the backend which messages an open page shows, so that the next one sends no email: the
 * reader saw it come in. Only while the tab is in view.
 */
import { useEffect, useRef } from 'react';
import type { CustomMessage } from '@/lib/schemas';

export function useMarkRead(
  messages: CustomMessage[] | undefined,
  reader: CustomMessage['sender'],
  mark: (last: number) => Promise<unknown>,
) {
  const told = useRef(0);
  const marks = useRef(mark);
  useEffect(() => {
    marks.current = mark;
  });
  // The newest message from the other side.
  const last = messages?.findLast((message) => message.sender !== reader)?.id ?? 0;

  useEffect(() => {
    const tell = () => {
      if (document.visibilityState !== 'visible' || last <= told.current) return;
      told.current = last;
      // If it fails, an email may come that wasn't needed; nothing else.
      marks.current(last).catch(() => {});
    };
    tell();
    document.addEventListener('visibilitychange', tell);
    return () => document.removeEventListener('visibilitychange', tell);
  }, [last]);
}
