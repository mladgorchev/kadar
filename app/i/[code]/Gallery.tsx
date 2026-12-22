"use client";

import { useState } from "react";
import { Lightbox } from "@/components/Lightbox";

/** The page's photos side by side; a tap opens them full screen. */
export function Gallery(props: { code: string; count: number; title: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const images = Array.from({ length: props.count }, (_, i) => ({ src: `/api/pages/${props.code}/photo/${i}`, alt: `${props.title}: снимка ${i + 1} от ${props.count}` }));
  return (
    <>
      <section className="pp-gallery" aria-label="Снимки">
        {images.map((img, i) => (
          <button key={i} type="button" className="pp-photo" onClick={() => setOpen(i)} aria-label={`Отвори снимка ${i + 1} на цял екран`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.src} alt={img.alt} loading={i < 2 ? "eager" : "lazy"} />
          </button>
        ))}
      </section>
      {open !== null && <Lightbox images={images} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}
