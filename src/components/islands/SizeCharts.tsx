/** SizeCharts — the sizing guide's numbers for the tip shape and length the shopper chooses. */
import { useState } from 'react';
import { titleCase } from '@/lib/product-card';
import { CHART_SETS, LENGTHS, type SizeChart } from '@/lib/schemas';
import { findChart, FINGERS, fingersOf, sizeGuideFor } from '@/lib/sizing';

interface Props {
  charts: SizeChart[];
  /** What the address asks for. */
  shape?: string | null;
  length?: string | null;
}

const heading = 'px-xs py-sm font-medium sm:px-md';
const tableBox = 'mt-md overflow-x-auto rounded-md border border-blush-mauve';

export default function SizeCharts({ charts, shape, length }: Props) {
  // The same shape is closer than nothing: its tips are cut alike.
  const [chart, setChart] = useState(
    () => findChart(charts, shape, length) ?? charts.find((c) => c.shape === shape) ?? charts[0]!,
  );
  const [chosen, setChosen] = useState(false);
  const missing = !chosen && shape && length && !findChart(charts, shape, length);
  const name = `${titleCase(chart.shape)}, ${chart.length}`;

  const show = (next: SizeChart) => {
    setChart(next);
    setChosen(true);
    // So the address can be shared, and a reload shows the same.
    window.history.replaceState(null, '', sizeGuideFor(next));
  };

  const shapes = [...new Set(charts.map((c) => c.shape))];
  const groups = [
    {
      legend: 'Shape',
      options: shapes.map((value) => ({
        label: titleCase(value),
        pressed: value === chart.shape,
        chart:
          findChart(charts, value, chart.length) ?? charts.find((c) => c.shape === value) ?? chart,
      })),
    },
    {
      legend: 'Length',
      options: LENGTHS.flatMap((value) => {
        const found = findChart(charts, chart.shape, value);
        return found
          ? [{ label: titleCase(value), pressed: value === chart.length, chart: found }]
          : [];
      }),
    },
  ];

  return (
    <>
      <div className="mt-lg flex flex-col gap-md sm:flex-row sm:gap-xl">
        {groups.map(({ legend, options }) => (
          <fieldset key={legend}>
            <legend className="eyebrow mb-sm text-burgundy">{legend}</legend>
            <div className="flex flex-wrap gap-sm">
              {options.map((option) => (
                <button
                  key={option.label}
                  type="button"
                  className="chip"
                  aria-pressed={option.pressed}
                  onClick={() => show(option.chart)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <p className="mt-md font-body text-body text-charcoal-muted" aria-live="polite">
        {missing && `We have no chart for ${shape}, ${length} yet. `}
        Showing sizes for <strong className="font-medium text-burgundy">{name}</strong>.
      </p>

      <h3 className="mt-xl font-display text-h3-mobile text-burgundy sm:text-h3">Sizes 0 to 9</h3>
      <div className={tableBox}>
        <table className="w-full min-w-[22rem] border-collapse text-left font-body text-body">
          <caption className="sr-only">
            Nail width in millimetres and the fingers each size usually fits
          </caption>
          <thead className="bg-ivory text-small tracking-button text-charcoal-muted uppercase">
            <tr>
              {['Size', 'Nail width', 'Usually fits'].map((text) => (
                <th key={text} scope="col" className="px-md py-sm font-medium">
                  {text}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chart.widths.map((width, size) => (
              <tr key={size} className="border-t border-blush-mauve">
                <th scope="row" className="px-md py-sm font-medium text-burgundy tabular-nums">
                  {size}
                </th>
                <td className="px-md py-sm tabular-nums">{width} mm</td>
                <td className="px-md py-sm text-charcoal-muted">{fingersOf(chart, size) || '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="mt-xl font-display text-h3-mobile text-burgundy sm:text-h3">
        What XS, S, M and L fit
      </h3>
      <p className="mt-sm max-w-prose font-body text-body text-charcoal-muted">
        Choose the row that is closest to your own nails. Each box shows the size, then its width.
      </p>
      <div className={tableBox}>
        <table className="w-full border-collapse text-left font-body text-body">
          <caption className="sr-only">Size and nail width on each finger for sets XS to L</caption>
          <thead className="bg-ivory text-small text-charcoal-muted">
            <tr>
              {['Set', ...FINGERS].map((text) => (
                <th key={text} scope="col" className={heading}>
                  {text}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CHART_SETS.map((set) => (
              <tr key={set} className="border-t border-blush-mauve">
                <th scope="row" className={`${heading} text-burgundy`}>
                  {set}
                </th>
                {chart.sets[set].map((size, i) => (
                  <td key={FINGERS[i]} className="px-xs py-sm tabular-nums sm:px-md">
                    {size}{' '}
                    <span className="block text-small whitespace-nowrap text-charcoal-muted">
                      {chart.widths[size]} mm
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
