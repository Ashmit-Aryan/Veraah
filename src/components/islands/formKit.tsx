/**
 * The parts every validated form shares: one message per field, focus on the first invalid field,
 * the error line with its icon, and the "received" card. Used by the contact, review, custom order,
 * return and tracking forms.
 */
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Check, CircleAlert } from '@/lib/icons';

/** The first message for each field, from Zod issues. */
export function firstIssues<F extends string>(
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
): Partial<Record<F, string>> {
  const errors: Partial<Record<F, string>> = {};
  for (const issue of issues) errors[issue.path[0] as F] ??= issue.message;
  return errors;
}

/**
 * After the error attributes render, move focus to the first invalid field. When the errors come
 * from the backend, pass what shows them as `show`: after a wait React may draw them too late.
 * A page with several forms passes its own as `form`, so an older error elsewhere isn't chosen.
 */
export function focusFirstInvalid(show?: () => void, form: ParentNode = document): void {
  if (show) flushSync(show);
  requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}

/** A field's error (linked by `id`), or with `alert` a form-level failure that is announced. */
export function ErrorText({
  id,
  message,
  alert = false,
}: {
  id?: string;
  message?: string;
  alert?: boolean;
}) {
  if (!message) return null;
  return (
    <p id={id} role={alert ? 'alert' : undefined} className="field-error flex items-center gap-xs">
      <CircleAlert
        size={16}
        strokeWidth={1.5}
        aria-hidden="true"
        focusable="false"
        className="text-error"
      />
      {message}
    </p>
  );
}

/** The card that replaces a form once it is sent. */
export function SentCard({
  title,
  heading: Heading = 'h2',
  children,
}: {
  title: string;
  heading?: 'h2' | 'h3';
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      className="rounded-md border border-champagne-gold/60 bg-ivory p-lg text-center"
    >
      <Check
        size={28}
        strokeWidth={1.5}
        aria-hidden="true"
        focusable="false"
        className="mx-auto text-success"
      />
      <Heading className="mt-sm font-display text-h3-mobile text-burgundy sm:text-h3">
        {title}
      </Heading>
      {children}
    </div>
  );
}
