/**
 * Where to go after signing in. `?redirect=` comes from the address bar, so anyone can put
 * anything in it; only a plain path on this site is accepted, anything else falls back.
 */
export function safeRedirect(value: string | null | undefined, fallback = '/account/'): string {
  if (!value || !value.startsWith('/')) return fallback; // not a path ("https://…", "javascript:…")
  if (value.startsWith('//') || value.includes('\\')) return fallback; // "//evil.com" leaves the site
  if ([...value].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)) return fallback; // control characters
  if (value.startsWith('/account/login')) return fallback; // would loop back to this page
  return value;
}

/** The sign-in address that sends the shopper back to `path` afterwards. */
export function loginUrlFor(path: string): string {
  return `/account/login/?redirect=${encodeURIComponent(path)}`;
}
