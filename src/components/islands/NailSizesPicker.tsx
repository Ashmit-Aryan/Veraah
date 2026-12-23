/** NailSizesPicker — a size for each of the ten fingers, for a set in the size "Custom". */
import { FINGERS } from '@/lib/sizing';
import type { HandSizes, NailSizes } from '@/lib/schemas';
import { ErrorText } from './formKit';

const HANDS = ['left', 'right'] as const;
type Hand = (typeof HANDS)[number];
export type PickedSizes = Record<Hand, Partial<HandSizes>>;

export const NO_SIZES: PickedSizes = { left: {}, right: {} };

export default function NailSizesPicker({
  picked,
  onChange,
  showMissing,
}: {
  picked: PickedSizes;
  onChange: (picked: PickedSizes) => void;
  /** After a try to buy: mark the fingers that have no size yet. */
  showMissing: boolean;
}) {
  const sizeOf = (hand: Hand, finger: (typeof FINGERS)[number]) =>
    picked[hand][finger.toLowerCase() as keyof HandSizes];
  const missing = HANDS.some((hand) => FINGERS.some((f) => sizeOf(hand, f) === undefined));

  return (
    <div className="flex flex-col gap-md rounded-md border border-blush-mauve bg-ivory p-md">
      <p className="font-body text-small text-charcoal-muted">
        Choose a size from 0 (widest) to 9 (smallest) for each finger. The size guide shows how to
        measure.
      </p>
      {HANDS.map((hand) => (
        <fieldset key={hand}>
          <legend className="field-label">{hand === 'left' ? 'Left hand' : 'Right hand'}</legend>
          <div className="grid grid-cols-5 gap-xs">
            {FINGERS.map((finger) => {
              const size = sizeOf(hand, finger);
              return (
                <label key={finger} className="text-xs font-body text-charcoal-muted">
                  {finger}
                  <select
                    className="field-input mt-xs px-xs"
                    aria-label={`${finger}, ${hand} hand`}
                    value={size ?? ''}
                    aria-invalid={showMissing && size === undefined ? true : undefined}
                    aria-describedby={
                      showMissing && size === undefined ? 'nail-sizes-error' : undefined
                    }
                    onChange={(event) => {
                      const { value } = event.target;
                      onChange({
                        ...picked,
                        [hand]: {
                          ...picked[hand],
                          [finger.toLowerCase()]: value === '' ? undefined : Number(value),
                        },
                      } as NailSizes);
                    }}
                  >
                    <option value="">–</option>
                    {Array.from({ length: 10 }, (_, n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      {showMissing && missing && (
        <ErrorText id="nail-sizes-error" alert message="Choose a size for all ten fingers" />
      )}
    </div>
  );
}
