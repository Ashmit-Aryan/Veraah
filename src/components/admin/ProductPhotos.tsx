/** A product's photos, in order: the first is the main one, shown in the shop and the bag. */
import { useState } from 'react';
import { uploadPhoto } from '@/lib/api/admin';
import { isPhotoAddress, photoAddress } from '@/lib/drive-photo';
import { ChevronDown, ChevronUp } from '@/lib/icons';
import { MAX_PRODUCT_PHOTOS, type ImageRef } from '@/lib/schemas';
import { ErrorText } from '../islands/formKit';
import PhotoUpload from '../islands/PhotoUpload';
import { ALT_HINT } from './parts';
import { Preview } from './PhotoField';
import { useSave } from './useSave';

/** The key stays with a photo when it moves or another one goes. */
export type KeyedPhoto = ImageRef & { key: number };

export const keyed = (photos: ImageRef[]): KeyedPhoto[] =>
  photos.map((photo, key) => ({ ...photo, key }));

export const withPhoto = (photos: KeyedPhoto[], src: string): KeyedPhoto[] => [
  ...photos,
  { src, alt: '', key: Math.max(-1, ...photos.map((photo) => photo.key)) + 1 },
];

interface Props {
  photos: KeyedPhoto[];
  onChange: (change: (photos: KeyedPhoto[]) => KeyedPhoto[]) => void;
  /** The Google Drive link typed so far. Saving the product adds it too. */
  link: string;
  onLink: (link: string) => void;
  /** By field: `link`, or a photo's place and field, like `0.alt`. */
  errors: Record<string, string>;
}

export default function ProductPhotos({ photos, onChange, link, onLink, errors }: Props) {
  const { save, saving } = useSave();
  const [badLink, setBadLink] = useState(false);
  const room = MAX_PRODUCT_PHOTOS - photos.length;
  const linkError = badLink ? 'Paste the Google Drive link of a photo' : errors.link;

  const addLink = () => {
    const src = photoAddress(link);
    setBadLink(!isPhotoAddress(src));
    if (!isPhotoAddress(src)) return;
    onChange((all) => withPhoto(all, src));
    onLink('');
  };
  const swap = (i: number, j: number) =>
    onChange((all) => all.map((photo, n) => (n === i ? all[j]! : n === j ? all[i]! : photo)));

  return (
    <fieldset className="flex min-w-0 flex-col gap-md">
      <legend className="field-label">
        Photos ({photos.length} of {MAX_PRODUCT_PHOTOS})
      </legend>
      {photos.length > 0 && (
        <ol className="grid gap-md sm:grid-cols-2">
          {photos.map(({ key, src, alt }, i) => {
            const id = `product-photo-${key}`;
            const error = errors[`${i}.alt`];
            return (
              <li key={key}>
                <fieldset className="flex h-full min-w-0 flex-col rounded-xs border border-blush-mauve p-md">
                  <legend className="field-label px-xs">
                    Photo {i + 1}
                    {i === 0 && ' (the main photo)'}
                  </legend>
                  <Preview key={src} src={src} />
                  <ErrorText message={errors[`${i}.src`]} />
                  <label htmlFor={`${id}-alt`} className="field-label mt-sm">
                    What the photo shows
                  </label>
                  <input
                    id={`${id}-alt`}
                    className="field-input"
                    value={alt}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${id}-alt-error` : `${id}-alt-hint`}
                    onChange={(event) => {
                      const text = event.target.value;
                      onChange((all) => all.map((p) => (p.key === key ? { ...p, alt: text } : p)));
                    }}
                  />
                  <p id={`${id}-alt-hint`} className="field-hint">
                    {ALT_HINT}
                  </p>
                  <ErrorText id={`${id}-alt-error`} message={error} />
                  <div className="mt-auto flex flex-wrap gap-xs pt-sm">
                    <button
                      type="button"
                      className="chip min-w-[44px] justify-center"
                      aria-label={`Move photo ${i + 1} earlier`}
                      disabled={i === 0}
                      onClick={() => swap(i, i - 1)}
                    >
                      <ChevronUp size={18} strokeWidth={1.5} aria-hidden="true" focusable="false" />
                    </button>
                    <button
                      type="button"
                      className="chip min-w-[44px] justify-center"
                      aria-label={`Move photo ${i + 1} later`}
                      disabled={i === photos.length - 1}
                      onClick={() => swap(i, i + 1)}
                    >
                      <ChevronDown
                        size={18}
                        strokeWidth={1.5}
                        aria-hidden="true"
                        focusable="false"
                      />
                    </button>
                    <button
                      type="button"
                      className="btn btn-text"
                      aria-label={`Remove photo ${i + 1}`}
                      onClick={() => onChange((all) => all.filter((p) => p.key !== key))}
                    >
                      Remove
                    </button>
                  </div>
                </fieldset>
              </li>
            );
          })}
        </ol>
      )}
      {room > 0 ? (
        <div className="grid gap-md sm:grid-cols-2">
          <div>
            <PhotoUpload
              id="product-photo"
              label="Upload photos (choose several at once if you like)"
              max={room}
              disabled={saving}
              onPhoto={(jpeg) =>
                save(async () => {
                  const { src } = await uploadPhoto(jpeg);
                  onChange((all) => withPhoto(all, src));
                }, 'Photo uploaded. Now save.')
              }
            />
          </div>
          <div>
            <label htmlFor="product-photo" className="field-label">
              Or paste a photo’s Google Drive link
            </label>
            <input
              id="product-photo"
              value={link}
              className="field-input"
              placeholder="https://drive.google.com/file/d/…"
              aria-invalid={linkError ? true : undefined}
              aria-describedby={linkError ? 'product-photo-error' : 'product-photo-hint'}
              onChange={(event) => {
                setBadLink(false);
                onLink(event.target.value);
              }}
            />
            <ErrorText id="product-photo-error" message={linkError} />
            <p id="product-photo-hint" className="field-hint">
              In Drive: Share, set “Anyone with the link”, then Copy link.
            </p>
            <button type="button" className="btn btn-secondary mt-sm" onClick={addLink}>
              Add this link
            </button>
          </div>
        </div>
      ) : (
        <p className="field-hint">
          That is the most a product can have. Remove one to add another.
        </p>
      )}
      {photos.length === 0 && (
        <p className="field-hint">Add a photo before you put this in the shop.</p>
      )}
    </fieldset>
  );
}
