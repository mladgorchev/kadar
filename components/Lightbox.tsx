"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import "./lightbox.css";

/**
 * A photo full screen, with the others a swipe, an arrow key or a button away. Escape, the close button or a
 * click beside the photo closes it.
 */
export function Lightbox(props: { images: { src: string; alt: string }[]; start: number; onClose: () => void }) {
  const { images, onClose } = props;
  const [i, setI] = useState(props.start);
  const n = images.length;
  const go = useCallback((d: number) => setI((x) => (x + d + n) % n), [n]);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, [go, onClose]);

  // The next photo starts loading before it's needed.
  useEffect(() => {
    if (n > 1) new Image().src = images[(i + 1) % n].src;
  }, [i, n, images]);

  const img = images[i];
  if (!img) return null;
  return (
    <div
      className="lb"
      role="dialog"
      aria-modal="true"
      aria-label={`Снимка ${i + 1} от ${n}`}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const t = touch.current;
        touch.current = null;
        if (!t) return;
        const dx = e.changedTouches[0].clientX - t.x;
        const dy = e.changedTouches[0].clientY - t.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
        else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) onClose();
      }}
    >
      <div className="lb-top">
        <span className="lb-count">
          {i + 1} / {n}
        </span>
        <button ref={closeBtn} type="button" className="lb-btn" onClick={onClose} aria-label="Затвори">
          ✕
        </button>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={img.src} className="lb-img" src={img.src} alt={img.alt} onClick={(e) => e.stopPropagation()} />
      {n > 1 && (
        <>
          <button type="button" className="lb-btn lb-prev" onClick={() => go(-1)} aria-label="Предишна снимка">
            ‹
          </button>
          <button type="button" className="lb-btn lb-next" onClick={() => go(1)} aria-label="Следваща снимка">
            ›
          </button>
        </>
      )}
    </div>
  );
}
