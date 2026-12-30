/** The account's mobile number: shown, added or changed. */
import { useState, type SyntheticEvent } from 'react';
import { ApiError, changePhone, messageOf } from '@/lib/api';
import { toNationalMobile } from '@/lib/india';
import { accountPhoneInputSchema } from '@/lib/schemas';
import { ErrorText, firstIssues, focusFirstInvalid } from './formKit';
import { CodeField, usePhoneCode } from './PhoneCode';

type Errors = Partial<Record<'phone' | 'code', string>>;

export default function AccountPhone({ phone, onSaved }: { phone?: string; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const codes = usePhoneCode();
  const asking = (codes.sentTo !== '' && codes.sentTo === value) || Boolean(errors.code);

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = accountPhoneInputSchema.safeParse({ phone: value, code: code || undefined });
    if (!parsed.success) {
      setErrors(firstIssues<keyof Errors>(parsed.error.issues));
      focusFirstInvalid();
      return;
    }
    setErrors({});
    setFailure('');
    setBusy(true);
    try {
      if (await codes.ready(value)) {
        await changePhone(parsed.data);
        setEditing(false);
        setCode('');
        onSaved();
      }
    } catch (error) {
      const refused: Errors = error instanceof ApiError ? error.fields : {};
      if (refused.phone || refused.code) focusFirstInvalid(() => setErrors(refused));
      else setFailure(messageOf(error));
    }
    setBusy(false);
  }

  if (!editing) {
    return (
      <>
        <p className="mt-sm font-body text-body text-charcoal-muted">{phone ?? 'No number yet.'}</p>
        <button
          type="button"
          className="btn btn-secondary mt-sm min-h-[48px]"
          onClick={() => {
            setValue(phone ?? '');
            setEditing(true);
          }}
        >
          {phone ? 'Change number' : 'Add number'}
        </button>
      </>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="mt-sm flex flex-col gap-md">
      <div>
        <label htmlFor="account-phone" className="field-label">
          Mobile number
        </label>
        <input
          id="account-phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          value={value}
          disabled={busy}
          aria-invalid={errors.phone ? true : undefined}
          aria-describedby={errors.phone ? 'account-phone-error' : undefined}
          onChange={(event) => setValue(toNationalMobile(event.target.value))}
          className="field-input"
        />
        <ErrorText id="account-phone-error" message={errors.phone} />
      </div>
      {asking && (
        <CodeField
          id="account-code"
          value={code}
          error={errors.code}
          disabled={busy}
          onChange={setCode}
          onAgain={() => void codes.again(value).catch((e) => setFailure(messageOf(e)))}
        />
      )}
      <ErrorText alert message={failure} />
      <div className="flex flex-wrap gap-sm">
        <button type="submit" disabled={busy} className="btn btn-primary min-h-[48px]">
          {busy ? 'Saving…' : 'Save number'}
        </button>
        <button type="button" className="btn btn-text" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
