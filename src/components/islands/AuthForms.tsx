/**
 * AuthForms — sign in, create account and reset password on one page (`?mode=signin|signup|reset`).
 * After signing in, the shopper goes to `?redirect=` (a plain path on this site) or /account/.
 * With `newPassword` it is the page the reset email links to (/account/reset/#<token>).
 */
import { useEffect, useId, useMemo, useState, type SyntheticEvent } from 'react';
import { CircleAlert, Check, Eye, EyeOff } from '@/lib/icons';
import {
  ApiError,
  getMe,
  messageOf,
  requestPasswordReset,
  resetPassword,
  signIn,
  signUp,
} from '@/lib/api';
import { toNationalMobile } from '@/lib/india';
import { safeRedirect } from '@/lib/redirect';
import { resetPasswordInputSchema, signInInputSchema, signUpInputSchema } from '@/lib/schemas';
import { focusFirstInvalid } from './formKit';
import { CodeField, usePhoneCode } from './PhoneCode';
import { useHydrated } from './useHydrated';
import { setQuery, useUrlSearch } from './useUrlQuery';

type Mode = 'signin' | 'signup' | 'reset' | 'new';
type Errors = Partial<Record<'name' | 'email' | 'phone' | 'code' | 'password' | 'confirm', string>>;

const MODES: { mode: Mode; label: string }[] = [
  { mode: 'signin', label: 'Sign in' },
  { mode: 'signup', label: 'Create account' },
  { mode: 'reset', label: 'Reset password' },
];

const textLink = 'underline decoration-champagne-gold underline-offset-4 hover:text-burgundy';

