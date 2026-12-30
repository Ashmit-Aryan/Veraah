import { useState } from 'react';
import { shrinkPhoto } from '@/lib/shrink-photo';
import { ErrorText } from './formKit';

/** Chooses a photo, or up to `max` at once, and makes each a small JPG (base64). */
export default function PhotoUpload({
  id,
  label,
  disabled,
  max = 1,
  onPhoto,
}: {
  id: string;
  label: string;
  disabled: boolean;
  max?: number;
  onPhoto: (jpeg: string) => Promise<unknown>;
}) {
  const [unreadable, setUnreadable] = useState(false);

  const [leftOut, setLeftOut] = useState(0);

  const upload = async (files: File[]) => {
    setUnreadable(false);
    setLeftOut(Math.max(0, files.length - max));
    // One after the other, so they stay in the order they were chosen in.
    for (const file of files.slice(0, max)) {
      const jpeg = await shrinkPhoto(file).catch(() => null);
      if (jpeg) await onPhoto(jpeg);
      else setUnreadable(true);
    }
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
        multiple={max > 1}
        className="field-input"
        disabled={disabled}
        aria-describedby={unreadable ? `${id}-file-error` : undefined}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = ''; // so the same file can be chosen again
          if (files.length > 0) void upload(files);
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
      <ErrorText
        alert
        message={
          leftOut > 0
            ? `There was only room for the first ${max === 1 ? 'photo' : `${max} photos`} you chose.`
            : undefined
        }
      />
    </>
  );
}
