/**
 * Formatting helpers shared by Astro pages, React islands and tests.
 */

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata', // the shop's time zone, so a night order shows the right day
});

/** Format whole rupees in Indian digit grouping: 1299 → "₹1,299". */
export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  return inrFormatter.format(Math.round(amount));
}

/** Format an ISO date (`2026-12-15`) or Date as "15 Dec 2026", in the shop's India time zone. */
export function formatDate(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  return dateFormatter.format(date);
}

const timeFormatter = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Asia/Kolkata',
});

/** The time of an ISO date in India, as "4:15 pm". */
export const formatTime = (iso: string): string => timeFormatter.format(new Date(iso));

// "en-CA" prints dates as YYYY-MM-DD.
const isoDateFormatter = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Kolkata',
});

// A time with no zone ("2026-12-15T23:00", as a datetime-local input gives, or "2026-12-15 23:00")
// would be read in the machine's own zone; read it as India time instead so every machine agrees.
const NO_TIME_ZONE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;

/**
 * Build an ISO date (YYYY-MM-DD) in India time, matching `formatDate`. A string with a time but
 * no zone is read as India time; strings with Z or an offset keep their meaning.
 */
export function toIsoDate(value: string | Date = new Date()): string {
  const date =
    typeof value === 'string'
      ? new Date(NO_TIME_ZONE.test(value) ? `${value.replace(' ', 'T')}+05:30` : value)
      : value;
  if (Number.isNaN(date.getTime())) return '';
  return isoDateFormatter.format(date);
}

/** Rough reading time from Markdown/plain text, at 200 words per minute (minimum 1). */
export function readingTime(text: string): number {
  const plain = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*_`~\-[\]()!]/g, ' ');
  const words = plain.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

/** "Rosé" → "Rose". */
export const withoutAccents = (text: string): string =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Join conditional class names. */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

/** "1 set" / "2 sets" style count labels. */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
