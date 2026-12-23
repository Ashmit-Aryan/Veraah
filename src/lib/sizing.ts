/** Size chart and the three measuring steps. Confirm the sizes against the real tips before launch. */

export interface SizeRow {
  size: number;
  /** Widest part of the natural nail, in millimetres. */
  widthMm: number;
  /** Fingers this size usually fits. */
  finger: string;
}

export const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const;

/** The size on each finger, thumb to pinky, in a set of XS to L. */
export const SET_FITS = {
  XS: [3, 6, 5, 7, 9],
  S: [2, 5, 4, 6, 9],
  M: [1, 5, 4, 6, 8],
  L: [0, 4, 3, 5, 7],
};

export const SIZE_CHART: SizeRow[] = [18, 17, 16, 15, 14, 13, 12, 11, 10, 9].map(
  (widthMm, size) => ({
    size,
    widthMm,
    finger: FINGERS.filter((_, i) => Object.values(SET_FITS).some((fit) => fit[i] === size)).join(
      ', ',
    ),
  }),
);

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
    text: 'Find the width closest to yours in the chart below. Write the size down for each finger, then pick the set that matches best: XS, S, M or L. If none does, choose Custom and give us a size for each finger.',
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
