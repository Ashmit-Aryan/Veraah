/** Size chart and the three measuring steps. Draft widths: confirm against the real tips before launch. */

export interface SizeRow {
  size: number;
  /** Widest part of the natural nail, in millimetres. */
  widthMm: number;
  /** Fingers this size usually fits. */
  finger: string;
}

export const SIZE_CHART: SizeRow[] = [
  { size: 0, widthMm: 18, finger: 'Thumb (wide)' },
  { size: 1, widthMm: 17, finger: 'Thumb' },
  { size: 2, widthMm: 16, finger: 'Thumb or index (narrow thumb, wide index)' },
  { size: 3, widthMm: 15, finger: 'Index or middle' },
  { size: 4, widthMm: 14, finger: 'Middle or ring' },
  { size: 5, widthMm: 13, finger: 'Ring' },
  { size: 6, widthMm: 12, finger: 'Ring or pinky (wide)' },
  { size: 7, widthMm: 11, finger: 'Pinky (wide)' },
  { size: 8, widthMm: 10, finger: 'Pinky' },
  { size: 9, widthMm: 9, finger: 'Pinky (narrow)' },
];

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
    text: 'Find the width closest to yours in the chart below. Write the size down for each finger.',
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
