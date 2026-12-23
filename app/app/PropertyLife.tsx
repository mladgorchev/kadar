"use client";

import { useEffect, useRef, useState } from "react";
import { BANNER_KINDS, type BannerKind } from "@/lib/banner";
import { formatPrice } from "@/lib/format";
import { fmtWhen } from "./PageCard";
import { STATUS_LABEL, type LogEntry, type PropertyStatus, type VideoItem } from "./shared";

export type Tab = "photos" | "details" | "promo" | "page" | "history";
export const TABS: { key: Tab; label: string }[] = [
  { key: "photos", label: "Снимки" },
  { key: "details", label: "Данни" },
  { key: "promo", label: "Публикуване" },
  { key: "page", label: "Страница" },
  { key: "history", label: "История" },
];

/**
 * Inside „Публикуване“: what the agency posts (the video, banners, a carousel, the portal listing); inside each, the
 * networks it goes to.
 */
export type Channel = "video" | `banner-${BannerKind}` | "carousel" | "portals";
export const CHANNEL_TABS: { key: Channel; label: string; hint: string }[] = [
  { key: "video", label: "Видео", hint: "Reels, TikTok, Facebook" },
  { key: "carousel", label: "Карусел", hint: "Няколко снимки наведнъж" },
  { key: "portals", label: "Сайтове за обяви", hint: "Текст и видео за imot.bg, alo.bg" },
];
/** Each banner type is its own item, under „Банери“. */
export const BANNER_TABS: { key: Channel; kind: BannerKind; label: string }[] = BANNER_KINDS.map((k) => ({ key: `banner-${k.key}` as Channel, kind: k.key, label: k.label }));
export const isChannel = (c: string | null): c is Channel => !!c && (CHANNEL_TABS.some((x) => x.key === c) || BANNER_TABS.some((x) => x.key === c));
/** Where things are posted, and where „Сподели“ opens on a computer. */
export type Network = "facebook" | "instagram" | "tiktok";

const ORDER: PropertyStatus[] = ["active", "reduced", "reserved", "sold", "rented"];
export const STATUS_COLOR: Record<PropertyStatus, string> = { active: "#1f9d63", reduced: "#f07a32", reserved: "#c98a12", sold: "#d4372c", rented: "#2563c9" };

/** What to make after each status change: the matching banner, and after a price cut a new video and texts. */
export const NEXT: Record<PropertyStatus, { tab: Tab; channel?: Channel; label: string }[]> = {
  active: [{ tab: "promo", channel: "banner-new", label: "Банер „Нова оферта“" }],
  reduced: [
    { tab: "promo", channel: "banner-reduced", label: "Банер „Намалена цена“" },
    { tab: "promo", channel: "video", label: "Видео с новата цена" },
    { tab: "promo", channel: "portals", label: "Текст за обявата" },
  ],
  reserved: [{ tab: "promo", channel: "banner-reserved", label: "Банер „Резервиран“" }],
  sold: [{ tab: "promo", channel: "banner-sold", label: "Банер „Продаден“" }],
  rented: [{ tab: "promo", channel: "banner-rented", label: "Банер „Отдаден“" }],
};

/**
 * The status as a small dropdown in the header, like a store's product status. A price cut asks for the new price
 * (the old one is kept for the banner and the public page).
 */
export function StatusMenu(props: { status: PropertyStatus; priceEur: string; onChange: (status: PropertyStatus, price?: number) => Promise<string | null> }) {
  const { status } = props;
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const set = async (s: PropertyStatus, p?: number) => {
    setBusy(true);
    setError("");
    const err = await props.onChange(s, p);
    setBusy(false);
    if (err) return setError(err);
    setOpen(false);
    setAsking(false);
  };
  const current = Number(props.priceEur.replace(/\s/g, "").replace(",", "."));
  const newPrice = Number(price.replace(/\s/g, "").replace(",", "."));

  return (
    <div className="status-menu" ref={box}>
      <button type="button" className="status-pill" aria-haspopup="menu" aria-expanded={open} onClick={() => { setOpen(!open); setAsking(false); setError(""); }}>
        <span className="dot" style={{ background: STATUS_COLOR[status] }} />
        {STATUS_LABEL[status]}
        <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m6 8 4 4 4-4" /></svg>
      </button>
      {open && (
        <div className="status-pop" role="menu">
          {asking ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!Number.isFinite(newPrice) || newPrice <= 0) return setError("Въведете новата цена.");
                set("reduced", newPrice);
              }}
            >
              <label>
                <span>Нова цена (EUR)</span>
                <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="155000" autoFocus />
              </label>
              {current > 0 && <p className="field-hint">Сега: {formatPrice(current)}. Старата цена остава зачеркната на банера и страницата.</p>}
              <div className="row" style={{ gap: 8, marginTop: 8 }}>
                <button type="submit" className="primary" disabled={busy}>{busy ? "Запазваме…" : "Запази"}</button>
                <button type="button" onClick={() => { setAsking(false); setError(""); }}>Назад</button>
              </div>
            </form>
          ) : (
            ORDER.map((s) => (
              <button
                key={s}
                type="button"
                role="menuitemradio"
                aria-checked={s === status}
                className={s === status ? "on" : ""}
                disabled={busy}
                onClick={() => {
                  setError("");
                  if (s === "reduced") {
                    setPrice("");
                    setAsking(true);
                  } else if (s !== status) set(s);
                  else setOpen(false);
                }}
              >
                <span className="dot" style={{ background: STATUS_COLOR[s] }} />
                {STATUS_LABEL[s]}
                {s === "reduced" && <span className="muted"> · нова цена</span>}
              </button>
            ))
          )}
          {error && <p className="err" style={{ marginTop: 6 }}>{error}</p>}
        </div>
      )}
    </div>
  );
}

