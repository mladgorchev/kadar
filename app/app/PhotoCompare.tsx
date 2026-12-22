"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { enhancePhoto } from "@/lib/enhance";
import "@/components/lightbox.css";

export interface ComparePhoto {
  name: string;
  url: string | null;
  /** The original, when this photo is the improved one. */
  original?: string | null;
}

/**
 * „Подобри“, one photo at a time: the photo before and after, side by side under a slider the agent drags. A photo
 * not yet improved gets its improved version made in the browser first (nothing is saved until „Запази“); an
 * improved one is shown against its original, with „Върни оригинала“.
 */
export function PhotoCompare(props: {
  photos: ComparePhoto[];
  start: number;
  onSave: (name: string, blob: Blob) => Promise<void>;
  onRestore: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const { photos, onClose } = props;
  const n = photos.length;
  const [i, setI] = useState(Math.min(Math.max(0, props.start), n - 1));
  const [pos, setPos] = useState(50);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  // Improved versions made here and not saved yet, by photo name.
  const [previews, setPreviews] = useState<Record<string, { url: string; blob: Blob }>>({});
  const made = useRef(previews);
  made.current = previews;
  const box = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const dragging = useRef(false);

  const go = useCallback((d: number) => {
    setI((x) => (x + d + n) % n);
    setPos(50);
    setError("");
  }, [n]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, [onClose]);
  useEffect(() => () => Object.values(made.current).forEach((p) => URL.revokeObjectURL(p.url)), []);

  const photo = photos[Math.min(i, n - 1)];
  const improved = !!photo?.original;

  // A photo not yet improved: make its improved version (once).
  useEffect(() => {
    if (!photo?.url || photo.original || made.current[photo.name]) return;
    let live = true;
    setBusy("Подобряваме…");
    enhancePhoto(photo.url)
      .then((blob) => {
        if (!live) return;
        setPreviews((p) => ({ ...p, [photo.name]: { url: URL.createObjectURL(blob), blob } }));
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => live && setBusy(""));
    return () => {
      live = false;
    };
  }, [photo?.name, photo?.url, photo?.original]);

  if (!photo) return null;
  const preview = previews[photo.name];
  const before = improved ? photo.original : photo.url;
  const after = improved ? photo.url : preview?.url;

  const moveTo = (x: number) => {
    const r = box.current?.getBoundingClientRect();
    if (r) setPos(Math.min(100, Math.max(0, ((x - r.left) / r.width) * 100)));
  };
  const save = async () => {
    if (!preview) return;
    setBusy("Запазваме…");
    setError("");
    try {
      await props.onSave(photo.name, preview.blob);
      // Saved: on to the next photo not yet improved, if there is one after this.
      const next = photos.findIndex((p, k) => k > i && !p.original && p.url);
      if (next > i) {
        setI(next);
        setPos(50);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };
  const restore = async () => {
    setBusy("Връщаме оригинала…");
    setError("");
    try {
      await props.onRestore(photo.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };
  const done = photos.filter((p) => p.original).length;

  return (
    <div className="lb pc" role="dialog" aria-modal="true" aria-label={`Подобряване: снимка ${i + 1} от ${n}`}>
      <div className="lb-top">
        <span className="lb-count">
          Снимка {i + 1} от {n}
          <span className="pc-done"> · подобрени {done}</span>
        </span>
        <button ref={closeBtn} type="button" className="lb-btn" onClick={onClose} aria-label="Затвори">
          ×
        </button>
      </div>

      <div className="pc-stage">
        {n > 1 && (
          <button type="button" className="lb-btn pc-nav" onClick={() => go(-1)} aria-label="Предишна снимка">
            ‹
          </button>
        )}
        <div
          ref={box}
          className="pc-box"
          onPointerDown={(e) => {
            if (!after) return;
            dragging.current = true;
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            moveTo(e.clientX);
          }}
          onPointerMove={(e) => dragging.current && moveTo(e.clientX)}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {before && <img className="pc-img" src={before} alt={`Снимка ${i + 1}, преди`} draggable={false} />}
          {after && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="pc-img pc-after" src={after} alt={`Снимка ${i + 1}, след`} draggable={false} style={{ clipPath: `inset(0 0 0 ${pos}%)` }} />
          )}
          {after && (
            <>
              <span className="pc-tag left">Преди</span>
              <span className="pc-tag right">След</span>
              <span className="pc-line" style={{ left: `${pos}%` }}>
                <span
                  className="pc-handle"
                  role="slider"
                  tabIndex={0}
                  aria-label="Преди и след"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(pos)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft") setPos((p) => Math.max(0, p - 5));
                    if (e.key === "ArrowRight") setPos((p) => Math.min(100, p + 5));
                  }}
                >
                  ‹ ›
                </span>
              </span>
            </>
          )}
          {!after && busy && <span className="pc-wait">{busy}</span>}
        </div>
        {n > 1 && (
          <button type="button" className="lb-btn pc-nav" onClick={() => go(1)} aria-label="Следваща снимка">
            ›
          </button>
        )}
      </div>

      <div className="pc-bar">
        {error ? (
          <span className="pc-note err">{error}</span>
        ) : (
          <span className="pc-note">
            {improved
              ? "Тази снимка е подобрена. Плъзнете линията, за да видите оригинала."
              : "Светлина, цветове и острота. Нищо не се добавя и не се маха. Плъзнете линията, за да сравните."}
          </span>
        )}
        <div className="pc-actions">
          {improved ? (
            <button type="button" onClick={restore} disabled={!!busy}>
              {busy || "Върни оригинала"}
            </button>
          ) : (
            <>
              {n > 1 && (
                <button type="button" onClick={() => go(1)} disabled={!!busy && !!preview}>
                  Остави както е
                </button>
              )}
              <button type="button" className="primary" onClick={save} disabled={!preview || !!busy}>
                {busy && preview ? busy : "✦ Запази подобрената"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
