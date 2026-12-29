/** Admin settings: the WhatsApp number that sends news about custom orders. */
import { useEffect, useState } from 'react';
import { connectWhatsApp, disconnectWhatsApp, getWhatsApp } from '@/lib/api';
import type { WhatsAppStatus } from '@/lib/schemas';
import QrCode from '../islands/QrCode';
import { useLoad } from '../islands/useLoad';
import { AdminSkeleton } from './AdminSkeleton';
import { card, cardTitle, Loaded } from './parts';
import { useSave } from './useSave';

/** While something is about to happen, it looks again this often. A QR code is replaced after 20 seconds. */
const LOOK_AGAIN_MS = 2000;

export default function AdminWhatsApp() {
  const loaded = useLoad('whatsapp', getWhatsApp);
  return (
    <section id="whatsapp" className={`${card} scroll-mt-lg`} aria-labelledby="whatsapp-title">
      <h2 id="whatsapp-title" className={cardTitle}>
        WhatsApp for custom orders
      </h2>
      <p className="mt-sm max-w-prose font-body text-small text-charcoal-muted">
        With a number connected, customers get the news about their custom set by WhatsApp instead
        of email. The conversation stays on their private page. All other orders keep email.
      </p>
      <Loaded from={loaded} shapes={<AdminSkeleton kind="form" />}>
        {(first) => <Link first={first} />}
      </Loaded>
    </section>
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
      'Disconnected. Customers get emails again',
    );

  return (
    <div className="mt-md flex flex-col items-start gap-md font-body text-small text-charcoal">
      <p role="status">
        {state === 'off' && 'No number is connected. The news goes by email.'}
        {state === 'starting' && 'Getting a code from WhatsApp…'}
        {state === 'scan' && 'Scan this code with the phone of the number you want to use.'}
        {state === 'linked' && `Connected: ${status.number}`}
        {state === 'reconnecting' &&
          `The connection to ${status.number} is gone, and the shop is trying to get it back. After 10 minutes, waiting news goes by email.`}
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
