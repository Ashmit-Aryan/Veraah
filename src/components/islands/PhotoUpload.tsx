import { useState } from 'react';
import { shrinkPhoto } from '@/lib/shrink-photo';
import { ErrorText } from './formKit';

/** Chooses a photo and makes it a small JPG (base64). */
export default function PhotoUpload({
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
