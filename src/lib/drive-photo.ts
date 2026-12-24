/**
 * Photos kept on Google Drive. A share link opens a page, not a picture, so the shop takes the file's
 * ID out of it and asks Google for the picture itself.
 * shortcut: Google doesn't promise this address and may refuse it on busy days; keep the files on our
 * own server when that happens.
 */
const DRIVE_LINK =
  /^(?:https?:\/\/)?(?:drive\.google\.com|lh3\.googleusercontent\.com)\/(?:\S*[/?&])?(?:d\/|id=)([\w-]{20,})/;

/** What to store for a photo: a Drive link becomes the picture's address, anything else stays. */
export function photoAddress(typed: string): string {
  const id = DRIVE_LINK.exec(typed.trim())?.[1];
  return id ? `https://lh3.googleusercontent.com/d/${id}=w1000` : typed.trim();
}

/**
 * The only pictures the pages may load (astro.config.mjs): the shop's own and Google Drive's. No signs
 * that mean something in HTML, and no "\": browsers read "/\" as "//", the start of another website.
 */
export const isPhotoAddress = (src: string): boolean =>
  !/["'&<>\\]/.test(src) &&
  /^(?:\/(?!\/)|https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]+=w1000$)/.test(src);
