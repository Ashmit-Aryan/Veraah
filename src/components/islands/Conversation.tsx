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
  /** Sends it and shows the conversation again. */
  onSend: (message: CustomMessageInput) => Promise<unknown>;
}

export default function Conversation({ messages, me, other, loadPhoto, onSend }: Props) {
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  async function send(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    if (!text.trim() && photos.length === 0) {
      setError('Write a message or add a photo');
      return;
    }
    setSending(true);
    setError('');
    try {
      await onSend({ text, jpeg: photos[0] });
      setText('');
      setPhotos([]);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setSending(false);
    }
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
        </ol>
      </div>
      {messages.length === 0 && <p className="text-charcoal-muted">No messages yet.</p>}

      <form
        noValidate
        onSubmit={(event) => void send(event)}
        className="mt-lg flex flex-col gap-md"
      >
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
            disabled={sending}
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
          disabled={sending}
        />
        <ErrorText id="message-error" alert message={error} />
        <button type="submit" className="btn btn-secondary self-start" disabled={sending}>
          {sending ? 'Sending…' : 'Send message'}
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
