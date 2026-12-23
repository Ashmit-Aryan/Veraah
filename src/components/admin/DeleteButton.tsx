/** A Delete button that asks first, and says in the same window why something can't be deleted. */
import { useState, type ReactNode } from 'react';
import { messageOf } from '@/lib/api';
import { showToast } from '@/stores/ui';
import { ErrorText } from '../islands/formKit';
import Modal from '../islands/Modal';

interface Props {
  name: string;
  /** What else happens when it goes. */
  children: ReactNode;
  action: () => Promise<unknown>;
  onDeleted: () => void;
}

export default function DeleteButton({ name, children, action, onDeleted }: Props) {
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const remove = async () => {
    setDeleting(true);
    try {
      await action();
    } catch (problem) {
      setError(messageOf(problem));
      return;
    } finally {
      setDeleting(false);
    }
    setAsking(false);
    showToast(`${name} deleted`, 'success');
    // This button goes away with what it deleted, so keyboards start again from the page's content.
    requestAnimationFrame(() => document.getElementById('main')?.focus({ preventScroll: true }));
    onDeleted();
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-text"
        aria-label={`Delete ${name}`}
        onClick={() => {
          setError('');
          setAsking(true);
        }}
      >
        Delete
      </button>
      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        title={`Delete ${name}?`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAsking(false)}>
              Keep it
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={deleting}
              onClick={() => void remove()}
            >
              Delete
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
