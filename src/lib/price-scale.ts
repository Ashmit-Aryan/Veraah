/**
 * The scale of the price sliders (the shop's filter and the custom order's budget): ₹0 to ₹50,000,
 * with small steps where most prices are, so a cheap price is easy to hit. A slider moves over the
 * numbers of these stops, not over rupees.
 */
import { formatINR } from '@/lib/format';

export const PRICE_MAX = 50_000;

const steps = (from: number, to: number, step: number) =>
  Array.from({ length: (to - from) / step }, (_, i) => from + (i + 1) * step);

export const PRICE_STOPS: readonly number[] = [
  0,
  ...steps(0, 5000, 100),
  ...steps(5000, 10_000, 500),
  ...steps(10_000, PRICE_MAX, 2500),
];

/** The stop nearest to a price. A link can hold a price between two stops. */
export function stopFor(price: number): number {
  let nearest = 0;
  PRICE_STOPS.forEach((stop, i) => {
    if (Math.abs(stop - price) < Math.abs(PRICE_STOPS[nearest]! - price)) nearest = i;
  });
  return nearest;
}

/** Which thumb goes to `stop` when the line is tapped there: the nearest one. */
export function nearestThumb(thumbs: readonly number[], stop: number): number {
  let nearest = 0;
  thumbs.forEach((thumb, i) => {
    const closer = Math.abs(thumb - stop) - Math.abs(thumbs[nearest]! - stop);
    // Both in one place: only the later one can go up.
    if (closer < 0 || (closer === 0 && stop > thumb)) nearest = i;
  });
  return nearest;
}

/** Whole rupees, both included. A `max` of PRICE_MAX has no upper limit. */
export interface PriceRange {
  min: number;
  max: number;
}

/** The range to filter by; null when it leaves nothing out. */
export function priceRange(min: number, max: number): PriceRange | null {
  return min <= 0 && max >= PRICE_MAX ? null : { min, max: Math.min(max, PRICE_MAX) };
}

export const inPriceRange = (price: number, { min, max }: PriceRange): boolean =>
  price >= min && (max >= PRICE_MAX || price <= max);

/** "₹50,000+" at the top end, where nothing is too dear. */
export const highestLabel = (max: number): string =>
  `${formatINR(max)}${max >= PRICE_MAX ? '+' : ''}`;

export function priceRangeLabel(range: PriceRange | null): string {
  const { min, max } = range ?? { min: 0, max: PRICE_MAX };
  return `${formatINR(min)} – ${highestLabel(max)}`;
}

/** The choices from before the slider that don't read as a range; links with them are still around. */
const OLD_RANGES = new Map([
  ['under-1200', '0-1199'],
  ['1400-up', `1400-${PRICE_MAX}`],
]);

/** The `price` of a link ("800-2500"), or null when it is missing or makes no sense. */
export function parsePriceRange(raw: string | null): PriceRange | null {
  const [, low, high] = /^(\d{1,6})-(\d{1,6})$/.exec(OLD_RANGES.get(raw ?? '') ?? raw ?? '') ?? [];
  const min = Number(low);
  const max = Number(high);
  return min <= max && min <= PRICE_MAX ? priceRange(min, max) : null; // not for NaN either
}
