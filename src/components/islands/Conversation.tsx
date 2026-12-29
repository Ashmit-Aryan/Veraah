/** The messages and photos about a custom order. The same for the customer and for the admin. */
import { useState, type SyntheticEvent } from 'react';
import { messageOf, type CustomMessageInput } from '@/lib/api';
import { formatDate, formatTime } from '@/lib/format';
import type { CustomMessage } from '@/lib/schemas';
import { ErrorText } from './formKit';
import PickedPhotos from './PickedPhotos';
import { Loading, Shape } from './Skeleton';
import { useLoad } from './useLoad';

interface Props {
  messages: CustomMessage[];
  me: CustomMessage['sender'];
  /** What the other side is called. */
  other: string;
  loadPhoto: (id: number) => Promise<{ photo: string }>;
  /** Sends it and shows the conversation with it. */
  onSend: (message: CustomMessageInput) => Promise<unknown>;
}

/** A message of mine that is on its way, or that didn't arrive. */
interface Outgoing {
  clientId: string;
  text: string;
  jpeg?: string;
  failed: string;
}

const newClientId = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export default function Conversation({ messages, me, other, loadPhoto, onSend }: Props) {
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);

  // Once a message is in the conversation, it is no longer on its way.
  const arrived = new Set(messages.map((message) => message.clientId).filter(Boolean));
  const waiting = outgoing.filter((message) => !arrived.has(message.clientId));

  async function deliver(message: Outgoing) {
    const { clientId, text, jpeg } = message;
    try {
      await onSend({ text, jpeg, clientId });
      setOutgoing((all) => all.filter((m) => m.clientId !== clientId));
    } catch (failure) {
      setOutgoing((all) =>
        all.map((m) => (m.clientId === clientId ? { ...m, failed: messageOf(failure) } : m)),
      );
    }
  }

  function send(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim() && photos.length === 0) {
      setError('Write a message or add a photo');
      return;
    }
    const message: Outgoing = { clientId: newClientId(), text, jpeg: photos[0], failed: '' };
    setOutgoing((all) => [...all, message]);
    setText('');
    setPhotos([]);
    setError('');
    void deliver(message);
  }

  function retry(message: Outgoing) {
    const again = { ...message, failed: '' };
    setOutgoing((all) => all.map((m) => (m.clientId === message.clientId ? again : m)));
    void deliver(again);
  }

  return (
    <div className="font-body text-body text-charcoal">
      <div role="log" aria-label="Messages">
        <ol className="flex flex-col gap-sm">
          {messages.map((message) => (
            <li
              key={message.id}
              className={`max-w-[90%] rounded-md border border-blush-mauve p-md ${
                message.sender === me ? 'self-end bg-parchment' : 'self-start bg-ivory'
              }`}
            >
              <p className="text-small text-charcoal-muted">
                {message.sender === me ? 'You' : other} · {formatDate(message.createdAt)},{' '}
                {formatTime(message.createdAt)}
              </p>
              {message.text && (
                <p className="mt-xs break-words whitespace-pre-line">{message.text}</p>
              )}
              {message.hasPhoto && <Photo id={message.id} load={loadPhoto} />}
            </li>
          ))}
          {waiting.map((message) => (
            <li
              key={message.clientId}
              className="max-w-[90%] self-end rounded-md border border-blush-mauve bg-parchment p-md"
            >
              <p className="text-small text-charcoal-muted">
                You · {message.failed ? 'not sent' : 'sending…'}
              </p>
              {message.text.trim() && (
                <p className="mt-xs break-words whitespace-pre-line">{message.text}</p>
              )}
              {message.jpeg && (
                <img
                  src={`data:image/jpeg;base64,${message.jpeg}`}
                  alt="Sent with this message"
                  className="mt-sm max-h-80 max-w-full rounded-xs"
                />
              )}
              {message.failed && (
                <div className="mt-sm flex flex-wrap items-center gap-sm">
                  <p className="text-small text-error">{message.failed}</p>
                  <button type="button" className="btn btn-text" onClick={() => retry(message)}>
                    Try again
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
      {messages.length === 0 && waiting.length === 0 && (
        <p className="text-charcoal-muted">No messages yet.</p>
      )}

      <form noValidate onSubmit={send} className="mt-lg flex flex-col gap-md">
        <div>
          <label htmlFor="message-text" className="field-label">
            Write to {other}
          </label>
          <textarea
            id="message-text"
            rows={3}
            maxLength={1200}
            className="field-input"
            value={text}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'message-error' : undefined}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        <PickedPhotos
          id="message-photo"
          label="Add a photo (optional)"
          max={1}
          photos={photos}
          onChange={setPhotos}
          disabled={false}
        />
        <ErrorText id="message-error" alert message={error} />
        <button type="submit" className="btn btn-secondary self-start">
          Send message
        </button>
      </form>
    </div>
  );
}

function Photo({ id, load }: { id: number; load: Props['loadPhoto'] }) {
  const { data, error, reload } = useLoad(String(id), () => load(id));
  if (error) {
    return (
      <button type="button" className="btn btn-text" onClick={reload}>
        The photo didn’t load. Try again
      </button>
    );
  }
  return data ? (
    <img
      src={data.photo}
      alt="Sent with this message"
      className="mt-sm max-h-80 max-w-full rounded-xs"
    />
  ) : (
    <Loading className="mt-sm">
      <Shape className="h-40 w-32" />
    </Loading>
  );
}
