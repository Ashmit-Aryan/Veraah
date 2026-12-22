/** The shop's config reads build settings from here; in the backend they are simply not set. */
interface ImportMeta {
  readonly env?: Record<string, string | undefined>;
}
