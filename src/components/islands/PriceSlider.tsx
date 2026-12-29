/**
 * PriceSlider — ₹0 to ₹50,000 (src/lib/price-scale.ts), with one thumb or two. Each thumb is the
 * browser's own range input, so keys, touch and screen readers work by themselves. Two of them lie on
 * top of each other, where only the thumbs can be grabbed; a tap on the line moves the nearest one.
 */
import { useRef, type InputHTMLAttributes, type MouseEvent } from 'react';
import { PRICE_MAX, PRICE_STOPS, nearestThumb, stopFor } from '@/lib/price-scale';

const LAST = PRICE_STOPS.length - 1;
/** Half a thumb, as in global.css: its middle can't reach the ends of the line. */
const HALF = 22;

interface Thumb {
  /** Its name, or what links it to a label and an error. */
  input: InputHTMLAttributes<HTMLInputElement>;
  /** In rupees. */
  price: number;
  /** The price in words, for screen readers. */
  text: string;
  onPrice: (price: number) => void;
}

/** How far the middle of a thumb is from the start of the slider, or for `LAST - stop` from its end. */
const middleOf = (stop: number) => `calc(${HALF}px + (100% - ${2 * HALF}px) * ${stop / LAST})`;

/** Thumbs from low to high. They can meet, but not cross. */
export default function PriceSlider({ thumbs }: { thumbs: [Thumb] | [Thumb, Thumb] }) {
  const stops = thumbs.map(({ price }) => stopFor(price));
  const pair = thumbs.length === 2;
  const pressedLine = useRef(false);

  function move(index: number, stop: number) {
    if (stop === stops[index]) return;
    // The other thumb's price, not its stop: a link can hold a price between two stops.
    const lowest = thumbs[index - 1]?.price ?? 0;
    const highest = thumbs[index + 1]?.price ?? PRICE_MAX;
    const price = Math.min(Math.max(PRICE_STOPS[stop]!, lowest), highest);
    if (price !== thumbs[index]!.price) thumbs[index]!.onPrice(price);
  }

  function tapLine(event: MouseEvent<HTMLDivElement>) {
    if (!pressedLine.current) return; // the end of dragging a thumb
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - left - HALF) / (width - 2 * HALF);
    const stop = Math.min(Math.max(Math.round(share * LAST), 0), LAST);
    move(nearestThumb(stops, stop), stop);
  }

  return (
    <div
      className="price-slider"
      data-pair={pair || undefined}
      role="presentation"
      onPointerDown={(event) => {
        pressedLine.current = pair && !(event.target instanceof HTMLInputElement);
      }}
      onClick={tapLine}
    >
      <span className="price-slider-line" />
      <span
        className="price-slider-line price-slider-chosen"
        style={{
          left: pair ? middleOf(stops[0]!) : undefined, // one thumb: from the start of the line
          right: middleOf(LAST - stops.at(-1)!),
        }}
      />
      {thumbs.map(({ input, text }, index) => (
        <input
          key={index}
          {...input}
          type="range"
          min={0}
          max={LAST}
          step={1}
          value={stops[index]}
          aria-valuetext={text}
          onChange={(event) => move(index, Number(event.target.value))}
          // Where both meet, the one on top must be able to move away.
          style={index === 0 && stops[0]! > LAST / 2 ? { zIndex: 1 } : undefined}
        />
      ))}
    </div>
  );
}
