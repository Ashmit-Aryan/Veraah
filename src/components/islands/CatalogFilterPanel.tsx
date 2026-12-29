/**
 * Filter groups for the CatalogExplorer: rendered in the sticky desktop rail
 * and again inside the mobile bottom sheet. Chips are toggle buttons
 * (`aria-pressed`); selecting several in one group means "any of".
 */
import type { CatalogFilters } from '@/lib/catalog-filter';
import { formatINR } from '@/lib/format';
import {
  PRICE_MAX,
  highestLabel,
  priceRange,
  priceRangeLabel,
  type PriceRange,
} from '@/lib/price-scale';
import { titleCase } from '@/lib/product-card';
import type { Length, Shape } from '@/lib/schemas';
import PriceSlider from './PriceSlider';

export interface FilterOptions {
  shapes: Shape[];
  lengths: Length[];
  colours: string[];
  finishes: string[];
}

interface Props {
  filters: CatalogFilters;
  options: FilterOptions;
  /** Tools have no shape/length/colour/finish, so only price shows. */
  showAttributes: boolean;
  onChange: (next: CatalogFilters) => void;
  /** Called many times while a price is dragged. */
  onPrice: (price: PriceRange | null) => void;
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

export default function CatalogFilterPanel({
  filters,
  options,
  showAttributes,
  onChange,
  onPrice,
}: Props) {
  const set = (patch: Partial<CatalogFilters>) => onChange({ ...filters, ...patch });

  const { min, max } = filters.price ?? { min: 0, max: PRICE_MAX };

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
        <div className="w-full">
          <p className="font-body text-body text-charcoal">{priceRangeLabel(filters.price)}</p>
          <PriceSlider
            thumbs={[
              {
                input: { 'aria-label': 'Lowest price' },
                price: min,
                text: formatINR(min),
                onPrice: (price) => onPrice(priceRange(price, max)),
              },
              {
                input: { 'aria-label': 'Highest price' },
                price: max,
                text: highestLabel(max),
                onPrice: (price) => onPrice(priceRange(min, price)),
              },
            ]}
          />
        </div>
      </Group>
    </div>
  );
}
