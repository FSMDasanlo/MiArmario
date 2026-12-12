import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export function GarmentThumbnail({ src, label }: { src: string; label?: string }) {
  const thumbnailRef = useRef<HTMLSpanElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number; width: number; height: number } | null>(null);

  useEffect(() => {
    const thumbnail = thumbnailRef.current;
    const item = thumbnail?.closest('.garment-picker-item');
    if (!thumbnail) return;
    const hoverTarget = thumbnail.closest('.recommendation-piece') ?? thumbnail;
    const focusTarget = item ?? thumbnail;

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
    function onPointerEnter(event: Event) {
      if (event instanceof PointerEvent && event.pointerType !== 'touch') show();
    }
    function onFocus(event: Event) {
      if (event.target instanceof HTMLElement && event.target.matches(':focus-visible')) show();
    }

    hoverTarget.addEventListener('pointerenter', onPointerEnter);
    hoverTarget.addEventListener('pointerleave', hide);
    focusTarget.addEventListener('focusin', onFocus);
    focusTarget.addEventListener('focusout', hide);
    return () => {
      hoverTarget.removeEventListener('pointerenter', onPointerEnter);
      hoverTarget.removeEventListener('pointerleave', hide);
      focusTarget.removeEventListener('focusin', onFocus);
      focusTarget.removeEventListener('focusout', hide);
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
    <span ref={thumbnailRef} className="garment-thumbnail" tabIndex={label ? 0 : undefined} role={label ? 'img' : undefined} aria-label={label}><img src={src} alt="" /></span>
    {position && createPortal(
      <div className="garment-thumbnail-preview" style={position} aria-hidden="true"><img src={src} alt="" /></div>,
      document.body,
    )}
  </>;
}
