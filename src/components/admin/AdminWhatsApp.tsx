/** Admin settings: the WhatsApp number that sends the shop's news, and the owner's own that gets some. */
import { useEffect, useState, type SyntheticEvent } from 'react';
import {
  connectWhatsApp,
  disconnectWhatsApp,
  getOwnerPhone,
  getWhatsApp,
  saveOwnerPhone,
} from '@/lib/api';
import { optionalMobile, type WhatsAppStatus } from '@/lib/schemas';
import { ErrorText, focusFirstInvalid } from '../islands/formKit';
import QrCode from '../islands/QrCode';
import { useLoad } from '../islands/useLoad';
import { AdminSkeleton } from './AdminSkeleton';
import { card, cardTitle, Loaded } from './parts';
import { useSave } from './useSave';

/** While something is about to happen, it looks again this often. A QR code is replaced after 20 seconds. */
const LOOK_AGAIN_MS = 2000;

export default function AdminWhatsApp() {
  const loaded = useLoad('whatsapp', () => Promise.all([getWhatsApp(), getOwnerPhone()]));
  return (
    <section id="whatsapp" className={`${card} scroll-mt-lg`} aria-labelledby="whatsapp-title">
      <h2 id="whatsapp-title" className={cardTitle}>
        News by WhatsApp
      </h2>
      <p className="mt-sm max-w-prose font-body text-small text-charcoal-muted">
        With a number connected, customers get the news about their orders by WhatsApp as well as by
        email, and so do you. At most 60 messages go out a day. If one can’t be sent, its email
        still arrives. New passwords and the newsletter go by email only.
      </p>
      <Loaded from={loaded} shapes={<AdminSkeleton kind="form" />}>
        {([first, owner]) => (
          <>
            <Link first={first} />
            <OwnerPhone saved={owner.phone} />
          </>
        )}
      </Loaded>
    </section>
  );
}

function OwnerPhone({ saved }: { saved: string }) {
  const [phone, setPhone] = useState(saved);
  const [error, setError] = useState('');
  const { save: send, saving } = useSave();

  const save = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const parsed = optionalMobile.safeParse(phone);
    if (!parsed.success) {
      focusFirstInvalid(() => setError(parsed.error.issues[0]!.message), form);
      return;
    }
    setError('');
    const problems = await send(
      async () => setPhone((await saveOwnerPhone(parsed.data ?? '')).phone),
      'Number saved',
    );
    if (problems?.phone) focusFirstInvalid(() => setError(problems.phone!), form);
  };

  return (
    <form
      noValidate
      onSubmit={(event) => void save(event)}
      className="mt-lg border-t border-blush-mauve pt-md"
    >
      <label htmlFor="owner-phone" className="field-label">
        Your own WhatsApp number
      </label>
      <input
        id="owner-phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        className="field-input max-w-[20rem]"
        value={phone}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'owner-phone-error' : 'owner-phone-hint'}
        onChange={(event) => setPhone(event.target.value)}
      />
      <ErrorText id="owner-phone-error" message={error} />
      <p id="owner-phone-hint" className="field-hint">
        Payments to check, new custom orders, messages and reported problems go here too. The shop
        never shows this number. Use another one than the spare number connected above.
      </p>
      <button type="submit" className="btn btn-secondary mt-sm" disabled={saving}>
        Save number
      </button>
    </form>
  );
}

function Link({ first }: { first: WhatsAppStatus }) {
  const [status, setStatus] = useState(first);
  const { save, saving } = useSave();
  const { state } = status;
  const moving = state === 'starting' || state === 'scan' || state === 'reconnecting';

  useEffect(() => {
    if (!moving) return;
    const timer = setInterval(() => {
      // It asks again in a moment, so a failure needs no message.
      getWhatsApp().then(setStatus, () => {});
    }, LOOK_AGAIN_MS);
    return () => clearInterval(timer);
  }, [moving]);

  const connect = () =>
    void save(() => connectWhatsApp().then(setStatus), 'Getting a code to scan');
  const disconnect = () =>
    void save(
      () => disconnectWhatsApp().then(setStatus),
      'Disconnected. The news goes by email only',
    );

  return (
    <div className="mt-md flex flex-col items-start gap-md font-body text-small text-charcoal">
      <p role="status">
        {state === 'off' && 'No number is connected. The news goes by email only.'}
        {state === 'starting' && 'Getting a code from WhatsApp…'}
        {state === 'scan' && 'Scan this code with the phone of the number you want to use.'}
        {state === 'linked' && `Connected: ${status.number}`}
        {state === 'reconnecting' &&
          `The connection to ${status.number} is gone, and the shop is trying to get it back. Until then the news goes by email only.`}
      </p>
      {state === 'scan' && (
        <>
          <QrCode text={status.qr} label="QR code to connect WhatsApp" />
          <p className="max-w-prose text-charcoal-muted">
            On that phone, open WhatsApp → Settings → Linked devices → Link a device. The code
            changes by itself.
          </p>
        </>
      )}
      {state === 'off' ? (
        <>
          <p className="max-w-prose rounded-xs border border-champagne-gold/60 bg-parchment p-md">
            <strong className="font-medium text-burgundy">Use a spare number.</strong> This isn’t an
            official way into WhatsApp, so WhatsApp can block the number at any time, with its
            chats. Never connect the number you or your customers depend on.
          </p>
          <button type="button" className="btn btn-secondary" onClick={connect} disabled={saving}>
            Connect a number
          </button>
        </>
      ) : (
        <button type="button" className="btn btn-text" onClick={disconnect} disabled={saving}>
          {state === 'linked' || state === 'reconnecting' ? 'Disconnect' : 'Stop'}
        </button>
      )}
    </div>
  );
}
