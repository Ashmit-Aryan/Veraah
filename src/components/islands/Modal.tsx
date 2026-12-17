/**
 * Modal — accessible dialog primitive for later flows (size guide, review
 * forms, lookbook). Focus trap, Escape, backdrop click, scroll lock and focus
 * return come from useDialog.
 */
import { useId, useRef, type ReactNode } from 'react';
import { X } from '@/lib/icons';
import { useDialog } from './useDialog';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}

export default function Modal({ open, onClose, title, children, footer }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialog(open, onClose, panelRef);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-base">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close dialog"
        className="absolute inset-0 cursor-default bg-deep-oxblood/60"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-[28rem] animate-fade-up overflow-y-auto rounded-lg border border-champagne-gold bg-ivory p-lg shadow-popover focus:outline-none"
      >
        <div className="flex items-start justify-between gap-md">
          <h2 id={titleId} className="font-display text-h3 text-burgundy">
            {title}
          </h2>
          <button
            type="button"
            className="btn-icon -mt-sm -mr-sm shrink-0"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={20} strokeWidth={1.5} aria-hidden="true" focusable="false" />
          </button>
        </div>
        <div className="mt-md font-body text-body text-charcoal">{children}</div>
        {footer && (
          <div className="mt-lg flex flex-col-reverse gap-sm sm:flex-row sm:justify-end">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
