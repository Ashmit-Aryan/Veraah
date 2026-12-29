/**
 * The button that was pressed shows that it is working (`.btn[aria-busy]` in global.css), also when
 * other buttons next to it wait for the same thing. Nothing else has to know which one it was.
 */
let pressed: Element | null = null;
if (typeof document !== 'undefined') {
  // Before any other listener. Enter in a form presses its button too.
  document.addEventListener(
    'click',
    (event) => {
      pressed = event.target instanceof Element ? event.target.closest('button') : null;
      // Only what starts at once was started by this press.
      setTimeout(() => (pressed = null));
    },
    { capture: true },
  );
}

/** Runs the work a press started. Call it in the press itself, before anything waits. */
export async function whileBusy<T>(work: () => Promise<T>): Promise<T> {
  const button = pressed;
  button?.setAttribute('aria-busy', 'true');
  try {
    return await work();
  } finally {
    button?.removeAttribute('aria-busy');
  }
}
