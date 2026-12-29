/** A Delete button that asks first, and says in the same window why it can't be done. Also for other
 * things that can't be undone: give it another `verb` and what to say when it is `done`. */
import { useState, type ReactNode } from 'react';
import { messageOf } from '@/lib/api';
import { whileBusy } from '@/lib/busy-button';
import { showToast } from '@/stores/ui';
import { ErrorText } from '../islands/formKit';
import Modal from '../islands/Modal';

interface Props {
  verb?: string;
  done?: string;
  name: string;
  /** What else happens when it goes. */
  children: ReactNode;
  action: () => Promise<unknown>;
  onDeleted: () => void;
}

export default function DeleteButton({
  verb = 'Delete',
  done = 'deleted',
  name,
  children,
  action,
  onDeleted,
}: Props) {
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const remove = async () => {
    setDeleting(true);
    try {
      await whileBusy(action);
    } catch (problem) {
      setError(messageOf(problem));
      return;
    } finally {
      setDeleting(false);
    }
    setAsking(false);
    showToast(`${name} ${done}`, 'success');
    // This button goes away with what it deleted, so keyboards start again from the page's content.
    requestAnimationFrame(() => document.getElementById('main')?.focus({ preventScroll: true }));
    onDeleted();
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-text"
        aria-label={`${verb} ${name}`}
        onClick={() => {
          setError('');
          setAsking(true);
        }}
      >
        {verb}
      </button>
      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        title={`${verb} ${name}?`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAsking(false)}>
              {verb === 'Delete' ? 'Keep it' : 'Not now'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={deleting}
              onClick={() => void remove()}
            >
              {verb}
            </button>
          </>
        }
      >
        <p>{children} You can’t undo this.</p>
        <ErrorText alert message={error} />
      </Modal>
    </>
  );
}
