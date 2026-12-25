/** The photo of a product or collection: upload a file, or paste a Google Drive link. */
import { useState } from 'react';
import { uploadPhoto } from '@/lib/api/admin';
import { isPhotoAddress, photoAddress } from '@/lib/drive-photo';
import { shrinkPhoto } from '@/lib/shrink-photo';
import { ErrorText } from '../islands/formKit';
import { useSave } from './useSave';

interface Props {
  id: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}

export default function PhotoField({ id, value, error, onChange }: Props) {
  const { save, saving } = useSave();
  const src = photoAddress(value);

  return (
    <>
      <PhotoUpload
        id={id}
        label="Upload a photo"
        disabled={saving}
        onPhoto={(jpeg) =>
          save(async () => onChange((await uploadPhoto(jpeg)).src), 'Photo uploaded. Now save.')
        }
      />
      <label htmlFor={id} className="field-label mt-md">
        Or paste its Google Drive link
      </label>
      <input
        id={id}
        value={value}
        className="field-input"
        placeholder="https://drive.google.com/file/d/…"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      <ErrorText id={`${id}-error`} message={error} />
      <p className="field-hint">In Drive: Share, set “Anyone with the link”, then Copy link.</p>
      <Preview key={src} src={src} />
    </>
  );
}

/** Chooses a photo and makes it a small JPG (base64). */
export function PhotoUpload({
  id,
  label,
  disabled,
  onPhoto,
}: {
  id: string;
  label: string;
  disabled: boolean;
  onPhoto: (jpeg: string) => Promise<unknown>;
}) {
  const [unreadable, setUnreadable] = useState(false);

  const upload = async (file: File) => {
    setUnreadable(false);
    const jpeg = await shrinkPhoto(file).catch(() => null);
    if (jpeg) await onPhoto(jpeg);
    else setUnreadable(true);
  };

  return (
    <>
      <label htmlFor={`${id}-file`} className="field-label">
        {label}
      </label>
      <input
        id={`${id}-file`}
        type="file"
        accept="image/*"
        className="field-input"
        disabled={disabled}
        aria-describedby={unreadable ? `${id}-file-error` : undefined}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ''; // so the same file can be chosen again
          if (file) void upload(file);
        }}
      />
      <ErrorText
        id={`${id}-file-error`}
        alert
        message={
          unreadable
            ? 'This browser can’t open that file. Choose a JPG or PNG photo. On an iPhone, a screenshot of the photo works too.'
            : undefined
        }
      />
    </>
  );
}

/** The photo as shoppers will see it, or why they won't. */
function Preview({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  // isPhotoAddress refuses these signs too, but the code scan (CodeQL) only sees a check made here.
  if (/["'&<>]/.test(src) || !isPhotoAddress(src)) return null;
  return failed ? (
    <ErrorText
      alert
      message={
        src.startsWith('/')
          ? 'This photo doesn’t open. Upload it again.'
          : 'This photo doesn’t open. In Drive, share the photo itself with “Anyone with the link”.'
      }
    />
  ) : (
    <img
      src={src}
      alt="Preview"
      width={120}
      height={150}
      className="mt-sm aspect-[4/5] w-30 rounded-xs border border-blush-mauve object-cover"
      onError={() => setFailed(true)}
    />
  );
}
