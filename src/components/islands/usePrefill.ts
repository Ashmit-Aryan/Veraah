/**
 * Puts the signed-in person's details into a form, once. Only empty fields are filled, and a guest's
 * form stays empty.
 */
import { useEffect, useRef } from 'react';
import { getMe } from '@/lib/api';

export interface Known {
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
}

export function usePrefill(fill: (known: Known) => void) {
  const latest = useRef(fill);
  useEffect(() => {
    latest.current = fill;
  });
  useEffect(() => {
    let gone = false;
    getMe().then(
      (user) => {
        if (!user || gone) return;
        const [firstName = '', ...rest] = user.name.trim().split(/\s+/);
        const { name, email, phone = '' } = user;
        latest.current({ name, firstName, lastName: rest.join(' '), email, phone });
      },
      () => undefined, // the form simply stays as it is
    );
    return () => {
      gone = true;
    };
  }, []);
}

/** `values`, with `known` in those that are still empty. */
export function filled<T extends object>(values: T, known: Partial<Record<keyof T, string>>): T {
  const next = { ...values } as Record<string, unknown>;
  for (const [key, value] of Object.entries(known)) if (!next[key]) next[key] = value;
  return next as T;
}
