/** An order's progress steps (placed → delivered), done steps ticked. */
import { Check } from '@/lib/icons';
import type { OrderTimelineStep } from '@/lib/schemas';

export default function OrderTimeline({ steps }: { steps: OrderTimelineStep[] }) {
  return (
    <ol className="mt-lg flex flex-col gap-xs font-body text-body" aria-label="Order progress">
      {steps.map((step) => (
        <li
          key={step.step}
          className={`flex items-center gap-sm ${step.done ? 'text-charcoal' : 'text-charcoal-muted'}`}
        >
          {step.done ? (
            <Check
              size={16}
              strokeWidth={1.5}
              aria-hidden="true"
              focusable="false"
              className="text-success"
            />
          ) : (
            <span
              className="inline-block h-4 w-4 rounded-full border border-blush-mauve"
              aria-hidden="true"
            />
          )}
          <span>
            {step.label}
            <span className="sr-only">{step.done ? ' (done)' : ' (not yet)'}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
