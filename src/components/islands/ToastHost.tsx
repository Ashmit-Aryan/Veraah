/**
 * ToastHost — global polite live region. Mounted once in BaseLayout with
 * `client:load`, so every page gets it. Hydrates persisted stores after mount
 * and auto-dismisses toasts after 3.5 s.
 */
import { useEffect } from 'react';
import { useStore } from '@nanostores/react';
import { Check, CircleAlert, Info, X } from '@/lib/icons';
import { dismissToast, toastStore } from '@/stores/ui';
import { purgeStaleOrder } from '@/stores/orders';
import { hydrateStores } from '@/stores/persist';

export default function ToastHost() {
  const toast = useStore(toastStore);

  useEffect(() => {
    hydrateStores();
    purgeStaleOrder(); // a finished order shouldn't linger on the device after its hour
  }, []);

  useEffect(() => {
    if (!toast) return;
    const { id } = toast;
    const timer = window.setTimeout(() => dismissToast(id), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 bottom-lg z-50 flex justify-center px-base"
    >
      {toast && (
        <div
          key={toast.id}
          className="pointer-events-auto flex w-full max-w-[26rem] animate-fade-up items-start gap-sm rounded-md border border-champagne-gold bg-ivory px-base py-sm text-charcoal shadow-popover"
        >
          <span className="mt-2.5 shrink-0 text-burgundy" aria-hidden="true">
            {toast.tone === 'success' && <Check size={18} strokeWidth={1.5} />}
            {toast.tone === 'error' && <CircleAlert size={18} strokeWidth={1.5} />}
            {toast.tone === 'default' && <Info size={18} strokeWidth={1.5} />}
          </span>
          <p className="flex-1 py-xs font-body text-small text-charcoal">{toast.message}</p>
          <button
            type="button"
            className="btn-icon -my-xs -mr-sm shrink-0"
            aria-label="Dismiss notification"
            onClick={() => dismissToast(toast.id)}
          >
            <X size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
          </button>
        </div>
      )}
    </div>
  );
}
