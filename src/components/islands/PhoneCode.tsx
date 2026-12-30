/** The code WhatsApp brings to check a mobile number: asking for it, and the field to type it in. */
import { useEffect, useRef, useState } from 'react';
import { requestPhoneCode } from '@/lib/api';
import { ErrorText } from './formKit';

export function usePhoneCode() {
  const [sentTo, setSentTo] = useState('');
  return {
    sentTo,
    /** False: a code was just sent, so wait for it to be typed. True: go on and save. */
    async ready(phone: string): Promise<boolean> {
      if (sentTo === phone) return true;
      const { sent } = await requestPhoneCode(phone);
      if (sent) setSentTo(phone);
      return !sent;
    },
    /** The backend sends nothing new within a minute of the last one. */
    async again(phone: string) {
      const { sent } = await requestPhoneCode(phone);
      if (sent) setSentTo(phone);
    },
  };
}

export function CodeField({
  id,
  value,
  error,
  disabled,
  onChange,
  onAgain,
}: {
  id: string;
  value: string;
  error?: string;
  disabled: boolean;
  onChange: (code: string) => void;
  onAgain: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const shown = useRef(false);
  // Once, as it appears: the button that brought it may be further down the page.
  useEffect(() => {
    if (shown.current || disabled) return;
    shown.current = true;
    input.current?.focus();
  }, [disabled]);
  return (
    <div>
      <label htmlFor={id} className="field-label">
        Code from WhatsApp
      </label>
      <input
        ref={input}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={value}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error ${id}-hint` : `${id}-hint`}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
        className="field-input"
      />
      <ErrorText id={`${id}-error`} message={error} />
      <p id={`${id}-hint`} role="status" className="field-hint">
        We sent a 6-digit code to your number on WhatsApp. It works for 5 minutes.
      </p>
      <button type="button" className="btn btn-text" disabled={disabled} onClick={onAgain}>
        Send a new code
      </button>
    </div>
  );
}
