/** The city and state of a PIN code, from India Post's directory. scripts/make-pins.mjs writes pins.json. */
import { readFileSync } from 'node:fs';
import type { Place } from '@/lib/pricing';

/** By state and city, the PIN codes, such as "400001-400014 400016". */
type Directory = Record<string, Record<string, string>>;

const places = new Map<number, Place>();
const directory = JSON.parse(
  readFileSync(new URL('./pins.json', import.meta.url), 'utf8'),
) as Directory;
for (const [state, cities] of Object.entries(directory)) {
  for (const [city, pins] of Object.entries(cities)) {
    const place = { city, state };
    for (const range of pins.split(' ')) {
      const [from, to = from] = range.split('-').map(Number) as [number, number?];
      for (let pin = from; pin <= to; pin += 1) places.set(pin, place);
    }
  }
}

/** Undefined for a PIN code that isn't in the directory. It may be new, so it isn't refused. */
export const placeOf = (pin: string): Place | undefined => places.get(Number(pin));
