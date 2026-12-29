/** A QR code, drawn here, so no other service learns what is in it. White around it, or scanners miss it. */
import { encode } from 'uqr';

export default function QrCode({ text, label }: { text: string; label: string }) {
  const { data, size } = encode(text, { ecc: 'M', border: 4 });
  const dots = data.flatMap((row, y) =>
    row.flatMap((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : [])),
  );
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="mx-auto w-full max-w-[15rem] rounded-xs max-sm:order-last sm:w-[15rem]"
    >
      <rect width={size} height={size} className="fill-ivory" />
      <path d={dots.join('')} className="fill-charcoal" />
    </svg>
  );
}
