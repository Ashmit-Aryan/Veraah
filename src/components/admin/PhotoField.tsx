/** The photo of a product or collection: upload a file, or paste a Google Drive link. */
import { useState } from 'react';
import { uploadPhoto } from '@/lib/api/admin';
import { isPhotoAddress, photoAddress } from '@/lib/drive-photo';
import { ErrorText } from '../islands/formKit';
import PhotoUpload from '../islands/PhotoUpload';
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

/** The photo as shoppers will see it, or why they won't. */
export function Preview({ src }: { src: string }) {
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
