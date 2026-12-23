"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A muted, looping example video that loads only when it scrolls near the screen and pauses when it leaves,
 * so a page with several of them stays light on a phone. With "reduce motion" it shows the poster and controls.
 */
export function LazyVideo({ src, poster, label, className }: { src: string; poster: string; label: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [load, setLoad] = useState(false);
  const [still, setStill] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStill(true);
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setLoad(true);
          v.play().catch(() => {});
        } else v.pause();
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(v);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (load) ref.current?.play().catch(() => {});
  }, [load]);
  return (
    <video
      ref={ref}
      className={className}
      src={load || still ? src : undefined}
      poster={poster}
      muted
      loop
      playsInline
      preload="none"
      controls={still}
      aria-label={label}
    />
  );
}
