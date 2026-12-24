"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A muted, looping clip that loads only when it scrolls near the screen and pauses when it leaves, so a page with
 * several stays light on a phone. A small button pauses and plays it. When the browser won't start it on its own
 * (an iPhone in Low Power Mode, "reduce motion"), the poster shows with a large play button instead.
 */
export function LazyVideo({ src, poster, label, className }: { src: string; poster: string; label: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [load, setLoad] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const paused = useRef(false); // paused by the visitor: don't restart on scroll

  const play = () => {
    const v = ref.current;
    if (!v) return;
    v.muted = true;
    v.play().then(
      () => setBlocked(false),
      () => setBlocked(true),
    );
  };

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setBlocked(true);
      paused.current = true;
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setLoad(true);
          if (!paused.current) play();
        } else v.pause();
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(v);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (load && !paused.current) play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) {
      paused.current = false;
      if (!load) setLoad(true);
      else play();
    } else {
      paused.current = true;
      v.pause();
    }
  };

  return (
    <div className={`clip${className ? ` ${className}` : ""}`}>
      <video
        ref={ref}
        src={load ? src : undefined}
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        aria-label={label}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onClick={toggle}
      />
      {blocked && !playing ? (
        <button type="button" className="clip-big" onClick={toggle} aria-label={`Пусни: ${label}`}>
          <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
            <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
          </svg>
        </button>
      ) : (
        <button type="button" className="clip-btn" onClick={toggle} aria-label={playing ? "Пауза" : "Пусни"}>
          {playing ? (
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
            </svg>
          )}
        </button>
      )}
    </div>
  );
}
