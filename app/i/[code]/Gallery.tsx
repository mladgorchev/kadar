"use client";

import { useEffect, useRef, useState } from "react";
import { Lightbox } from "@/components/Lightbox";

/**
 * The property's photos. Computers: one large photo with up to four beside it, like a holiday-rental page; phones: a
 * full-width swipe with a counter. „Всички снимки“ opens every photo in a long scrolling view, and a tap on any
 * photo opens it full screen.
 */
export function Gallery(props: { code: string; count: number; title: string; label: string; status: string; video: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const [tour, setTour] = useState(false);
  const [at, setAt] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const images = Array.from({ length: props.count }, (_, i) => ({
    src: `/api/pages/${props.code}/photo/${i}`,
    alt: `${props.title}: снимка ${i + 1} от ${props.count}`,
  }));
  const grid = images.slice(0, props.count >= 5 ? 5 : props.count >= 3 ? 3 : props.count);

  useEffect(() => {
    if (!tour) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && open === null && setTour(false);
    document.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = "";
    };
  }, [tour, open]);

  const onScroll = () => {
    const el = strip.current;
    if (el) setAt(Math.round(el.scrollLeft / el.clientWidth));
  };

  if (!props.count) return null;

  return (
    <>
      <section className="pg" aria-label="Снимки">
        {props.label && <span className={`pg-label pp-${props.status}`}>{props.label}</span>}
        {/* Computers */}
        <div className={`pg-grid pg-n${grid.length}`}>
          {grid.map((img, i) => (
            <button key={i} type="button" className="pg-cell" onClick={() => setOpen(i)} aria-label={`Отвори снимка ${i + 1}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.src} alt={img.alt} loading={i < 3 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} />
            </button>
          ))}
        </div>
        {/* Phones */}
        <div className="pg-strip" ref={strip} onScroll={onScroll}>
          {images.map((img, i) => (
            <button key={i} type="button" className="pg-slide" onClick={() => setOpen(i)} aria-label={`Отвори снимка ${i + 1}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.src} alt={img.alt} loading={i < 2 ? "eager" : "lazy"} />
            </button>
          ))}
        </div>
        {props.count > 1 && (
          <span className="pg-count" aria-hidden="true">
            {at + 1} / {props.count}
          </span>
        )}
        <div className="pg-actions">
          {props.video && (
            <a className="pg-btn" href="#video">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
              Видео
            </a>
          )}
          {props.count > 1 && (
            <button type="button" className="pg-btn" onClick={() => setTour(true)}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
              </svg>
              Всички {props.count} снимки
            </button>
          )}
        </div>
      </section>

      {tour && (
        <div className="pg-tour" role="dialog" aria-modal="true" aria-label="Всички снимки">
          <div className="pg-tour-top">
            <button type="button" className="pg-close" onClick={() => setTour(false)} aria-label="Затвори">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <span>{props.title}</span>
          </div>
          <div className="pg-tour-grid">
            {images.map((img, i) => (
              <button
                key={i}
                type="button"
                className={`pg-tour-cell${i % 3 === 0 ? " wide" : ""}`}
                onClick={() => setOpen(i)}
                aria-label={`Отвори снимка ${i + 1}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.src} alt={img.alt} loading={i < 4 ? "eager" : "lazy"} />
              </button>
            ))}
          </div>
        </div>
      )}
      {open !== null && <Lightbox images={images} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** „Споделете“: the phone's share sheet, or the link copied on a computer. */
export function ShareButton({ title }: { title: string }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }
    } catch {
      /* closed */
    }
  };
  return (
    <button type="button" className="pp-link-btn" onClick={share}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
      </svg>
      {done ? "Линкът е копиран" : "Споделете"}
    </button>
  );
}

/** A long description: the first lines, then „Прочетете още“. */
export function ReadMore({ paragraphs }: { paragraphs: string[] }) {
  const [all, setAll] = useState(false);
  const long = paragraphs.join(" ").length > 420 || paragraphs.length > 3;
  return (
    <div className={`pp-text${long && !all ? " clamped" : ""}`}>
      {paragraphs.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
      {long && (
        <button type="button" className="pp-more" onClick={() => setAll(!all)}>
          {all ? "Покажи по-малко" : "Прочетете още"}
        </button>
      )}
    </div>
  );
}
