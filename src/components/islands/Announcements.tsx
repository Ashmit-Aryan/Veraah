/**
 * Several announcements, one after another in the bar. They stop while the pointer or the keyboard is
 * on them, and the button stops them for good. Before this part of the page works, the first shows.
 */
import { useEffect, useState } from 'react';
import { Pause, Play } from '@/lib/icons';

/** How long each one shows. */
export const TURN_MS = 6000;

export default function Announcements({ texts }: { texts: string[] }) {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (paused || held) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') setCurrent((n) => (n + 1) % texts.length);
    }, TURN_MS);
    return () => clearInterval(timer);
  }, [paused, held, texts.length]);

  return (
    <div
      className="flex items-center gap-xs"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <ul className="grid">
        {texts.map((text, index) => (
          <li
            key={index}
            hidden={index !== current}
            className="[grid-area:1/1] motion-safe:animate-[fade-in_200ms_ease-out]"
          >
            {text}
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="-my-xs inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center"
        aria-label={paused ? 'Play the announcements' : 'Pause the announcements'}
        onClick={() => setPaused((p) => !p)}
      >
        {paused ? (
          <Play size={14} strokeWidth={1.5} aria-hidden="true" focusable="false" />
        ) : (
          <Pause size={14} strokeWidth={1.5} aria-hidden="true" focusable="false" />
        )}
      </button>
    </div>
  );
}
