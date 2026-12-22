/** Small pieces every admin screen shares. */
import type { ReactNode } from 'react';
import { ORDER_STATUS_LABELS } from '@/lib/account';
import type { Order } from '@/lib/schemas';
import { LoadFailed, type useLoad } from '../islands/useLoad';

export const card = 'rounded-md border border-blush-mauve bg-ivory p-base sm:p-lg';
export const cardTitle = 'font-display text-h3-mobile text-burgundy';
export const th =
  'px-sm py-xs text-left font-body text-eyebrow uppercase tracking-eyebrow text-charcoal-muted';
export const td =
  'border-t border-blush-mauve/60 px-sm py-sm align-middle font-body text-small text-charcoal';
export const link =
  'inline-flex min-h-[44px] items-center font-body text-small font-medium text-burgundy underline-offset-4 hover:underline';

const STATUS_TONE: Record<Order['status'], string> = {
  new: 'badge-new',
  packed: 'badge-soft',
  shipped: 'badge-soft',
  delivered: 'badge-success',
  cancelled: 'badge-error',
  refunded: 'badge-error',
};

export const StatusChip = ({ status }: { status: Order['status'] }) => (
  <span className={`badge ${STATUS_TONE[status]}`}>{ORDER_STATUS_LABELS[status]}</span>
);

export const Metric = ({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note?: string;
}) => (
  <div className={card}>
    <p className="font-body text-eyebrow tracking-eyebrow text-charcoal-muted uppercase">{label}</p>
    <p className="mt-xs font-display text-h3 text-burgundy">{value}</p>
    {note && <p className="mt-xs font-body text-small text-charcoal-muted">{note}</p>}
  </div>
);

/** What was loaded, or a loading line, or why it failed with a "Try again" button. */
export function Loaded<T>({
  from: { data, error, reload },
  children,
}: {
  from: ReturnType<typeof useLoad<T>>;
  children: (data: T) => ReactNode;
}) {
  return (
    <>
      {error && <LoadFailed error={error} onRetry={reload} />}
      {data !== undefined
        ? children(data)
        : !error && (
            <p role="status" className="font-body text-body">
              Loading…
            </p>
          )}
    </>
  );
}
