/** The owner's signature on the bills. Kept apart from the settings, which everyone can read. */
import { deleteSignature, getSignature, saveSignature } from '@/lib/api';
import PhotoUpload from '../islands/PhotoUpload';
import { FieldShape, Loading } from '../islands/Skeleton';
import { useLoad } from '../islands/useLoad';
import { card, cardTitle, Loaded } from './parts';
import { useSave } from './useSave';

export default function AdminSignature() {
  const loaded = useLoad('signature', getSignature);
  const { save, saving } = useSave();
  const change = async (action: () => Promise<unknown>, done: string) => {
    await save(action, done);
    loaded.reload();
  };
  return (
    <section className={card} aria-labelledby="signature-title">
      <h2 id="signature-title" className={cardTitle}>
        Your signature on bills
      </h2>
      <p className="mt-xs mb-md font-body text-small text-charcoal-muted">
        Sign on white paper in dark ink, take a photo and crop it close. Only you and people with a
        bill see it.
      </p>
      <Loaded
        from={loaded}
        shapes={
          <Loading>
            <FieldShape />
          </Loading>
        }
      >
        {({ signature }) => (
          <>
            {signature && (
              <div className="mb-md flex flex-wrap items-center gap-md">
                <img
                  src={signature}
                  alt="Your signature"
                  className="max-h-20 max-w-48 rounded-xs border border-blush-mauve"
                />
                <button
                  type="button"
                  className="btn btn-text"
                  disabled={saving}
                  onClick={() => void change(deleteSignature, 'Signature removed')}
                >
                  Remove signature
                </button>
              </div>
            )}
            <PhotoUpload
              id="signature"
              label={signature ? 'Upload another photo' : 'Upload a photo of your signature'}
              disabled={saving}
              onPhoto={(jpeg) => change(() => saveSignature(jpeg), 'Signature saved')}
            />
          </>
        )}
      </Loaded>
    </section>
  );
}
