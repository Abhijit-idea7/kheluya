import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { imageUrl } from '@/lib/shop';

/**
 * Pictures you can swipe with a finger (native scroll-snap, so it feels like the phone's own gallery),
 * with dots underneath, arrows on bigger screens and optional thumbnails.
 */
export default function SwipeGallery({
  images, alt, frameClass = 'aspect-[3/4]', thumbs = false, overlay,
}: { images: string[]; alt: string; frameClass?: string; thumbs?: boolean; overlay?: React.ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const n = images.length;

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const on = () => setI(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener('scroll', on, { passive: true });
    return () => el.removeEventListener('scroll', on);
  }, []);
  const go = (k: number) => {
    const el = track.current;
    if (!el) return;
    const to = Math.max(0, Math.min(n - 1, k));
    el.scrollTo({ left: to * el.clientWidth, behavior: 'smooth' });
  };

  return (
    <div>
      <div className="relative">
        <div
          ref={track}
          className="flex overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-2xl"
          aria-roledescription="carousel"
        >
          {images.map((src, k) => (
            <div key={src + k} className={`snap-center shrink-0 w-full ${frameClass} grid place-items-center`} aria-label={`${k + 1} / ${n}`}>
              <img src={imageUrl(src)} alt={k === 0 ? alt : ''} loading={k === 0 ? 'eager' : 'lazy'} decoding="async" draggable={false} className="max-h-full max-w-full w-full h-full object-contain select-none" />
            </div>
          ))}
        </div>
        {overlay}
        {n > 1 && (
          <>
            <button type="button" onClick={() => go(i - 1)} disabled={i === 0} aria-label="मागील चित्र"
              className="hidden sm:grid absolute left-2 top-1/2 -translate-y-1/2 place-items-center h-11 w-11 rounded-full border-2 border-ink bg-paper/90 disabled:opacity-0">
              <ChevronLeft size={24} strokeWidth={2.8} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => go(i + 1)} disabled={i === n - 1} aria-label="पुढील चित्र"
              className="hidden sm:grid absolute right-2 top-1/2 -translate-y-1/2 place-items-center h-11 w-11 rounded-full border-2 border-ink bg-paper/90 disabled:opacity-0">
              <ChevronRight size={24} strokeWidth={2.8} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      {n > 1 && (
        <div className="mt-2 flex justify-center gap-2" aria-hidden="true">
          {images.map((_, k) => (
            <button key={k} type="button" tabIndex={-1} onClick={() => go(k)}
              className={`h-2.5 rounded-full transition-all ${k === i ? 'w-6 bg-ink' : 'w-2.5 bg-ink/30'}`} />
          ))}
        </div>
      )}
      {thumbs && n > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((src, k) => (
            <button key={src + k} type="button" onClick={() => go(k)} aria-label={`${k + 1}`}
              className={`shrink-0 w-16 aspect-[3/4] rounded-lg border-[3px] overflow-hidden bg-[#F3ECDD] ${k === i ? 'border-ink' : 'border-line'}`}>
              <img src={imageUrl(src, 'sm')} alt="" loading="lazy" className="w-full h-full object-contain" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
