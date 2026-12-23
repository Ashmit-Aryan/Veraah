/** The photo as shoppers will see it, or why they won't. Give it a new `key` for each `src`. */
import { useState } from 'react';
import { isPhotoAddress } from '@/lib/drive-photo';
import { ErrorText } from '../islands/formKit';

export default function PhotoPreview({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (!isPhotoAddress(src)) return null;
  return failed ? (
    <ErrorText
      alert
      message="This photo doesn’t open. In Drive, share the photo itself with “Anyone with the link”."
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
