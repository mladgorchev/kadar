"use client";

import { useState } from "react";
import { formatPrice } from "@/lib/format";
import { fmtWhen } from "./PageCard";
import { STATUS_LABEL, type LogEntry, type PropertyStatus, type VideoItem } from "./shared";

export type Tab = "details" | "video" | "texts" | "banners" | "carousel" | "page" | "history";
export const TABS: { key: Tab; label: string }[] = [
  { key: "details", label: "Снимки и данни" },
  { key: "video", label: "Видео" },
  { key: "texts", label: "Текстове" },
  { key: "banners", label: "Банери" },
  { key: "carousel", label: "Карусел" },
  { key: "page", label: "Страница" },
  { key: "history", label: "История" },
];

const ORDER: PropertyStatus[] = ["active", "reduced", "reserved", "sold", "rented"];

/** What to make next for each status: the matching banner, and a new video after a price cut. */
const NEXT: Record<PropertyStatus, { tab: Tab; label: string }[]> = {
  active: [{ tab: "banners", label: "Банер „Нова оферта“" }, { tab: "carousel", label: "Карусел" }],
  reduced: [{ tab: "banners", label: "Банер „Намалена цена“" }, { tab: "video", label: "Видео с новата цена" }, { tab: "texts", label: "Текст за обявата" }],
  reserved: [{ tab: "banners", label: "Банер „Резервиран“" }],
  sold: [{ tab: "banners", label: "Банер „Продаден“" }],
  rented: [{ tab: "banners", label: "Банер „Отдаден“" }],
};

/**
 * Where the property is in its life. A price cut asks for the new price (the old one is kept for the banner and the
 * public page); each status offers what to make next.
 */
export function StatusBar(props: {
  status: PropertyStatus;
  priceEur: string;
  oldPrice: number | null;
  onChange: (status: PropertyStatus, price?: number) => Promise<string | null>;
  onGo: (tab: Tab) => void;
}) {
  const { status } = props;
  const [asking, setAsking] = useState(false);
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const set = async (s: PropertyStatus, p?: number) => {
    setBusy(true);
    setError("");
    const err = await props.onChange(s, p);
    setBusy(false);
    if (err) setError(err);
    else setAsking(false);
  };
  const pick = (s: PropertyStatus) => {
    setError("");
    if (s === "reduced") {
      setPrice("");
      setAsking(true);
      return;
    }
    setAsking(false);
    if (s !== status) set(s);
  };
  const newPrice = Number(price.replace(/\s/g, "").replace(",", "."));
  const current = Number(props.priceEur.replace(/\s/g, "").replace(",", "."));

  return (
    <section className="card status-card" aria-label="Статус на имота">
      <div className="status-row">
        <span className="status-title">Статус</span>
        <div className="seg wrap" role="group" aria-label="Статус">
          {ORDER.map((s) => (
            <button key={s} type="button" className={(asking ? s === "reduced" : s === status) ? "on" : ""} aria-pressed={s === status} onClick={() => pick(s)} disabled={busy}>
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </div>
      {asking ? (
        <form
          className="status-ask"
          onSubmit={(e) => {
            e.preventDefault();
            if (!Number.isFinite(newPrice) || newPrice <= 0) return setError("Въведете новата цена.");
            set("reduced", newPrice);
          }}
        >
          <label>
            <span>Нова цена (EUR){current > 0 ? `, сега ${formatPrice(current)}` : ""}</span>
            <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="155000" autoFocus />
          </label>
          <button type="submit" className="primary" disabled={busy}>{busy ? "Запазваме…" : "Запази цената"}</button>
          <button type="button" className="link-btn" onClick={() => { setAsking(false); setError(""); }}>Отказ</button>
        </form>
      ) : (
        <div className="status-next">
          {status === "reduced" && props.oldPrice && current > 0 && (
            <span className="muted">
              <s>{formatPrice(props.oldPrice)}</s> → {formatPrice(current)}
            </span>
          )}
          <span className="muted">Подгответе:</span>
          {NEXT[status].map((n) => (
            <button key={n.label} type="button" className="chip-btn" onClick={() => props.onGo(n.tab)}>{n.label}</button>
          ))}
        </div>
      )}
      {error && <p className="err" style={{ marginTop: 8 }}>{error}</p>}
    </section>
  );
}

const ICON: Record<LogEntry["kind"] | "video" | "created", string> = {
  status: "●",
  banner: "▣",
  carousel: "▤",
  text: "¶",
  page: "↗",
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
