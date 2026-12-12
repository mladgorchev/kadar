"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/AdminShell";
import { formatPrice } from "@/lib/format";
import { emptyProperty, fromForm, fmtDay, json, MAX_PROPERTY_PHOTOS, NeedsCode, prepareImage, titleOf, uploadPhotos, eachLimited, type Api, type PropertySummary, type SavedAgency } from "./shared";

/** Имоти: every property of the workspace, newest first, as cards with the cover photo. */
export function PropertiesList(props: {
  list: PropertySummary[] | null;
  note: string;
  agencies: SavedAgency[] | null;
  multi: boolean;
  onOpen: (id: string) => void;
  onNew: () => void;
}) {
  const { list, agencies, multi } = props;
  const [q, setQ] = useState("");
  const [client, setClient] = useState("all");
  const byId = useMemo(() => new Map((agencies ?? []).map((a) => [a.id, a])), [agencies]);
  const shown = (list ?? []).filter((p) => {
    if (multi && client !== "all" && (p.agencyId ?? "none") !== client) return false;
    if (!q.trim()) return true;
    const d = p.data as Record<string, string>;
    return [d.title, d.type, d.city, d.neighbourhood, d.rooms].join(" ").toLowerCase().includes(q.trim().toLowerCase());
  });

  return (
    <>
      <PageHeader title="Имоти" sub={list ? `${list.length} ${list.length === 1 ? "имот" : "имота"}` : undefined}>
        <button type="button" className="primary" onClick={props.onNew}>Нов имот</button>
      </PageHeader>
      <div className="list-wrap">
        {props.note && <div className="banner crit">{props.note}</div>}
        {list && list.length > 0 && (
          <div className="filters">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Търсене по заглавие, квартал, град…" aria-label="Търсене" />
            {multi && agencies && agencies.length > 0 && (
              <select value={client} onChange={(e) => setClient(e.target.value)} aria-label="Клиент">
                <option value="all">Всички клиенти</option>
                {agencies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                <option value="none">Без клиент</option>
              </select>
            )}
          </div>
        )}
        {list === null && !props.note && <p className="muted">Зареждаме…</p>}
        {list && list.length === 0 && (
          <section className="card">
            <div className="empty">
              <strong>Добавете първия си имот</strong>
              <span>Поставете линк към обявата или въведете данните и снимките. После правите видеа за имота, когато поискате.</span>
              <button type="button" className="primary" onClick={props.onNew}>Нов имот</button>
            </div>
          </section>
        )}
        {list && list.length > 0 && shown.length === 0 && <p className="muted">Няма имоти, които да отговарят на търсенето.</p>}
        <div className="prop-grid">
          {shown.map((p) => {
            const d = p.data as Record<string, string | number | null>;
            const a = p.agencyId ? byId.get(p.agencyId) : null;
            const place = [d.neighbourhood, d.city].filter(Boolean).join(", ");
            return (
              <button key={p.id} type="button" className="prop-card" onClick={() => props.onOpen(p.id)}>
                <div className="prop-cover">
                  {p.cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.cover} alt="" loading="lazy" />
                  ) : (
                    <span className="prop-nophoto">{p.photosRemovedAt ? "Снимките са изтрити" : "Без снимки"}</span>
                  )}
                  {p.videos > 0 && <span className="prop-badge">{p.videos} {p.videos === 1 ? "видео" : "видеа"}</span>}
                </div>
                <div className="prop-body">
                  <strong className="prop-title">{titleOf(d as Record<string, string>)}</strong>
                  <span className="prop-price">{typeof d.priceEur === "number" ? formatPrice(d.priceEur) : "Без цена"}</span>
                  <span className="muted">{place || " "}</span>
                  <span className="prop-meta">
                    {multi && a && (
                      <span className="chip">
                        <span className="swatch" style={{ background: a.brandColor, borderColor: a.accentColor || a.brandColor }} />
                        {a.name}
                      </span>
                    )}
                    <span className="muted">{fmtDay(p.updatedAt)}</span>
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

/** Нов имот: from a listing link (details and photos filled in), or by hand. */
export function NewProperty(props: {
  api: Api;
  agencies: SavedAgency[] | null;
  multi: boolean;
  defaultClient: string | null;
  onCreated: (id: string, notes: string[]) => void;
  onCancel: () => void;
}) {
  const { api } = props;
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [client, setClient] = useState<string>(props.defaultClient ?? "");

  const create = async (data: Record<string, unknown>, sourceUrl: string | null) => {
    const res = await api("/api/properties", json({ data, sourceUrl, agencyId: client || null }));
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || "Имотът не беше създаден.");
    return j.property.id as string;
  };

  const fromListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setError("");
    setBusy("Четем обявата…");
    try {
      const res = await api("/api/import", json({ url: url.trim() }));
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Грешка");
      const id = await create({ ...fromForm({ ...emptyProperty, ...data.property }) }, url.trim());

      const urls: string[] = data.photos.slice(0, MAX_PROPERTY_PHOTOS);
      const blobs: (Blob | null)[] = new Array(urls.length).fill(null);
      let done = 0;
      setBusy(`Сваляме снимките… 0 от ${urls.length}`);
      await eachLimited(urls, async (u, i) => {
        try {
          const r = await api(`/api/import/photo?url=${encodeURIComponent(u)}`);
          if (r.ok) blobs[i] = await prepareImage(await r.blob());
        } catch (err) {
          if (err instanceof NeedsCode) throw err;
        }
        setBusy(`Сваляме снимките… ${++done} от ${urls.length}`);
      });
      const got = blobs.filter((b): b is Blob => !!b);
      setBusy(`Запазваме снимките… 0 от ${got.length}`);
      const notes: string[] = [`Внесени са данните и ${got.length} снимки от ${data.source}. Проверете ги.`];
      try {
        await uploadPhotos(api, id, got, [], (n) => setBusy(`Запазваме снимките… ${n} от ${got.length}`));
      } catch (err) {
        notes.push((err as Error).message);
      }
      if (data.photos.length > MAX_PROPERTY_PHOTOS) notes.push(`Обявата има ${data.photos.length} снимки: взети са първите ${MAX_PROPERTY_PHOTOS}.`);
      if (got.length < urls.length) notes.push(`${urls.length - got.length} снимки не можаха да бъдат свалени.`);
      if (data.advertiser) notes.push(`Обява от: ${data.advertiser}.`);
      props.onCreated(id, [...notes, ...(data.notes ?? [])]);
    } catch (err) {
      setError(err instanceof NeedsCode ? err.message : `Обявата не беше внесена: ${err instanceof Error ? err.message : err}`);
      setBusy("");
    }
  };

  const byHand = async () => {
    setError("");
    setBusy("Създаваме имота…");
    try {
      props.onCreated(await create({}, null), []);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy("");
    }
  };

  return (
    <>
      <PageHeader title="Нов имот" sub="Започнете от обявата: попълваме данните и снимките вместо вас.">
        <button type="button" onClick={props.onCancel} disabled={!!busy}>Отказ</button>
      </PageHeader>
      <div className="layout single">
        <div>
          {props.multi && props.agencies && props.agencies.length > 0 && (
            <section className="card">
              <label>
                <span>Клиент</span>
                <select value={client} onChange={(e) => setClient(e.target.value)} disabled={!!busy}>
                  <option value="">Без клиент</option>
                  {props.agencies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
              <p className="field-hint">Видеата на имота излизат с марката на този клиент.</p>
            </section>
          )}
          <section className="card hero-card">
            <h2>Линк към обявата</h2>
            <form className="import-row" onSubmit={fromListing} style={{ marginTop: 12 }}>
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                type="url"
                inputMode="url"
                placeholder="https://www.alo.bg/…"
                aria-label="Линк към обявата"
                disabled={!!busy}
                autoFocus
              />
              <button type="submit" className="primary" disabled={!!busy || !url.trim()}>
                {busy ? "Момент…" : "Създай от обявата"}
              </button>
            </form>
            {busy && (
              <div className="stack" style={{ marginTop: 12 }}>
                <div className="progress"><div /></div>
                <p className="muted">{busy}</p>
              </div>
            )}
            {error && <div className="banner crit" style={{ marginTop: 12 }}>{error}</div>}
            <p className="field-hint">Засега внасяме от alo.bg. За други сайтове въведете имота ръчно.</p>
            <div className="or"><span>или</span></div>
            <button type="button" onClick={byHand} disabled={!!busy} style={{ width: "100%" }}>Въведи имота ръчно</button>
          </section>
        </div>
      </div>
    </>
  );
}
