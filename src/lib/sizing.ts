/** The size guide: its charts by tip shape and length, and the three measuring steps. */
import { CHART_SETS, type SizeChart } from './schemas';

export const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const;

/** The shapes and lengths of tips the shop starts with. The admin edits, adds and removes charts. */
const TIPS = {
  almond: ['long', 'medium', 'short'],
  coffin: ['long', 'medium', 'short'],
  stiletto: ['long', 'medium'],
} as const;

/** Every chart starts with the same numbers, until the owner has measured each kind of tip. */
export const FIRST_SIZE_CHARTS: SizeChart[] = Object.entries(TIPS).flatMap(([shape, lengths]) =>
  lengths.map((length) => ({
    shape,
    length,
    widths: [18, 17, 16, 15, 14, 13, 12, 11, 10, 9],
    sets: { XS: [3, 6, 5, 7, 9], S: [2, 5, 4, 6, 9], M: [1, 5, 4, 6, 8], L: [0, 4, 3, 5, 7] },
  })),
);

/** The fingers a size is on in at least one set of XS to L. */
export const fingersOf = ({ sets }: SizeChart, size: number) =>
  FINGERS.filter((_, i) => CHART_SETS.some((set) => sets[set][i] === size)).join(', ');

export const findChart = (charts: SizeChart[], shape?: string | null, length?: string | null) =>
  charts.find((chart) => chart.shape === shape && chart.length === length);

/** The size guide, open at the chart for these tips. */
export const sizeGuideFor = ({ shape, length }: Pick<SizeChart, 'shape' | 'length'>) =>
  `/sizing-guide/?shape=${encodeURIComponent(shape)}&length=${length}`;

export interface GuideStep {
  title: string;
  text: string;
  image: string;
}

export const MEASURE_STEPS: GuideStep[] = [
  {
    title: 'Measure each nail',
    text: 'Lay a soft tape or a ruler across the widest part of each bare nail, from one side edge to the other. Do it for all ten fingers: left and right hands can differ.',
    image: '/illustrations/sizing/step-01-measure.svg',
  },
  {
    title: 'Compare with the chart',
    text: 'Choose your nail shape and length below, then find the width closest to yours in the chart. Write the size down for each finger, then pick the set that matches best: XS, S, M or L. If none does, choose Custom and give us a size for each finger.',
    image: '/illustrations/sizing/step-02-compare.svg',
  },
  {
    title: 'Check the fit',
    text: 'A good fit sits just inside your cuticle line and side walls without overlapping skin. Not sure? Use the between-sizes tip.',
    image: '/illustrations/sizing/step-03-fit.svg',
  },
];

/** Said once here; the sizing guide's tip and the FAQ answer both use it. */
export const BETWEEN_SIZES_ADVICE =
  'Choose the larger one and gently file the sides to shape it. It is easier to file a nail narrower than to stretch it wider.';

export const BETWEEN_SIZES_TIP = `Between two sizes? ${BETWEEN_SIZES_ADVICE}`;
