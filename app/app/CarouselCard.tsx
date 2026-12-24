"use client";

import { useEffect, useRef, useState } from "react";
import { madeWith } from "@/lib/brand";
import { bannerFileName, loadImage } from "@/lib/banner";
import { drawSlide, MAX_SLIDES, type Slide, slidesFor } from "@/lib/carousel";
import { BRAND_FONTS } from "@/lib/fonts";
import { zip } from "@/lib/zip";
import { brandFontFamily } from "./BannerCard";
import { type AgencyState, type PropertyForm, titleOf } from "./shared";

const num = (s: string) => {
  const n = Number(s.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
};

const toBlob = (c: HTMLCanvasElement) => new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.92));

/**
 * A carousel post for a property with a video: a cover with the price, the next photos with the logo, and a
 * contact slide, 1080×1350 each (lib/carousel.ts). Shared to the phone's apps in one go where the browser can,
 * downloaded as a ZIP, or one slide at a time.
 */
export function CarouselCard(props: {
  form: PropertyForm;
  photos: { name: string; url: string | null }[];
  brand: AgencyState;
  /**
   * Called before a download, share or publish: counts the property toward the plan if nothing has yet (a video,
   * banner or carousel). Throws the plan's limit message when there's no room.
   */
  claim?: () => Promise<void>;
  tag: boolean;
  /** A line for the property's history when slides are downloaded or shared. */
  onMade?: (text: string) => void;
  /** The channel's text, copied before the slides go to the share menu. */
  shareText?: string;
  /** Hands the slides to „Публикувай“: whether they can be posted, and their images. */
  onMedia?: (m: { ready: boolean; why?: string; images?: () => Promise<Blob[]> }) => void;
}) {
  const { form, brand } = props;
  const urls = props.photos.map((p) => p.url).filter((u): u is string => !!u).slice(0, MAX_SLIDES - 1);
  const [count, setCount] = useState(Math.min(urls.length, 6));
  const [images, setImages] = useState<{ photos: HTMLImageElement[]; logo: HTMLImageElement | null } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);

  const urlKey = JSON.stringify([urls.map((u) => u.split("?")[0]), brand.logoDataUrl?.length]);
  useEffect(() => {
    let live = true;
    (async () => {
      const photos = (await Promise.all(urls.map(loadImage))).filter((i): i is HTMLImageElement => !!i);
      const logo = brand.logoDataUrl ? await loadImage(brand.logoDataUrl) : null;
      if (live) setImages({ photos, logo });
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlKey]);

  useEffect(() => {
    try {
      const probe = new File([new Uint8Array(1)], "a.jpg", { type: "image/jpeg" });
      setCanShare(!!navigator.canShare?.({ files: [probe] }));
    } catch {
      setCanShare(false);
    }
  }, []);

  const n = images ? Math.max(1, Math.min(count, images.photos.length)) : 0;
  const slides: Slide[] = images && images.photos.length ? slidesFor(images.photos.length, n) : [];
  const title = form.title.trim() || titleOf(form) || "Имот";
  const place = [form.neighbourhood.trim(), form.city.trim()].filter(Boolean).join(", ");
  const size = num(form.sizeM2);
  const facts = [size ? `${Math.round(size * 10) / 10} м²` : "", form.rooms.trim(), form.floor.trim() ? `ет. ${form.floor.trim()}` : ""].filter(Boolean);
  const price = num(form.priceEur);

  useEffect(() => {
    if (!images || !slides.length) return;
    let live = true;
    (async () => {
      const key = brand.font in BRAND_FONTS ? brand.font : "default";
      const head = await brandFontFamily(key);
      const body = getComputedStyle(document.body).fontFamily;
      await Promise.all([document.fonts.load(`600 30px ${body}`), document.fonts.load(`500 30px ${body}`)]).catch(() => {});
      if (!live) return;
      try {
        const input = {
          title,
          place,
          facts,
          price,
          photos: images.photos,
          logo: images.logo,
          agencyName: brand.name,
          phone: brand.phone,
          agent: brand.agent,
          brandColor: brand.brandColor,
          accentColor: brand.accentColor,
          headFont: head,
          headWeight: BRAND_FONTS[key].bold ? 700 : 400,
          bodyFont: body,
          tag: props.tag ? madeWith("bg") : null,
          lang: "bg" as const,
          look: brand.style.layout ?? "classic",
        };
        slides.forEach((s, i) => {
          const c = canvases.current[i];
          if (c) drawSlide(c, input, s);
        });
        setError("");
      } catch (e) {
        setError((e as Error).message);
      }
    })();
    return () => {
      live = false;
    };
  }, [images, n, title, place, facts.join("|"), price, brand.name, brand.phone, brand.agent, brand.brandColor, brand.accentColor, brand.font, brand.style.layout, props.tag]); // eslint-disable-line react-hooks/exhaustive-deps

  const base = bannerFileName("new", title).replace(/^nova-oferta-?/, "").replace(/\.jpg$/, "") || "imot";
  const fileName = (i: number) => `${base}-${String(i + 1).padStart(2, "0")}.jpg`;

  const files = async () => {
    await props.claim?.();
    const out: File[] = [];
    for (let i = 0; i < slides.length; i++) {
      const c = canvases.current[i];
      const b = c && (await toBlob(c));
      if (!b) throw new Error("Слайдовете не можаха да се запазят. Опитайте отново.");
      out.push(new File([b], fileName(i), { type: "image/jpeg" }));
    }
    return out;
  };
  const onMedia = props.onMedia;
  useEffect(() => {
    if (!onMedia) return;
    if (!images) return onMedia({ ready: false, why: urls.length ? "Слайдовете се зареждат…" : "Добавете снимки на имота." });
    if (slides.length < 2) return onMedia({ ready: false, why: "Нужни са поне 2 слайда." });
    onMedia({
      ready: true,
      images: async () => (await files()).slice(0, 10),
    });
  }, [onMedia, images, slides.length, urls.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (blob: Blob, name: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await f();
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const share = () =>
    run(async () => {
      const fs = await files();
      if (props.shareText) await navigator.clipboard.writeText(props.shareText).catch(() => {});
      await navigator.share({ files: fs });
      props.onMade?.(`${fs.length} слайда, споделени`);
    });
  const downloadAll = () =>
    run(async () => {
      const fs = await files();
      const z = zip(await Promise.all(fs.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }))));
      save(z, `karusel-${base}.zip`);
      props.onMade?.(`${fs.length} слайда, изтеглени`);
    });
  const downloadOne = (i: number) =>
    run(async () => {
      await props.claim?.();
      const c = canvases.current[i];
      const b = c && (await toBlob(c));
      if (b) save(b, fileName(i));
    });

  return (
    <section className="card" id="carousel">
      <div className="card-head">
        <h2>Карусел</h2>
        <span className="muted">Публикация с няколко снимки, 4:5</span>
      </div>
      {!urls.length ? (
        <p className="field-hint">Добавете снимки на имота.</p>
      ) : (
        <div className="stack">
          <div className="carousel-strip" aria-label="Слайдове">
            {images ? (
              slides.map((s, i) => (
                <button key={`${s.kind}-${i}`} type="button" className="carousel-slide" onClick={() => downloadOne(i)} title="Изтегли този слайд">
                  <canvas ref={(el) => { canvases.current[i] = el; }} aria-label={`Слайд ${i + 1}`} />
                  <span>{i + 1}</span>
                </button>
              ))
            ) : (
              <p className="muted">Зареждаме снимките…</p>
            )}
          </div>
          {images && images.photos.length > 1 && (
            <label className="carousel-count">
              <span>Снимки в карусела: {n}</span>
              <input type="range" min={1} max={images.photos.length} value={n} onChange={(e) => setCount(Number(e.target.value))} />
            </label>
          )}
          {error && <p className="field-hint warn-text">{error}</p>}
          <div className="row">
            {canShare && (
              <button type="button" className="primary" onClick={share} disabled={!images || busy}>
                Сподели
              </button>
            )}
            <button type="button" className={canShare ? "" : "primary"} onClick={downloadAll} disabled={!images || busy}>
              {busy ? "Подготвяме…" : `Изтегли всички (${slides.length || "…"}, ZIP)`}
            </button>
          </div>
          <p className="field-hint">
            Корица с цената, снимките с логото Ви и последен слайд за контакт. Натиснете слайд, за да изтеглите само него. Текстът е най-горе
            на страницата. Снимките са в реда от имота.
          </p>
        </div>
      )}
    </section>
  );
}
