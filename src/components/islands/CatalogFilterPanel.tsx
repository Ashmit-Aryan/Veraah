/**
 * Filter groups for the CatalogExplorer: rendered in the sticky desktop rail
 * and again inside the mobile bottom sheet. Chips are toggle buttons
 * (`aria-pressed`); selecting several in one group means "any of".
 */
import { PRICE_BUCKETS, type CatalogFilters, type PriceBucketId } from '@/lib/catalog-filter';
import { titleCase } from '@/lib/product-card';
import type { ColorFamily, Finish, Length, Shape } from '@/lib/schemas';

export interface FilterOptions {
  shapes: Shape[];
  lengths: Length[];
  colours: ColorFamily[];
  finishes: Finish[];
}

interface Props {
  filters: CatalogFilters;
  options: FilterOptions;
  /** Tools have no shape/length/colour/finish, so only price shows. */
  showAttributes: boolean;
  onChange: (next: CatalogFilters) => void;
}

function Group({ legend, children }: { legend: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t border-blush-mauve pt-md">
      <legend className="eyebrow float-left mb-sm w-full text-burgundy">{legend}</legend>
      <div className="clear-both flex flex-wrap gap-sm">{children}</div>
    </fieldset>
  );
}

function Chip({
  label,
  pressed,
  onClick,
}: {
  label: string;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} onClick={onClick}>
      {label}
    </button>
  );
}

const toggle = <T,>(list: T[], value: T): T[] =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

export default function CatalogFilterPanel({ filters, options, showAttributes, onChange }: Props) {
  const set = (patch: Partial<CatalogFilters>) => onChange({ ...filters, ...patch });

  return (
    <div className="flex flex-col gap-md">
      {showAttributes && (
        <>
          <Group legend="Shape">
            {options.shapes.map((shape) => (
              <Chip
                key={shape}
                label={titleCase(shape)}
                pressed={filters.shapes.includes(shape)}
                onClick={() => set({ shapes: toggle(filters.shapes, shape) })}
              />
            ))}
          </Group>
          <Group legend="Length">
            {options.lengths.map((length) => (
              <Chip
                key={length}
                label={titleCase(length)}
                pressed={filters.lengths.includes(length)}
                onClick={() => set({ lengths: toggle(filters.lengths, length) })}
              />
            ))}
          </Group>
          <Group legend="Colour">
            {options.colours.map((colour) => (
              <Chip
                key={colour}
                label={titleCase(colour)}
                pressed={filters.colours.includes(colour)}
                onClick={() => set({ colours: toggle(filters.colours, colour) })}
              />
            ))}
          </Group>
          <Group legend="Finish">
            {options.finishes.map((finish) => (
              <Chip
                key={finish}
                label={titleCase(finish)}
                pressed={filters.finishes.includes(finish)}
                onClick={() => set({ finishes: toggle(filters.finishes, finish) })}
              />
            ))}
          </Group>
        </>
      )}
      <Group legend="Price">
        {PRICE_BUCKETS.map((bucket) => (
          <Chip
            key={bucket.id}
            label={bucket.label}
            pressed={filters.price === bucket.id}
            onClick={() =>
              set({ price: filters.price === bucket.id ? null : (bucket.id as PriceBucketId) })
            }
          />
        ))}
      </Group>
    </div>
  );
}
