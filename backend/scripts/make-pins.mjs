/**
 * Writes backend/src/pins.json: the city and state of every PIN code in India.
 *
 *   node backend/scripts/make-pins.mjs <the "All India Pincode Directory" as a CSV file>
 *
 * The directory is India Post's, on https://data.gov.in (Government Open Data License - India). It gives
 * a district for each post office. Most districts are called like their main city; CITIES has the others.
 */
import { readFileSync, writeFileSync } from 'node:fs';

/** The name people write as their city: by district, or by the first digits of the PIN code. */
const CITIES = {
  AHMADABAD: 'Ahmedabad',
  'BENGALURU URBAN': 'Bengaluru',
  'EAST DISTRICT': 'Gangtok',
  'GAUTAM BUDDHA NAGAR': 'Noida',
  GANGANAGAR: 'Sri Ganganagar',
  'KAMRUP METRO': 'Guwahati',
  'KANPUR NAGAR': 'Kanpur',
  KHERI: 'Lakhimpur Kheri',
  'LAKSHADWEEP DISTRICT': 'Lakshadweep',
  'LEH LADAKH': 'Leh',
  'MUMBAI SUBURBAN': 'Mumbai',
  PONDICHERRY: 'Puducherry',
  'S.A.S NAGAR': 'Mohali',
  'SOUTH ANDAMANS': 'Port Blair',
  'SPSR NELLORE': 'Nellore',
  TUTICORIN: 'Thoothukudi',
  'WARANGAL URBAN': 'Warangal',
  'Y.S.R.': 'Kadapa',
};
const CITIES_BY_PIN = [
  [/^11/, 'Delhi'],
  [/^2013(0[68]|10)/, 'Greater Noida'],
  [/^4007/, 'Navi Mumbai'],
  [/^500/, 'Hyderabad'],
  [/^560/, 'Bengaluru'],
  [/^6820/, 'Kochi'],
  [/^7510/, 'Bhubaneswar'],
];

/** "TAMIL NADU" → "Tamil Nadu", as the address form writes states. */
const nameOf = (text) =>
  text
    .toLowerCase()
    .replace(/^the /, '')
    .replace(/(^|[\s(.-])[a-z]/g, (letter) => letter.toUpperCase())
    .replace(/ And /g, ' and ');

const [head, ...lines] = readFileSync(process.argv[2], 'utf8').trim().split(/\r?\n/);
const cells = (line) => line.slice(1, -1).split('","');
const columns = cells(head);
const [pinAt, districtAt, stateAt] = ['Pincode', 'District', 'StateName'].map((name) =>
  columns.indexOf(name),
);

/** PIN code → "state|district" → how many of its post offices are there. */
const offices = new Map();
for (const line of lines) {
  const row = cells(line);
  const [pin, district, state] = [row[pinAt], row[districtAt]?.trim(), row[stateAt]?.trim()];
  if (!/^[1-8]\d{5}$/.test(pin) || !/[A-Z]/i.test(district) || !/[A-Z]{3}/.test(state)) continue;
  const places = offices.get(pin) ?? offices.set(pin, new Map()).get(pin);
  const place = `${state}|${district}`;
  places.set(place, (places.get(place) ?? 0) + 1);
}

const places = {};
for (const pin of [...offices.keys()].sort()) {
  // A few offices are listed in the wrong district: most of them decide.
  const [[place]] = [...offices.get(pin)].sort((a, b) => b[1] - a[1]);
  const [state, district] = place.split('|');
  const city =
    CITIES_BY_PIN.find(([start]) => start.test(pin))?.[1] ??
    CITIES[district.toUpperCase()] ??
    nameOf(district);
  ((places[nameOf(state)] ??= {})[city] ??= []).push(Number(pin));
}

/** [400001, 400002, 400003, 400008] → "400001-400003 400008" */
const ranges = (pins) =>
  pins
    .reduce((found, pin) => {
      const last = found.at(-1);
      if (last?.[1] === pin - 1) last[1] = pin;
      else found.push([pin, pin]);
      return found;
    }, [])
    .map(([from, to]) => (from === to ? from : `${from}-${to}`))
    .join(' ');

for (const cities of Object.values(places)) {
  for (const city of Object.keys(cities)) cities[city] = ranges(cities[city]);
}
writeFileSync(new URL('../src/pins.json', import.meta.url), `${JSON.stringify(places, null, 2)}\n`);
console.log(`${offices.size} PIN codes`);
