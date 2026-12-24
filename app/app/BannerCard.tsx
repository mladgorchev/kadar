"use client";

import { useEffect, useRef, useState } from "react";
import { madeWith } from "@/lib/brand";
import {
  BANNER_FORMATS,
  BANNER_KINDS,
  BANNER_LAYOUTS,
  bannerLayoutFor,
  bannerCaption,
  bannerFileName,
  bannerPill,
  type BannerFormat,
  type BannerKind,
  type BannerLayout,
  drawBanner,
  loadImage,
} from "@/lib/banner";
import { BRAND_FONTS } from "@/lib/fonts";
import { type AgencyState, type PropertyForm, titleOf } from "./shared";

/** The agency's video font as a page font ("banner-<key>"), loaded once. Falls back to the page font. */
const loadedFonts = new Map<string, Promise<string>>();
export function brandFontFamily(key: keyof typeof BRAND_FONTS): Promise<string> {
  let p = loadedFonts.get(key);
  if (!p) {
    const family = `banner-${key}`;
    const face = new FontFace(family, `url(/api/fonts/${BRAND_FONTS[key].file}) format("truetype")`, { weight: "100 900" });
    p = face
      .load()
      .then((f) => {
        document.fonts.add(f);
        return family;
      })
      .catch(() => getComputedStyle(document.body).fontFamily);
    loadedFonts.set(key, p);
  }
  return p;
}

