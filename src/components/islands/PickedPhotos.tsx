/** Photos chosen for a form, each a small JPG in base64, until the form is sent. */
import PhotoUpload from './PhotoUpload';

export default function PickedPhotos({
  id,
  label,
  max,
  photos,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  max: number;
  photos: string[];
  onChange: (photos: string[]) => void;
  disabled: boolean;
}) {
  return (
    <div>
      {photos.length < max && (
        <PhotoUpload
          id={id}
          label={label}
          disabled={disabled}
          onPhoto={async (jpeg) => onChange([...photos, jpeg])}
        />
      )}
      {photos.length > 0 && (
        <ul className="mt-sm flex flex-wrap gap-md">
          {photos.map((jpeg, i) => (
            <li key={i} className="flex flex-col items-start">
              <img
                src={`data:image/jpeg;base64,${jpeg}`}
                alt={`Number ${i + 1}, chosen by you`}
                className="h-28 w-24 rounded-xs border border-blush-mauve object-cover"
              />
              <button
                type="button"
                className="btn btn-text"
                aria-label={`Remove photo ${i + 1}`}
                disabled={disabled}
                onClick={() => onChange(photos.filter((_, n) => n !== i))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