export default function AuthForms({ newPassword = false }: { newPassword?: boolean }) {
  const search = useUrlSearch();
  const { mode, redirect } = useMemo(() => {
    const params = new URLSearchParams(search);
    const raw = params.get('mode');
    return {
      mode: newPassword ? 'new' : (MODES.find((m) => m.mode === raw)?.mode ?? 'signin'),
      redirect: safeRedirect(params.get('redirect')),
    };
  }, [search, newPassword]);
  // After "#", so it never reaches a server's log.
  const token = useHydrated() && newPassword ? window.location.hash.slice(1) : null;

  const id = useId();
  const [values, setValues] = useState({
    name: '',
    email: '',
    phone: '',
    code: '',
    password: '',
    confirm: '',
  });
  const codes = usePhoneCode();
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);

  // Signed in (already, or just now): leave the form for where the shopper was headed.
  useEffect(() => {
    if (newPassword) return;
    // If this fails, the form shows and says so when it is sent.
    void getMe().then(
      (user) => user && setSignedIn(true),
      () => undefined,
    );
  }, [newPassword]);
  useEffect(() => {
    if (signedIn) window.location.replace(redirect);
  }, [signedIn, redirect]);
  if (signedIn) {
    return <p className="font-body text-body text-charcoal-muted">Taking you to your account…</p>;
  }

  function choose(next: Mode) {
    const params = new URLSearchParams(window.location.search);
    params.set('mode', next);
    setQuery(params);
    setErrors({});
    setFailure('');
    setDone(null);
  }

  function change(field: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = values.email.trim();
    const next: Errors = {};
    const collect = (issues: { path: PropertyKey[]; message: string }[]) => {
      for (const issue of issues) {
        const key = issue.path[0] as keyof Errors;
        if (!next[key]) next[key] = issue.message;
      }
    };

    if (mode === 'signin') {
      const parsed = signInInputSchema.safeParse({ email, password: values.password });
      if (!parsed.success) collect(parsed.error.issues);
    } else if (mode === 'signup') {
      const parsed = signUpInputSchema.safeParse({
        name: values.name,
        email,
        password: values.password,
        phone: values.phone,
        code: values.code || undefined,
      });
      if (!parsed.success) collect(parsed.error.issues);
    } else if (mode === 'new') {
      const parsed = signUpInputSchema.pick({ password: true }).safeParse(values);
      if (!parsed.success) collect(parsed.error.issues);
    } else {
      const parsed = resetPasswordInputSchema.safeParse({ email });
      if (!parsed.success) collect(parsed.error.issues);
    }

    if ((mode === 'signup' || mode === 'new') && !next.password) {
      if (values.confirm !== values.password) next.confirm = 'Passwords do not match';
    }

    if (Object.keys(next).length > 0) {
      setErrors(next);
      setFailure('');
      focusFirstInvalid();
      return;
    }

    setErrors({});
    setFailure('');
    setBusy(true);
    try {
      if (mode === 'reset') {
        setDone((await requestPasswordReset(email)).message);
      } else if (mode === 'new') {
        setDone((await resetPassword(token ?? '', values.password)).message);
      } else {
        if (mode === 'signin') await signIn({ email, password: values.password });
        else if (await codes.ready(values.phone)) {
          const { name, password, phone } = values;
          await signUp({ name, email, password, phone, code: values.code || undefined });
        } else {
          setBusy(false); // the code field has appeared
          return;
        }
        setSignedIn(true);
        return; // the effect above sends the shopper on; keep the button disabled
      }
    } catch (error) {
      const refused: Errors = error instanceof ApiError ? error.fields : {};
      if (Object.keys(refused).length > 0) {
        focusFirstInvalid(() => {
          setErrors(refused);
          setBusy(false); // a locked field can't take focus
        });
      } else setFailure(messageOf(error));
    }
    setBusy(false);
  }

  const err = (name: keyof Errors) =>
    errors[name] && (
      <p id={`${id}-${name}-error`} className="field-error flex items-center gap-xs">
        <CircleAlert
          size={16}
          strokeWidth={1.5}
          aria-hidden="true"
          focusable="false"
          className="text-error"
        />
        {errors[name]}
      </p>
    );
  const attrs = (name: keyof Errors) => ({
    id: `${id}-${name}`,
    'aria-invalid': errors[name] ? ('true' as const) : undefined,
    'aria-describedby': errors[name] ? `${id}-${name}-error` : undefined,
    disabled: busy,
  });

  const passwordField = (name: 'password' | 'confirm', label: string, autoComplete: string) => (
    <div>
      <label htmlFor={`${id}-${name}`} className="field-label">
        {label}
      </label>
      <div className="relative">
        <input
          {...attrs(name)}
          type={showPassword ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={values[name]}
          onChange={(event) => change(name, event.target.value)}
          className="field-input pr-[3rem]"
        />
        <button
          type="button"
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          aria-pressed={showPassword}
          onClick={() => setShowPassword((shown) => !shown)}
          className="absolute top-0 right-0 flex h-full w-12 items-center justify-center text-charcoal-muted hover:text-burgundy"
        >
          {showPassword ? (
            <EyeOff size={20} strokeWidth={1.5} aria-hidden="true" focusable="false" />
          ) : (
            <Eye size={20} strokeWidth={1.5} aria-hidden="true" focusable="false" />
          )}
        </button>
      </div>
      {err(name)}
    </div>
  );

  const title = {
    signin: 'Welcome back.',
    signup: 'Create your account.',
    reset: 'Reset your password.',
    new: 'Choose a new password.',
  }[mode];
  const submitLabel = {
    signin: busy ? 'Signing in…' : 'Sign in',
    signup: busy ? 'Creating account…' : 'Create account',
    reset: busy ? 'Sending…' : 'Send reset link',
    new: busy ? 'Saving…' : 'Save password',
  }[mode];

  return (
    <div className="mx-auto max-w-[28rem] rounded-md border border-blush-mauve bg-ivory p-lg">
      {!newPassword && (
        <div className="mb-lg flex flex-wrap gap-xs" role="group" aria-label="Account options">
          {MODES.map((m) => (
            <button
              key={m.mode}
              type="button"
              aria-pressed={mode === m.mode}
              onClick={() => choose(m.mode)}
              className={`inline-flex min-h-[44px] items-center rounded-full border px-md font-body text-small transition-colors duration-200 ease-brand ${
                mode === m.mode
                  ? 'border-burgundy bg-burgundy text-parchment'
                  : 'border-blush-mauve bg-parchment text-charcoal hover:border-burgundy'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}

      <h1 className="font-display text-h2-mobile text-burgundy sm:text-h2">{title}</h1>

      {token === '' ? (
        <p className="mt-md font-body text-body text-charcoal-muted">
          This link isn’t complete.{' '}
          <a href="/account/login/?mode=reset" className={textLink}>
            Ask for a new link
          </a>
        </p>
      ) : done ? (
        <div
          role="status"
          className="mt-md flex items-start gap-xs font-body text-body text-charcoal-muted"
        >
          <Check
            size={18}
            strokeWidth={1.5}
            aria-hidden="true"
            focusable="false"
            className="mt-0.5 shrink-0 text-success"
          />
          <div>
            <p className="font-medium text-charcoal">
              {mode === 'new' ? 'Password changed' : 'Check your inbox'}
            </p>
            <p>{done}</p>
            {mode === 'new' && (
              <a href="/account/login/" className={textLink}>
                Sign in
              </a>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="mt-md flex flex-col gap-md">
          {mode === 'signup' && (
            <div>
              <label htmlFor={`${id}-name`} className="field-label">
                Full name
              </label>
              <input
                {...attrs('name')}
                type="text"
                autoComplete="name"
                value={values.name}
                onChange={(event) => change('name', event.target.value)}
                className="field-input"
              />
              {err('name')}
            </div>
          )}
          {mode !== 'new' && (
            <div>
              <label htmlFor={`${id}-email`} className="field-label">
                Email
              </label>
              <input
                {...attrs('email')}
                type="email"
                inputMode="email"
                autoComplete="email"
                value={values.email}
                onChange={(event) => change('email', event.target.value)}
                className="field-input"
              />
              {err('email')}
            </div>
          )}
          {mode === 'signup' && (
            <div>
              <label htmlFor={`${id}-phone`} className="field-label">
                Mobile number
              </label>
              <input
                {...attrs('phone')}
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                value={values.phone}
                onChange={(event) => change('phone', toNationalMobile(event.target.value))}
                className="field-input"
              />
              {err('phone')}
            </div>
          )}
          {mode === 'signup' &&
            ((codes.sentTo === values.phone && values.phone !== '') || errors.code) && (
              <CodeField
                id={`${id}-code`}
                value={values.code}
                error={errors.code}
                disabled={busy}
                onChange={(code) => change('code', code)}
                onAgain={() =>
                  void codes.again(values.phone).catch((e) => setFailure(messageOf(e)))
                }
              />
            )}
          {mode !== 'reset' &&
            passwordField(
              'password',
              mode === 'new' ? 'New password' : 'Password',
              mode === 'signin' ? 'current-password' : 'new-password',
            )}
          {(mode === 'signup' || mode === 'new') &&
            passwordField('confirm', 'Confirm password', 'new-password')}

          {failure && (
            <p role="alert" className="field-error">
              {failure}
            </p>
          )}
          <button type="submit" disabled={busy} className="btn btn-primary min-h-[48px]">
            {submitLabel}
          </button>
        </form>
      )}

      <p className="mt-lg font-body text-small text-charcoal-muted">
        {redirect === '/checkout/' ? 'You can also buy without an account:' : 'Just browsing?'}{' '}
        <a href={redirect === '/checkout/' ? redirect : '/shop/'} className={textLink}>
          {redirect === '/checkout/' ? 'continue as a guest' : 'Go to the shop'}
        </a>
        .
      </p>
    </div>
  );
}
