import { useEffect, useRef, useState } from 'react';
import { fileUrl } from '../lib/api';

type Photo = { id?: number; path: string; alt?: string };

type Props = {
  photos: Photo[];
  className?: string;
  rounded?: string;
  withDots?: boolean;
  onClick?: () => void;
  /** default: "default". "sideThumbs" renders main image + vertical thumbnails on the right */
  variant?: 'default' | 'sideThumbs';
  /** default: "cover" */
  fit?: 'cover' | 'contain';
  /** size class of main image container (Tailwind). Recommended: aspect ratio to prevent layout shift. Default: "aspect-[4/3]" */
  mainHeightClass?: string;
};

export default function ImageCarousel({
  photos,
  className = '',
  rounded = 'rounded-xl',
  withDots = true,
  onClick,
  variant = 'default',
  fit = 'cover',
  mainHeightClass = 'aspect-[4/3]',
}: Props) {
  const safePhotos = Array.isArray(photos) ? photos : [];
  const [idx, setIdx] = useState(0);
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setIdx(0);
  }, [safePhotos.length]);

  const prev = (e?: any) => {
    e?.stopPropagation?.();
    if (!safePhotos.length) return;
    setIdx((i) => (i - 1 + safePhotos.length) % safePhotos.length);
  };

  const next = (e?: any) => {
    e?.stopPropagation?.();
    if (!safePhotos.length) return;
    setIdx((i) => (i + 1) % safePhotos.length);
  };

  const handleTouchStart = (e: any) => {
    const t = e.touches?.[0];
    if (!t) return;
    touchRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchMove = (e: any) => {
    if (!touchRef.current) return;
    const t = e.touches?.[0];
    if (!t) return;
    const dx = t.clientX - touchRef.current.x;
    if (Math.abs(dx) > 40) {
      if (dx > 0) prev();
      else next();
      touchRef.current = null;
    }
  };

  if (!safePhotos.length) {
    return (
      <div
        className={`bg-gray-100 ${rounded} w-full ${variant === 'sideThumbs' ? mainHeightClass : 'h-full'} ${className}`}
      />
    );
  }

  const current = safePhotos[Math.min(idx, safePhotos.length - 1)];
  const imgClass = fit === 'contain' ? 'object-contain bg-gray-50' : 'object-cover';

  // Variant: main + vertical thumbnails on the right (like in Figma)
  if (variant === 'sideThumbs') {
    return (
      <div className={`grid grid-cols-[1fr_120px] gap-3 ${className}`}>
        {/* Main */}
        <div
          className={`relative overflow-hidden ${rounded} ${mainHeightClass} w-full cursor-pointer`}
          onClick={onClick}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
        >
          <img
            src={fileUrl(current.path)}
            alt={current.alt || 'Фото'}
            className={`w-full h-full ${imgClass}`}
            draggable={false}
            loading="lazy"
          />

          {/* Arrows */}
          {safePhotos.length > 1 && (
            <>
              <button
                type="button"
                onClick={prev}
                className="absolute left-2 top-1/2 -translate-y-1/2 bg-white hover:bg-white rounded-full w-8 h-8 flex items-center justify-center shadow-sm"
                aria-label="Previous photo"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={next}
                className="absolute right-2 top-1/2 -translate-y-1/2 bg-white hover:bg-white rounded-full w-8 h-8 flex items-center justify-center shadow-sm"
                aria-label="Next photo"
              >
                ›
              </button>
            </>
          )}

          {/* Dots */}
          {withDots && safePhotos.length > 1 && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-2">
              {safePhotos.map((p, i) => (
                <button
                  key={p.id ?? i}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIdx(i);
                  }}
                  className={`w-2 h-2 rounded-full ${
                    i === idx ? 'bg-white' : 'bg-white'
                  } shadow-sm`}
                  aria-label={`Go to photo ${i + 1}`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Thumbnails */}
        <div className="flex flex-col gap-2 overflow-auto pr-1 h-full max-h-full">
          {safePhotos.map((p, i) => (
            <button
              key={p.id ?? i}
              type="button"
              onClick={() => setIdx(i)}
              className={`rounded-xl overflow-hidden border bg-white ${
                i === idx ? 'ring-2 ring-offset-2' : ''
              }`}
              aria-label={`Select photo ${i + 1}`}
            >
              <img
                src={fileUrl(p.path)}
                alt=""
                className="w-full h-[74px] object-cover"
                draggable={false}
                loading="lazy"
              />
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Default variant (current behavior): swipeable carousel with arrows + dots
  return (
    <div
      className={`relative overflow-hidden ${rounded} ${mainHeightClass} w-full cursor-pointer ${className}`}
      onClick={onClick}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
    >
      {/* Track */}
      <div className="w-full h-full overflow-hidden">
        <div
          className="flex h-full transition-transform duration-300"
          style={{ transform: `translateX(-${idx * 100}%)` }}
        >
          {safePhotos.map((p, i) => (
            <img
              key={p.id ?? i}
              src={fileUrl(p.path)}
              alt={p.alt || 'Фото'}
              className={`w-full h-full ${imgClass} flex-shrink-0`}
              draggable={false}
              loading="lazy"
            />
          ))}
        </div>
      </div>

      {/* Arrows */}
      {safePhotos.length > 1 && (
        <>
          <button
            type="button"
            onClick={prev}
            className="absolute left-2 top-1/2 -translate-y-1/2 bg-white hover:bg-white rounded-full w-8 h-8 flex items-center justify-center shadow-sm"
            aria-label="Previous photo"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={next}
            className="absolute right-2 top-1/2 -translate-y-1/2 bg-white hover:bg-white rounded-full w-8 h-8 flex items-center justify-center shadow-sm"
            aria-label="Next photo"
          >
            ›
          </button>
        </>
      )}

      {/* Dots */}
      {withDots && safePhotos.length > 1 && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-2">
          {safePhotos.map((p, i) => (
            <button
              key={p.id ?? i}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIdx(i);
              }}
              className={`w-2 h-2 rounded-full ${i === idx ? 'bg-white' : 'bg-white'} shadow-sm`}
              aria-label={`Go to photo ${i + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
