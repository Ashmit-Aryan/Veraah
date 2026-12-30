/** Admin lookbook: the Instagram account the shop fetches the photos of Home's tiles from. */
import { useState, type SyntheticEvent } from 'react';
import { connectInstagram, disconnectInstagram, getInstagramAccount } from '@/lib/api';
import type { InstagramAccount } from '@/lib/schemas';
import { ErrorText, focusFirstInvalid } from '../islands/formKit';
import { useLoad } from '../islands/useLoad';
import { AdminSkeleton } from './AdminSkeleton';
import { card, cardTitle, Loaded } from './parts';
import { useSave } from './useSave';

export default function AdminInstagram() {
  const loaded = useLoad('instagram-account', getInstagramAccount);
  return (
    <section className={card} aria-labelledby="instagram-account-title">
      <h2 id="instagram-account-title" className={cardTitle}>
        Your Instagram account
      </h2>
      <p className="mt-sm max-w-prose font-body text-small text-charcoal-muted">
        Connect it, and a post’s link is enough: the shop fetches the first photo. This works for
        your own posts, on a business or creator account.
      </p>
      <Loaded from={loaded} shapes={<AdminSkeleton kind="form" />}>
        {(first) => <Connection first={first} />}
      </Loaded>
    </section>
  );
}

function Connection({ first }: { first: InstagramAccount }) {
  const [account, setAccount] = useState(first);
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const { save, saving } = useSave();
  const { connected, username, expired } = account;

  const connect = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setError('');
    const problems = await save(async () => {
      setAccount(await connectInstagram(token));
      setToken('');
    }, 'Instagram connected');
    if (problems?.token) focusFirstInvalid(() => setError(problems.token!), form);
  };

  return (
    <div className="mt-md flex flex-col items-start gap-md font-body text-small text-charcoal">
      <p role="status">
        {!connected && 'Instagram is not connected. Each tile needs its photo uploaded.'}
        {connected && !expired && `Connected: @${username}`}
        {connected && expired && `The key for @${username} has run out. Paste a new one.`}
      </p>
      {(!connected || expired) && (
        <form noValidate onSubmit={(event) => void connect(event)} className="w-full">
          <label htmlFor="instagram-key" className="field-label">
            Access key
          </label>
          <input
            id="instagram-key"
            type="password"
            autoComplete="off"
            className="field-input max-w-[30rem]"
            value={token}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'instagram-key-error' : 'instagram-key-hint'}
            onChange={(event) => setToken(event.target.value)}
          />
          <ErrorText id="instagram-key-error" message={error} />
          <p id="instagram-key-hint" className="field-hint">
            From Meta’s developer site: your app, Instagram, then “Generate token”. Paste it only
            here. The shop renews it by itself.
          </p>
          <button type="submit" className="btn btn-secondary mt-sm" disabled={saving}>
            Connect
          </button>
        </form>
      )}
      {connected && (
        <button
          type="button"
          className="btn btn-text"
          disabled={saving}
          onClick={() =>
            void save(
              () => disconnectInstagram().then(setAccount),
              'Instagram disconnected. The photos already on Home stay',
            )
          }
        >
          Disconnect
        </button>
      )}
    </div>
  );
}
