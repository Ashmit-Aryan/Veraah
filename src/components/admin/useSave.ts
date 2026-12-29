/** Saving on every admin screen: one save at a time, and a message when it worked or didn't. */
import { useEffect, useRef, useState } from 'react';
import { ApiError, messageOf } from '@/lib/api';
import { whileBusy } from '@/lib/busy-button';
import { showToast } from '@/stores/ui';

/** `save` gives null once it is saved, or else what is wrong with each form field (often nothing). */
export function useSave() {
  const running = useRef(false);
  const [saving, setSaving] = useState(false);
  const save = async (
    action: () => Promise<unknown>,
    done: string,
  ): Promise<Record<string, string> | null> => {
    if (running.current) return {};
    running.current = true;
    setSaving(true);
    try {
      await whileBusy(action);
      showToast(done, 'success');
      return null;
    } catch (error) {
      showToast(messageOf(error), 'error');
      return error instanceof ApiError ? error.fields : {};
    } finally {
      running.current = false;
      setSaving(false);
    }
  };
  return { save, saving };
}

/** Asks before the page is left while there is something to lose. */
export function useWarnBeforeLeaving(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);
}
