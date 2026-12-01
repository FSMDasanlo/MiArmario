import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export function GarmentThumbnail({ src }: { src: string }) {
  const thumbnailRef = useRef<HTMLSpanElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number; width: number; height: number } | null>(null);

  useEffect(() => {
    const thumbnail = thumbnailRef.current;
    const item = thumbnail?.closest('.garment-picker-item');
    if (!thumbnail || !item) return;

    function show() {
      if (!thumbnail) return;
      const rect = thumbnail.getBoundingClientRect();
      const width = Math.max(0, Math.min(240, window.innerWidth - 16));
      const height = Math.max(0, Math.min(300, window.innerHeight - 16));
      const right = rect.right + 8;
      const left = right + width <= window.innerWidth - 8 ? right : Math.max(8, rect.left - width - 8);
      setPosition({ left, top: Math.max(8, Math.min(rect.top, window.innerHeight - height - 8)), width, height });
    }

    function hide() { setPosition(null); }
    function onMouseEnter() {
      if (window.matchMedia('(hover: hover)').matches) show();
    }
    function onFocus(event: Event) {
      if (event.target instanceof HTMLElement && event.target.matches(':focus-visible')) show();
    }

    thumbnail.addEventListener('mouseenter', onMouseEnter);
    thumbnail.addEventListener('mouseleave', hide);
    item.addEventListener('focusin', onFocus);
    item.addEventListener('focusout', hide);
    return () => {
      thumbnail.removeEventListener('mouseenter', onMouseEnter);
      thumbnail.removeEventListener('mouseleave', hide);
      item.removeEventListener('focusin', onFocus);
      item.removeEventListener('focusout', hide);
    };
  }, []);

  useEffect(() => {
    if (!position) return;
    function hide() { setPosition(null); }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') hide();
    }
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [position]);

  return <>
    <span ref={thumbnailRef} className="garment-thumbnail"><img src={src} alt="" /></span>
    {position && createPortal(
      <div className="garment-thumbnail-preview" style={position} aria-hidden="true"><img src={src} alt="" /></div>,
      document.body,
    )}
  </>;
}
