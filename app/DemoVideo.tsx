"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The example video in the home page phone. Plays silently on a loop (browsers don't allow sound to start by
 * itself); "Пусни със звук" restarts it with the voice. Waits for a tap when the visitor prefers less motion
 * or has data saving on.
 */
export function DemoVideo({ src, poster }: { src: string; poster: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [sound, setSound] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (saveData || calm) return;
    v.play().catch(() => {});
  }, []);

  const withSound = () => {
    const v = ref.current;
    if (!v) return;
    v.muted = false;
    v.currentTime = 0;
    v.play().catch(() => {});
    setSound(true);
  };
  const toggleMute = () => {
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    setSound(!v.muted);
    if (v.paused) v.play().catch(() => {});
  };

  return (
    <div className="sx-demo">
      <video
        ref={ref}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        aria-label="Примерно видео: тристаен апартамент в Лазур, Бургас"
      />
      <span className="sx-mock-tag">Пример</span>
      {!sound ? (
        <button type="button" className={`sx-demo-sound${playing ? " small" : ""}`} onClick={withSound}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg>
          Пусни със звук
        </button>
      ) : (
        <button type="button" className="sx-demo-mute" onClick={toggleMute} aria-label="Спри звука">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      )}
    </div>
  );
}
