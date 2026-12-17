/**
 * AuthForms — sign in, create account and reset password on one page (`?mode=signin|signup|reset`).
 * Mock only: any valid email with a password of 8+ characters works and no password is stored.
 * After signing in, the shopper goes to `?redirect=` (a plain path on this site) or /account/.
 */
import { useEffect, useId, useMemo, useState, type SyntheticEvent } from 'react';
import { CircleAlert, Check, Eye, EyeOff } from '@/lib/icons';
import { requestPasswordReset, signIn, signUp } from '@/lib/api';
import { safeRedirect } from '@/lib/redirect';
import { resetPasswordInputSchema, signInInputSchema, signUpInputSchema } from '@/lib/schemas';
import { startSession } from '@/stores/auth';
import { useAccountUserReady } from './useAccountReady';
import { setQuery, useUrlSearch } from './useUrlQuery';

type Mode = 'signin' | 'signup' | 'reset';
type Errors = Partial<Record<'name' | 'email' | 'password' | 'confirm', string>>;

const MODES: { mode: Mode; label: string }[] = [
  { mode: 'signin', label: 'Sign in' },
  { mode: 'signup', label: 'Create account' },
  { mode: 'reset', label: 'Reset password' },
];

export default function AuthForms() {
  const search = useUrlSearch();
  const { mode, redirect } = useMemo(() => {
    const params = new URLSearchParams(search);
    const raw = params.get('mode');
    return {
      mode: (MODES.find((m) => m.mode === raw)?.mode ?? 'signin') as Mode,
      redirect: safeRedirect(params.get('redirect')),
    };
  }, [search]);

  const id = useId();
  const [values, setValues] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  // Signed in (already, or just now): leave the form for where the shopper was headed.
  const signedIn = useAccountUserReady();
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
    setResetMessage(null);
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
      });
      if (!parsed.success) collect(parsed.error.issues);
      if (!next.password && values.confirm !== values.password)
        next.confirm = 'Passwords do not match';
    } else {
      const parsed = resetPasswordInputSchema.safeParse({ email });
      if (!parsed.success) collect(parsed.error.issues);
    }

    if (Object.keys(next).length > 0) {
      setErrors(next);
      setFailure('');
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }

    setErrors({});
    setFailure('');
    setBusy(true);
    try {
      if (mode === 'reset') {
        setResetMessage((await requestPasswordReset(email)).message);
      } else {
        const user =
          mode === 'signin'
            ? await signIn({ email, password: values.password })
            : await signUp({ name: values.name, email, password: values.password });
        startSession(user, mode === 'signup');
        return; // the effect above sends the shopper on; keep the button disabled
      }
    } catch {
      setFailure('Something went wrong. Please try again.');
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
  }[mode];
  const submitLabel = {
    signin: busy ? 'Signing in…' : 'Sign in',
    signup: busy ? 'Creating account…' : 'Create account',
    reset: busy ? 'Sending…' : 'Send reset link',
  }[mode];

  return (
    <div className="mx-auto max-w-[28rem] rounded-md border border-blush-mauve bg-ivory p-lg">
      <div className="flex flex-wrap gap-xs" role="group" aria-label="Account options">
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

      <h1 className="mt-lg font-display text-h2-mobile text-burgundy sm:text-h2">{title}</h1>

      {resetMessage ? (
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
            <p className="font-medium text-charcoal">Check your inbox</p>
            <p>{resetMessage}</p>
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
          {mode !== 'reset' &&
            passwordField(
              'password',
              'Password',
              mode === 'signup' ? 'new-password' : 'current-password',
            )}
          {mode === 'signup' && passwordField('confirm', 'Confirm password', 'new-password')}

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
        Just browsing?{' '}
        <a
          href="/checkout/"
          className="underline decoration-champagne-gold underline-offset-4 hover:text-burgundy"
        >
          Continue as a guest
        </a>
        . This is a demo: any email with a password of 8 or more characters signs in, and nothing
        leaves your browser.
      </p>
    </div>
  );
}
