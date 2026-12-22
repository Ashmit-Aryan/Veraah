/**
 * A random id for the order being placed. It stays the same in this tab until the order is placed,
 * also after a reload, so a double click or a retry after a lost connection buys once.
 */
const NAME = 'veraah:order-key';
let memory: string | null = null; // when the browser keeps nothing

export function orderKey(): string {
  try {
    memory = sessionStorage.getItem(NAME) ?? memory;
  } catch {
    // Storage is blocked: the key lives as long as the page.
  }
  // getRandomValues also works on plain http (a phone on the local network); randomUUID doesn't.
  memory ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  try {
    sessionStorage.setItem(NAME, memory);
  } catch {
    // As above.
  }
  return memory;
}

/** The next order is a new one. */
export function forgetOrderKey(): void {
  memory = null;
  try {
    sessionStorage.removeItem(NAME);
  } catch {
    // As above.
  }
}