/** "Събота, 10 януари, 11:00–14:00" from the date and time fields. */
function whenText(date: string, from: string, to: string): string {
  if (!date) return "";
  const d = new Date(`${date}T12:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  let day = new Intl.DateTimeFormat("bg-BG", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(d);
  day = day[0].toUpperCase() + day.slice(1);
  const hours = from && to ? `${from}–${to}` : from ? `от ${from}` : "";
  return hours ? `${day}, ${hours}` : day;
}

const num = (s: string) => {
  const n = Number(s.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * Banners for a property that has a video, through its life: Нова оферта, Ексклузивно, Намалена цена, Ден на
 * отворените врати, Резервиран, Продаден, Отдаден. Drawn in the browser
 * (lib/banner.ts) from the property's photos and the brand; the preview is the downloaded file.
 */
export function BannerCard(props: {
  form: PropertyForm;
  photos: { name: string; url: string | null }[];
  brand: AgencyState;
  /**
   * Called before a download, share or publish: counts the property toward the plan if nothing has yet (a video,
   * banner or carousel). Throws the plan's limit message when there's no room.
   */
  claim?: () => Promise<void>;
  /** Free plan: the banner carries the "Създадено с …" line, like free videos. */
  tag: boolean;
  /** One banner type only (its own item in the menu): no type picker. */
  fixedKind?: BannerKind;
  /** The banner that goes with the property's status, and the price before its last cut. */
  initialKind?: BannerKind;
  initialOldPrice?: number | null;
  /** Post (4:5) or Story (9:16) first, by where the banner goes. */
  initialFormat?: BannerFormat;
  /** A line for the property's history when a banner is downloaded. */
  onMade?: (text: string) => void;
  /** Hands the current banner to „Публикувай“: whether it can be posted, and its image. */
  onMedia?: (m: { ready: boolean; why?: string; text?: string; images?: () => Promise<Blob[]> }) => void;
}) {
  const { form, brand } = props;
  const [pickedKind, setKind] = useState<BannerKind>(props.initialKind ?? "new");
  const kind = props.fixedKind ?? pickedKind;
  const [day, setDay] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [layout, setLayout] = useState<BannerLayout>(bannerLayoutFor(brand.style.layout));
  const [format, setFormat] = useState<BannerFormat>(props.initialFormat ?? "post");
  const [oldPrice, setOldPrice] = useState(props.initialOldPrice ? String(props.initialOldPrice) : "");
  const [newPrice, setNewPrice] = useState(form.priceEur);
  const [images, setImages] = useState<{
    photos: HTMLImageElement[];
    logo: HTMLImageElement | null;
  } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  // The first four photos and the logo, loaded once per change.
  const urls = props.photos
    .slice(0, 4)
    .map((p) => p.url)
    .filter((u): u is string => !!u);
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

  const title = form.title.trim() || titleOf(form) || "Имот";
  const place = [form.neighbourhood.trim(), form.city.trim()].filter(Boolean).join(", ");
  const size = num(form.sizeM2);
  const facts = [size ? `${Math.round(size * 10) / 10} м²` : "", form.rooms.trim(), form.floor.trim() ? `ет. ${form.floor.trim()}` : ""].filter(Boolean);
  const oldP = num(oldPrice);
  const newP = num(newPrice);
  const when = whenText(day, from, to);
  const priceProblem =
    kind === "reduced"
      ? !newP
        ? "Въведете новата цена."
        : oldP && oldP <= newP
          ? "Старата цена трябва да е по-висока от новата."
          : ""
      : kind === "openhouse" && !when
        ? "Изберете датата на деня на отворените врати."
        : kind === "openhouse" && from && to && to <= from
          ? "Краят трябва да е след началото."
          : "";

  // Draw whenever anything changes.
  useEffect(() => {
    if (!images || !canvas.current) return;
    let live = true;
    (async () => {
      const key = brand.font in BRAND_FONTS ? brand.font : "default";
      const f = BRAND_FONTS[key];
      const head = await brandFontFamily(key);
      const body = getComputedStyle(document.body).fontFamily;
      await Promise.all([document.fonts.load(`600 30px ${body}`), document.fonts.load(`500 30px ${body}`)]).catch(() => {});
      if (!live || !canvas.current) return;
      try {
        drawBanner(canvas.current, {
          kind,
          layout,
          format,
          title,
          type: form.type,
          place,
          facts,
          oldPrice: kind === "reduced" ? oldP : null,
          newPrice: bannerPill(kind) === "price" ? newP : null,
          when: kind === "openhouse" ? when : "",
          photos: images.photos,
          logo: images.logo,
          agencyName: brand.name,
          phone: brand.phone,
    agent: brand.agent,
          brandColor: brand.brandColor,
          accentColor: brand.accentColor,
          headFont: head,
          headWeight: f.bold ? 700 : 400,
          bodyFont: body,
          tag: props.tag ? madeWith("bg") : null,
        });
        setError("");
      } catch (e) {
        setError((e as Error).message);
      }
    })();
    return () => {
      live = false;
    };
  }, [
    images,
    kind,
    layout,
    format,
    title,
    form.type,
    place,
    facts.join("|"),
    oldP,
    newP,
    when,
    brand.name,
    brand.phone,
    brand.agent,
    brand.brandColor,
    brand.accentColor,
    brand.font,
    props.tag,
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  const download = async () => {
    if (!canvas.current || priceProblem) return;
    try {
      await props.claim?.();
    } catch (e) {
      return setError((e as Error).message);
    }
    canvas.current.toBlob(
      (blob) => {
        if (!blob) return setError("Банерът не можа да се запази. Опитайте отново.");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = bannerFileName(kind, title);
        props.onMade?.(
          [BANNER_KINDS.find((k) => k.key === kind)?.label, BANNER_LAYOUTS.find((l) => l.key === layout)?.label.toLowerCase(), BANNER_FORMATS.find((f) => f.key === format)?.label.toLowerCase()]
            .filter(Boolean)
            .join(", "),
        );
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      },
      "image/jpeg",
      0.92,
    );
  };
  const caption = bannerCaption(kind, {
    title,
    place,
    facts,
    oldPrice: oldP,
    newPrice: newP,
    when,
    phone: brand.phone,
    agent: brand.agent,
    agencyName: brand.name,
  });
  // What „Публикувай“ below can post: a 4:5 banner; a Story banner is posted by hand from the phone.
  const onMedia = props.onMedia;
  useEffect(() => {
    if (!onMedia) return;
    if (!images) return onMedia({ ready: false, why: props.photos.length ? "Банерът се зарежда…" : "Добавете снимки на имота." });
    if (priceProblem) return onMedia({ ready: false, why: priceProblem });
    if (format === "story") return onMedia({ ready: false, why: "Story банерите се публикуват от телефона: изтеглете банера и го качете като Story. Изберете „Публикация 4:5“, за да го публикувате оттук." });
    onMedia({
      ready: true,
      text: caption,
      images: async () => {
        await props.claim?.();
        const blob = await new Promise<Blob | null>((r) => (canvas.current ? canvas.current.toBlob(r, "image/jpeg", 0.92) : r(null)));
        if (!blob) throw new Error("Банерът не можа да се запази. Опитайте отново.");
        props.onMade?.(`${BANNER_KINDS.find((k) => k.key === kind)?.label ?? "банер"}, публикуван`);
        return [blob];
      },
    });
  }, [onMedia, images, priceProblem, format, kind, caption, props.photos.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Текстът не можа да се копира.");
    }
  };

  return (
    <section className="card" id="banner">
      <div className="card-head">
        <h2>{props.fixedKind ? `Банер „${BANNER_KINDS.find((k) => k.key === props.fixedKind)?.label}“` : "Банер"}</h2>
        <span className="muted">{props.fixedKind ? "Публикация 4:5 или Story 9:16" : "Нова оферта, нова цена, продаден и още"}</span>
      </div>
      {!props.photos.length ? (
        <p className="field-hint">Добавете снимки на имота, за да направите банер.</p>
      ) : (
        <div className="banner-grid">
          <div className="stack">
            {!props.fixedKind && (
            <div className="seg wrap" role="group" aria-label="Вид">
              {BANNER_KINDS.map((k) => (
                <button key={k.key} type="button" className={kind === k.key ? "on" : ""} aria-pressed={kind === k.key} onClick={() => setKind(k.key)}>
                  {k.label}
                </button>
              ))}
            </div>
            )}
            {(kind === "new" || kind === "exclusive") && (
              <label>
                <span>Цена (EUR)</span>
                <input value={newPrice} onChange={(e) => setNewPrice(e.target.value)} inputMode="decimal" placeholder="168000" />
                <span className="field-hint">Оставете празно, ако не искате цена на банера.</span>
              </label>
            )}
            {kind === "openhouse" && (
              <div className="stack">
                <label>
                  <span>Дата</span>
                  <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
                </label>
                <div className="grid">
                  <label>
                    <span>От</span>
                    <input type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
                  </label>
                  <label>
                    <span>До</span>
                    <input type="time" value={to} onChange={(e) => setTo(e.target.value)} />
                  </label>
                </div>
              </div>
            )}
            {kind === "reduced" && (
              <div className="grid">
                <label>
                  <span>Стара цена (EUR)</span>
                  <input value={oldPrice} onChange={(e) => setOldPrice(e.target.value)} inputMode="decimal" placeholder="185000" />
                </label>
                <label>
                  <span>Нова цена (EUR)</span>
                  <input value={newPrice} onChange={(e) => setNewPrice(e.target.value)} inputMode="decimal" placeholder="168000" />
                </label>
              </div>
            )}
            <div className="banner-field">
              <span>Изглед</span>
              <div className="seg" role="group" aria-label="Изглед">
                {BANNER_LAYOUTS.map((l) => (
                  <button key={l.key} type="button" className={layout === l.key ? "on" : ""} aria-pressed={layout === l.key} onClick={() => setLayout(l.key)}>
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="banner-field">
              <span>Размер</span>
              <div className="seg" role="group" aria-label="Размер">
                {BANNER_FORMATS.map((f) => (
                  <button key={f.key} type="button" className={format === f.key ? "on" : ""} aria-pressed={format === f.key} onClick={() => setFormat(f.key)}>
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            {priceProblem && <p className="field-hint warn-text">{priceProblem}</p>}
            {error && <p className="field-hint warn-text">{error}</p>}
            <button type="button" className="primary" onClick={download} disabled={!images || !!priceProblem}>
              Изтегли банера
            </button>
            <label>
              <span>Текст за публикацията</span>
              <textarea value={caption} readOnly rows={5} />
            </label>
            <button type="button" onClick={copy}>
              {copied ? "Копирано" : "Копирай текста"}
            </button>
            {!brand.phone.trim() && <p className="field-hint">Добавете телефон в марката, за да се вижда на банера.</p>}
            <p className="field-hint">
              Цветовете, шрифтът, логото и телефонът са от {brand.name.trim() ? `марката „${brand.name.trim()}“` : "марката"}. Снимките са първите от имота.
            </p>
          </div>
          <div className={`banner-preview ${format}`}>
            {images ? <canvas ref={canvas} aria-label="Преглед на банера" /> : <p className="muted">Зареждаме снимките…</p>}
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * A banner drawn off screen, as BannerCard draws it, for „Кажете какво да направя“: the 4:5 post format, the
 * layout that goes with the agency's video layout. Returns the JPEG and its post text; throws when something it needs is missing.
 */
export async function renderBanner(o: {
  form: PropertyForm;
  photos: { name: string; url: string | null }[];
  brand: AgencyState;
  tag: boolean;
  kind: BannerKind;
  oldPrice?: number | null;
  newPrice?: number | null;
  date?: string | null;
  from?: string | null;
  to?: string | null;
}): Promise<{ blob: Blob; caption: string; label: string }> {
  const { form, brand, kind } = o;
  const urls = o.photos
    .slice(0, 4)
    .map((p) => p.url)
    .filter((u): u is string => !!u);
  if (!urls.length) throw new Error("Добавете снимки на имота.");
  const photos = (await Promise.all(urls.map(loadImage))).filter((i): i is HTMLImageElement => !!i);
  const logo = brand.logoDataUrl ? await loadImage(brand.logoDataUrl) : null;
  const title = form.title.trim() || titleOf(form) || "Имот";
  const place = [form.neighbourhood.trim(), form.city.trim()].filter(Boolean).join(", ");
  const size = num(form.sizeM2);
  const facts = [size ? `${Math.round(size * 10) / 10} м²` : "", form.rooms.trim(), form.floor.trim() ? `ет. ${form.floor.trim()}` : ""].filter(Boolean);
  const newP = o.newPrice ?? num(form.priceEur);
  const oldP = kind === "reduced" ? (o.oldPrice ?? null) : null;
  const when = kind === "openhouse" ? whenText(o.date ?? "", o.from ?? "", o.to ?? "") : "";
  if (kind === "reduced" && !newP) throw new Error("Няма нова цена за банера „Намалена цена“.");
  if (kind === "reduced" && oldP && oldP <= newP!) throw new Error("Старата цена трябва да е по-висока от новата.");
  if (kind === "openhouse" && !when) throw new Error("Няма дата за деня на отворените врати.");
  const key = brand.font in BRAND_FONTS ? brand.font : "default";
  const head = await brandFontFamily(key);
  const body = getComputedStyle(document.body).fontFamily;
  await Promise.all([document.fonts.load(`600 30px ${body}`), document.fonts.load(`500 30px ${body}`)]).catch(() => {});
  const canvas = document.createElement("canvas");
  drawBanner(canvas, {
    kind,
    layout: bannerLayoutFor(brand.style.layout),
    format: "post",
    title,
    type: form.type,
    place,
    facts,
    oldPrice: oldP,
    newPrice: bannerPill(kind) === "price" ? newP : null,
    when,
    photos,
    logo,
    agencyName: brand.name,
    phone: brand.phone,
    agent: brand.agent,
    brandColor: brand.brandColor,
    accentColor: brand.accentColor,
    headFont: head,
    headWeight: BRAND_FONTS[key].bold ? 700 : 400,
    bodyFont: body,
    tag: o.tag ? madeWith("bg") : null,
  });
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.92));
  if (!blob) throw new Error("Банерът не можа да се запази. Опитайте отново.");
  const caption = bannerCaption(kind, { title, place, facts, oldPrice: oldP, newPrice: newP, when, phone: brand.phone, agent: brand.agent, agencyName: brand.name });
  return { blob, caption, label: BANNER_KINDS.find((k) => k.key === kind)?.label ?? "Банер" };
}
