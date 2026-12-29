/** Admin size guide: the widths and the sets of each kind of tip, one chart at a time. */
import { useState, type SyntheticEvent } from 'react';
import { getProductOptions, getSizeCharts, saveSizeCharts } from '@/lib/api';
import { titleCase } from '@/lib/product-card';
import { CHART_SETS, LENGTHS, type Length, type SizeChart } from '@/lib/schemas';
import { findChart, FINGERS, sizeGuideFor } from '@/lib/sizing';
import { ErrorText, focusFirstInvalid } from '../islands/formKit';
import { useLoad } from '../islands/useLoad';
import AdminGate from './AdminGate';
import { AdminSkeleton } from './AdminSkeleton';
import { card, cardTitle, link, Loaded } from './parts';
import { useSave, useWarnBeforeLeaving } from './useSave';

export default function AdminSizes() {
  return (
    <AdminGate loading="form">
      <Charts />
    </AdminGate>
  );
}

function Charts() {
  const loaded = useLoad('sizes', () => Promise.all([getSizeCharts(), getProductOptions()]));
  return (
    <Loaded from={loaded} shapes={<AdminSkeleton kind="form" />}>
      {([charts, options]) => <Editor saved={charts} shapes={options.shape} />}
    </Loaded>
  );
}

const nameOf = ({ shape, length }: Pick<SizeChart, 'shape' | 'length'>) =>
  `${titleCase(shape)}, ${length}`;
const isSame = (a: SizeChart, b: SizeChart) => a.shape === b.shape && a.length === b.length;

function Editor({ saved, shapes }: { saved: SizeChart[]; shapes: string[] }) {
  const { save: send, saving } = useSave();
  const [charts, setCharts] = useState(saved);
  const [index, setIndex] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [unsaved, setUnsaved] = useState(false);
  const [adding, setAdding] = useState({ shape: shapes[0]!, length: LENGTHS[0] as Length });
  useWarnBeforeLeaving(unsaved);

  const chart = charts[index]!;
  const sameShape = charts.filter((c) => c.shape === chart.shape);
  const change = (next: SizeChart[]) => {
    setErrors({}); // they are numbered by place
    setUnsaved(true);
    setCharts(next);
  };
  const edit = (changes: Partial<SizeChart>) =>
    change(charts.map((c, i) => (i === index ? { ...c, ...changes } : c)));

  const save = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const problems = await send(() => saveSizeCharts(charts), 'Saved the size guide');
    if (!problems) {
      setErrors({});
      setUnsaved(false);
      return;
    }
    // The mistake may be in a chart that isn't open.
    const at = Number.parseInt(Object.keys(problems)[0] ?? '', 10);
    if (charts[at]) setIndex(at);
    focusFirstInvalid(() => setErrors(problems), form);
  };

  return (
    <form
      noValidate
      aria-label="Size guide"
      className="flex max-w-[52rem] flex-col gap-lg"
      onSubmit={(event) => void save(event)}
    >
      <fieldset>
        <legend className="field-label">Chart</legend>
        <div className="flex flex-wrap gap-sm">
          {charts.map((c, i) => (
            <button
              key={nameOf(c)}
              type="button"
              className="chip"
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
            >
              {nameOf(c)}
            </button>
          ))}
        </div>
      </fieldset>

      <section className={`${card} flex min-w-0 flex-col gap-lg`} aria-labelledby="chart-name">
        <h2 id="chart-name" className={cardTitle}>
          {nameOf(chart)}
        </h2>
        <fieldset>
          <legend className="field-label">Width of each size in mm, from 0 (widest)</legend>
          <div className="grid grid-cols-2 gap-md sm:grid-cols-5">
            {chart.widths.map((width, size) => {
              const id = `width-${size}`;
              const error = errors[`${index}.widths.${size}`];
              return (
                <div key={size}>
                  <label htmlFor={id} className="font-body text-small text-charcoal-muted">
                    Size {size}
                  </label>
                  <input
                    id={id}
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    className="field-input"
                    // NaN while it is empty: the server says what is wrong with it.
                    value={Number.isFinite(width) ? width : ''}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${id}-error` : undefined}
                    onChange={({ target }) =>
                      edit({
                        widths: chart.widths.map((w, i) => (i === size ? target.valueAsNumber : w)),
                      })
                    }
                  />
                  <ErrorText id={`${id}-error`} message={error} />
                </div>
              );
            })}
          </div>
        </fieldset>

        {CHART_SETS.map((set) => (
          <fieldset key={set}>
            <legend className="field-label">The five sizes in a set {set}</legend>
            <div className="grid grid-cols-5 gap-xs sm:gap-md">
              {FINGERS.map((finger, i) => (
                <label key={finger} className="font-body text-small text-charcoal-muted">
                  {finger}
                  <select
                    className="field-input px-xs"
                    aria-label={`${finger}, set ${set}`}
                    value={chart.sets[set][i]}
                    onChange={({ target }) =>
                      edit({
                        sets: {
                          ...chart.sets,
                          [set]: chart.sets[set].map((s, n) =>
                            n === i ? Number(target.value) : s,
                          ),
                        },
                      })
                    }
                  >
                    {chart.widths.map((_, size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </fieldset>
        ))}

        <div className="flex flex-wrap items-center gap-md">
          {sameShape.length > 1 && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() =>
                change(
                  charts.map((c) =>
                    c.shape === chart.shape ? { ...c, widths: chart.widths, sets: chart.sets } : c,
                  ),
                )
              }
            >
              Use these numbers for every length of {chart.shape}
            </button>
          )}
          {!unsaved && (
            <a className={link} href={sizeGuideFor(chart)} target="_blank" rel="noopener">
              See it in the shop<span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
          <button
            type="button"
            className="btn btn-text"
            disabled={charts.length === 1}
            onClick={() => {
              change(charts.filter((c) => !isSame(c, chart)));
              setIndex(0);
            }}
          >
            Remove this chart
          </button>
        </div>
      </section>

      <fieldset className={`${card} min-w-0`}>
        <legend className="sr-only">Add a chart</legend>
        <p className={cardTitle}>Another kind of tip</p>
        <p className="mt-xs font-body text-small text-charcoal-muted">
          The new chart starts with the numbers of {nameOf(chart)}.
        </p>
        <div className="mt-md flex flex-wrap items-end gap-md">
          <label className="field-label">
            Shape
            <select
              className="field-input"
              value={adding.shape}
              onChange={({ target }) => setAdding({ ...adding, shape: target.value })}
            >
              {shapes.map((shape) => (
                <option key={shape} value={shape}>
                  {titleCase(shape)}
                </option>
              ))}
            </select>
          </label>
          <label className="field-label">
            Length
            <select
              className="field-input"
              value={adding.length}
              onChange={({ target }) => setAdding({ ...adding, length: target.value as Length })}
            >
              {LENGTHS.map((length) => (
                <option key={length} value={length}>
                  {titleCase(length)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={Boolean(findChart(charts, adding.shape, adding.length))}
            onClick={() => {
              change([...charts, { ...chart, ...adding }]);
              setIndex(charts.length);
            }}
          >
            Add this chart
          </button>
        </div>
      </fieldset>

      <button type="submit" className="btn btn-primary self-start" disabled={saving}>
        Save size guide
      </button>
    </form>
  );
}