const TEXT_HINT: Record<"facebook" | "instagram" | "tiktok" | "portal", string> = {
  facebook: "Пост за Facebook: няколко реда, контакт и 4 хаштага.",
  instagram: "За Instagram: кратко начало, което се вижда преди „още“, и повече хаштагове.",
  tiktok: "За TikTok: един-два реда и 5 хаштага.",
  portal: "За imot.bg, alo.bg и други: заглавие и описание, без хаштагове.",
};

/**
 * The text for one channel. Written automatically the first time the channel is opened, then kept with the property;
 * „Нов вариант“ writes it again. Warns when the price in it is no longer the property's price.
 */
export function ChannelText(props: {
  kind: "facebook" | "instagram" | "tiktok" | "portal";
  value: string;
  priceEur: string;
  canWrite: boolean;
  onChange: (v: string) => void;
  write: () => Promise<string>;
  onCopied: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const started = useRef(false);

  const run = async () => {
    setBusy(true);
    setNote("");
    setNote(await props.write());
    setBusy(false);
  };
  useEffect(() => {
    if (!props.value && props.canWrite && !started.current) {
      started.current = true;
      run();
    }
  }, [props.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(props.value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      props.onCopied();
    } catch {
      setNote("Копирането не успя: маркирайте текста и го копирайте ръчно.");
    }
  };
  const price = Number(props.priceEur.replace(/\s/g, "").replace(",", "."));
  const flat = props.value.replace(/[\s\u00a0.]/g, "");
  const stale = price > 0 && /(\d{2,3}[\s\u00a0.]?\d{3}\s?(€|евро|EUR)|€\s?\d{2,3}[\s\u00a0.]?\d{3})/i.test(props.value) && !flat.includes(String(Math.round(price)));

  return (
    <section className="card caption">
      <div className="card-head">
        <h2>Текст</h2>
        {props.value && (
          <button type="button" className="link-btn" onClick={run} disabled={busy}>
            {busy ? "Пишем…" : "Нов вариант"}
          </button>
        )}
      </div>
      <p className="muted" style={{ marginBottom: 8 }}>{TEXT_HINT[props.kind]}</p>
      {stale && (
        <div className="banner warn" style={{ marginBottom: 8 }}>
          Цената в текста е различна от цената на имота.{" "}
          <button type="button" className="link-btn" onClick={run} disabled={busy}>Напиши го с новата цена</button>
        </div>
      )}
      {props.value ? (
        <>
          <textarea value={props.value} onChange={(e) => props.onChange(e.target.value)} rows={props.kind === "portal" ? 14 : props.kind === "tiktok" ? 5 : 10} aria-label="Текст" />
          <button type="button" className="primary" style={{ marginTop: 8, width: "100%" }} onClick={copy}>{copied ? "Копирано" : "Копирай"}</button>
        </>
      ) : busy ? (
        <div className="text-wait"><div className="progress"><div /></div><p className="muted">Пишем текста…</p></div>
      ) : (
        <button type="button" onClick={run} disabled={!props.canWrite} style={{ width: "100%" }}>
          {props.canWrite ? "Напиши текста" : "Попълнете вида имот в „Данни“, за да напишем текста"}
        </button>
      )}
      {note && <p className="muted" style={{ marginTop: 8 }}>{note}</p>}
    </section>
  );
}

/** Where each channel's site opens on a computer, after the video is downloaded and the text copied. */
const SITE: Partial<Record<Network | "portals", { name: string; url: string }>> = {
  facebook: { name: "Facebook", url: "https://www.facebook.com/" },
  instagram: { name: "Instagram", url: "https://www.instagram.com/" },
  tiktok: { name: "TikTok", url: "https://www.tiktok.com/upload" },
};

/**
 * „Сподели“: copies the channel's text, then on a phone hands the video to the share menu (Facebook, Instagram,
 * TikTok and the rest installed there); on a computer, where browsers can't pass files to apps, it downloads the
 * video and opens the site. Returns what happened, for the note under the button.
 */
async function shareVideo(url: string, fileName: string, text: string, channel: Network | "portals"): Promise<{ note: string; shared: boolean }> {
  let copied = false;
  if (text) {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      // Without the clipboard the agent copies the text from the box above.
    }
  }
  const textNote = copied ? "Текстът е копиран: поставете го в публикацията." : text ? "Копирайте текста от полето горе." : "";
  const blob = await fetch(url).then((r) => {
    if (!r.ok) throw new Error("видеото не се изтегли");
    return r.blob();
  });
  const file = new File([blob], fileName, { type: "video/mp4" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return { note: textNote, shared: true };
    } catch (e) {
      if ((e as Error).name === "AbortError") return { note: "", shared: false };
      // Some phones refuse large files: fall back to the download below.
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  const site = SITE[channel];
  if (site) window.open(site.url, "_blank", "noopener");
  return { note: `Видеото е изтеглено${site ? ` и ${site.name} е отворен в нов раздел` : ""}. ${textNote}`.trim(), shared: true };
}

/** The property's latest video in the size a channel needs, with „Сподели“, or a way to make one. */
export function VideoGet(props: {
  video: VideoItem | null;
  format: "story" | "feed" | "listing";
  label: string;
  onMake: () => void;
  channel: Network | "portals";
  /** The channel's text, copied when sharing. */
  text?: string;
  fileName: string;
  onShared?: () => void;
}) {
  const v = props.video;
  const url = v ? (props.format === "feed" ? v.feed : props.format === "listing" ? v.listing : v.download) : null;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const share = async () => {
    if (!url) return;
    setBusy(true);
    setNote("");
    try {
      const r = await shareVideo(url, props.fileName, props.text ?? "", props.channel);
      setNote(r.note);
      if (r.shared) props.onShared?.();
    } catch (e) {
      setNote(`Не успяхме да споделим: ${e instanceof Error ? e.message : e}. Изтеглете видеото с бутона по-долу.`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card">
      <div className="card-head">
        <h2>{props.label}</h2>
        <span className="muted">{props.format === "feed" ? "4:5, 1080×1350" : props.format === "listing" ? "1:1, 1080×1080, без контакти" : "9:16, 1080×1920"}</span>
      </div>
      {v && url ? (
        <div className="video-get">
          {v.play && <video src={props.format === "listing" ? url : v.play} controls playsInline preload="metadata" className={props.format === "feed" ? "feed" : props.format === "listing" ? "square" : ""} />}
          <div className="stack">
            <p className="muted">Последното видео: {fmtWhen(v.createdAt)}{v.priceEur ? `, с цена ${formatPrice(v.priceEur)}` : ""}.</p>
            {props.channel !== "portals" && (
              <button type="button" className="primary" onClick={share} disabled={busy}>
                {busy ? "Подготвяме…" : `Сподели${SITE[props.channel] ? ` в ${SITE[props.channel]!.name}` : ""}`}
              </button>
            )}
            <a className={props.channel === "portals" ? "btn primary" : "btn"} href={url}>Изтегли видеото</a>
            {note && <p className="field-hint" style={{ margin: 0 }}>{note}</p>}
            <button type="button" className="link-btn" onClick={props.onMake}>Ново видео</button>
          </div>
        </div>
      ) : v ? (
        props.format === "listing" ? (
          <p className="muted">Това видео е направено преди версията за сайтове за обяви. <button type="button" className="link-btn" onClick={props.onMake}>Направете ново</button> и ще има и версия без контакти и надписи.</p>
        ) : (
          <p className="muted">Това видео е направено преди размера 4:5. <button type="button" className="link-btn" onClick={props.onMake}>Направете ново</button> и ще има и 4:5.</p>
        )
      ) : (
        <div className="stack">
          <p className="muted">Още няма видео за този имот.</p>
          <button type="button" className="cta" onClick={props.onMake}>Създай видео</button>
        </div>
      )}
    </section>
  );
}

const ICON: Record<LogEntry["kind"] | "video" | "created", string> = {
  status: "●",
  banner: "▣",
  carousel: "▤",
  text: "¶",
  page: "↗",
  share: "⤴",
  publish: "➚",
  photos: "✦",
  video: "▶",
  created: "+",
};

/** Everything that happened to the property, newest first: statuses, videos, banners, texts, its page. */
export function History(props: { log: LogEntry[]; videos: VideoItem[]; createdAt: string | null }) {
  const items: { at: string; kind: keyof typeof ICON; text: string }[] = [
    ...props.log,
    ...props.videos.filter((v) => v.status === "done").map((v) => ({ at: v.createdAt, kind: "video" as const, text: `Видео${v.durationSec ? `, ${Math.round(v.durationSec)} сек.` : ""}${v.priceEur ? `, с цена ${formatPrice(v.priceEur)}` : ""}` })),
    ...(props.createdAt ? [{ at: props.createdAt, kind: "created" as const, text: "Имотът е добавен" }] : []),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <section className="card">
      <div className="card-head">
        <h2>История</h2>
        <span className="muted">{items.length}</span>
      </div>
      <p className="field-hint" style={{ marginTop: 0 }}>Всичко направено за имота: статуси, видеа, банери, текстове и страницата му.</p>
      <ol className="history">
        {items.map((it, i) => (
          <li key={i} className={`h-${it.kind}`}>
            <span className="h-icon" aria-hidden="true">{ICON[it.kind]}</span>
            <span className="h-text">{it.text}</span>
            <time className="muted" dateTime={it.at}>{fmtWhen(it.at)}</time>
          </li>
        ))}
      </ol>
    </section>
  );
}
