"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { putJson, type Api } from "./shared";

interface PageSettings {
  tourUrl: string;
  showPrice: boolean;
  showVideo: boolean;
}
interface PageState {
  code: string | null;
  on: boolean;
  settings: PageSettings;
  views: number;
}
export interface LeadView {
  id: string;
  propertyId: string | null;
  propertyTitle: string;
  name: string;
  phone: string;
  message: string;
  createdAt: string;
  seen: boolean;
}

export const fmtWhen = (iso: string) =>
  new Intl.DateTimeFormat("bg-BG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** A request: name, phone to call, the message and when. */
export function LeadItem({ l, showProperty, onOpen }: { l: LeadView; showProperty?: boolean; onOpen?: (id: string) => void }) {
  const tel = l.phone.replace(/[^\d+]/g, "");
  return (
    <li className={`lead${l.seen ? "" : " new"}`}>
      <div className="lead-main">
        <strong>{l.name}</strong>
        <a href={`tel:${tel}`}>{l.phone}</a>
        {!l.seen && <span className="badge-tone info">Нова</span>}
      </div>
      {showProperty && l.propertyId && (
        <button type="button" className="link-btn lead-prop" onClick={() => onOpen?.(l.propertyId!)}>
          {l.propertyTitle || "Имот"}
        </button>
      )}
      {l.message && <p className="lead-msg">{l.message}</p>}
      <span className="muted lead-when">{fmtWhen(l.createdAt)}</span>
    </li>
  );
}

/**
 * The property's public page: publish or hide it, the link and QR code to share, a 3D tour, what shows, and
 * the viewing requests that came from it.
 */
export function PageCard({
  id,
  api,
  hasPhotos,
  hasVideo,
  onEvent,
}: {
  id: string;
  api: Api;
  hasPhotos: boolean;
  hasVideo: boolean;
  /** A line for the property's history when the page is published or hidden. */
  onEvent?: (text: string) => void;
}) {
  const [page, setPage] = useState<PageState | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [leads, setLeads] = useState<LeadView[]>([]);
  const [tour, setTour] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState("");

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await api(`/api/properties/${id}/page`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Грешка");
        if (!live) return;
        setPage(data.page);
        setUrl(data.url);
        setLeads(data.leads);
        setTour(data.page.settings.tourUrl);
      } catch (e) {
        if (live) setError((e as Error).message);
      }
    })();
    return () => {
      live = false;
    };
  }, [id, api]);

  useEffect(() => {
    if (!url) return setQr("");
    QRCode.toDataURL(url, { width: 1024, margin: 2, errorCorrectionLevel: "M" }).then(setQr, () => setQr(""));
  }, [url]);

  const save = async (patch: { on?: boolean; settings?: PageSettings }) => {
    setBusy(true);
    setError("");
    try {
      const res = await api(`/api/properties/${id}/page`, putJson(patch));
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Грешка");
      if (patch.on !== undefined && patch.on !== page?.on) onEvent?.(patch.on ? "публикувана" : "скрита");
      setPage(data.page);
      setUrl(data.url);
      setTour(data.page.settings.tourUrl);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const settings = page?.settings ?? { tourUrl: "", showPrice: true, showVideo: true };
  const tourChanged = tour.trim() !== settings.tourUrl;
  const tourBad = tour.trim() !== "" && !/^https?:\/\/\S+\.\S+/.test(tour.trim());

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Линкът не можа да се копира: маркирайте го и го копирайте ръчно.");
    }
  };
  const downloadQr = () => {
    if (!qr || !page?.code) return;
    const a = document.createElement("a");
    a.href = qr;
    a.download = `qr-${page.code}.png`;
    a.click();
  };

  return (
    <section className="card" id="page">
      <div className="card-head">
        <h2>Страница на имота</h2>
        {page?.on ? <span className="badge-tone ok dot">Публикувана</span> : <span className="muted">Линк и QR код за купувачите</span>}
      </div>
      {!page && !error && <p className="muted">Зареждаме…</p>}
      {error && <p className="field-hint warn-text">{error}</p>}
      {page && (
        <div className="stack">
          {!page.on && (
            <>
              <p className="field-hint">
                Страница със снимките, видеото, данните и Вашия телефон, с бутон „Заявете оглед“. Пратете линка във Viber, сложете го в публикацията или
                QR кода на табелата. Заявките идват тук.
              </p>
              <button type="button" className="primary" onClick={() => save({ on: true })} disabled={busy || !hasPhotos}>
                {busy ? "Публикуваме…" : "Публикувай страницата"}
              </button>
              {!hasPhotos && <p className="field-hint">Добавете снимки, за да публикувате страницата.</p>}
            </>
          )}
          {page.on && url && (
            <>
              <div className="page-link">
                <a href={url} target="_blank" rel="noopener noreferrer">
                  {url.replace(/^https?:\/\//, "")}
                </a>
                <button type="button" onClick={copy}>
                  {copied ? "Копирано" : "Копирай линка"}
                </button>
              </div>
              <div className="page-qr">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {qr && <img src={qr} alt="QR код към страницата" />}
                <div className="stack">
                  <p className="field-hint">QR кодът води към страницата. Сложете го на табелата „Продава се“, на листовка или визитка.</p>
                  <button type="button" onClick={downloadQr} disabled={!qr}>
                    Изтегли QR кода
                  </button>
                  <p className="muted">Прегледи: {page.views}</p>
                </div>
              </div>
            </>
          )}

          <label>
            <span>3D разходка (по желание)</span>
            <input value={tour} onChange={(e) => setTour(e.target.value)} placeholder="https://my.matterport.com/show/?m=…" inputMode="url" />
            <span className="field-hint">Линк от Matterport, Kuula или друга 3D / 360° разходка. Matterport и Kuula се показват направо на страницата.</span>
          </label>
          {tourBad && <p className="field-hint warn-text">Поставете целия линк, започващ с https://</p>}
          {tourChanged && (
            <button type="button" onClick={() => save({ settings: { ...settings, tourUrl: tour.trim() } })} disabled={busy || tourBad}>
              Запази линка
            </button>
          )}
          <label className="check">
            <input type="checkbox" checked={settings.showPrice} onChange={(e) => save({ settings: { ...settings, showPrice: e.target.checked } })} disabled={busy} />
            <span>Покажи цената</span>
          </label>
          {hasVideo && (
            <label className="check">
              <input type="checkbox" checked={settings.showVideo} onChange={(e) => save({ settings: { ...settings, showVideo: e.target.checked } })} disabled={busy} />
              <span>Покажи видеото</span>
            </label>
          )}
          <p className="field-hint">На страницата няма точен адрес и имена на собственици: само данните, снимките и видеото от имота.</p>

          <div className="leads-block">
            <h3>Заявки за оглед {leads.length > 0 && <span className="muted">({leads.length})</span>}</h3>
            {leads.length === 0 ? (
              <p className="muted">{page.on ? "Още няма заявки." : "Заявките от страницата ще се появят тук."}</p>
            ) : (
              <ul className="leads">
                {leads.map((l) => (
                  <LeadItem key={l.id} l={l} />
                ))}
              </ul>
            )}
          </div>

          {page.on && (
            <button type="button" className="link-btn danger-link" onClick={() => confirm("Да скрием ли страницата? Линкът и QR кодът спират да работят, докато не я публикувате отново.") && save({ on: false })} disabled={busy}>
              Скрий страницата
            </button>
          )}
        </div>
      )}
    </section>
  );
}
