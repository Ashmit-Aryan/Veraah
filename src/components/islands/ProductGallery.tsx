/** A product's photos: swipe through them, or press a small one to see it large. */
import { useRef, useState } from 'react';
import type { ImageRef } from '@/lib/schemas';

export default function ProductGallery({ images }: { images: ImageRef[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);

  const show = (i: number) => {
    const list = track.current;
    list?.scrollTo({ left: i * list.clientWidth });
  };

  return (
    <div role="group" aria-label="Photos">
      <ul
        ref={track}
        // Reachable by keyboard: the arrow keys then move through the photos.
        // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- a list that scrolls needs it
        tabIndex={0}
        aria-label="Swipe for more photos"
        onScroll={({ currentTarget: { scrollLeft, clientWidth } }) =>
          setCurrent(Math.round(scrollLeft / clientWidth))
        }
        className="flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto rounded-xs border border-blush-mauve bg-blush-mauve motion-safe:scroll-smooth [&::-webkit-scrollbar]:hidden"
      >
        {images.map(({ src, alt }, i) => (
          <li key={i} className="w-full shrink-0 snap-center snap-always">
            <img
              src={src}
              alt={alt}
              width={800}
              height={1000}
              loading={i === 0 ? 'eager' : 'lazy'}
              fetchPriority={i === 0 ? 'high' : undefined}
              className="aspect-[4/5] h-auto w-full object-cover"
            />
          </li>
        ))}
      </ul>
      <ul className="mt-sm flex flex-wrap gap-xs">
        {images.map(({ src }, i) => (
          <li key={i}>
            <button
              type="button"
              aria-label={`Show photo ${i + 1} of ${images.length}`}
              aria-current={i === current ? 'true' : undefined}
              onClick={() => show(i)}
              className="block overflow-hidden rounded-xs border-2 border-transparent bg-blush-mauve hover:border-blush-mauve aria-[current=true]:border-burgundy"
            >
              <img
                src={src}
                alt=""
                width={56}
                height={70}
                loading="lazy"
                className="h-[70px] w-14 object-cover"
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
