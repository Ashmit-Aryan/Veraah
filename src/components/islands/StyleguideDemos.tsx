/**
 * Styleguide-only interactive controls: open the bag drawer, trigger the three
 * toast tones and demonstrate the focus-trapped Modal island.
 */
import { useState } from 'react';
import { openCartDrawer, showToast } from '@/stores/ui';
import Modal from './Modal';

export default function StyleguideDemos() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <div className="flex flex-wrap items-center gap-sm">
        <button type="button" className="btn btn-primary" onClick={openCartDrawer}>
          Open bag drawer
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(true)}>
          Open modal
        </button>
      </div>
      <div className="mt-md flex flex-wrap items-center gap-sm">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => showToast('Link copied to clipboard.', 'default')}
        >
          Default toast
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => showToast('Saved to your wishlist.', 'success')}
        >
          Success toast
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => showToast('Something went wrong. Please try again.', 'error')}
        >
          Error toast
        </button>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Modal preview"
        footer={
          <button type="button" className="btn btn-primary" onClick={() => setModalOpen(false)}>
            Close
          </button>
        }
      >
        <p>
          Focus moves into this dialog, Tab stays inside, Escape closes it and focus returns to the
          trigger. The same behaviour powers the bag and mobile navigation drawers.
        </p>
      </Modal>
    </>
  );
}
