// @ts-check
/** Where the backend is. One place, because the pages call it and the CSP must allow exactly it. */

/** @param {string | undefined} configured PUBLIC_API_URL; without it, the backend on this computer. */
export const backendUrl = (configured) =>
  (configured || 'http://localhost:4500').replace(/\/+$/, '');
