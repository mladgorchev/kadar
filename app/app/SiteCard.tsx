"use client";

import { useEffect, useState } from "react";
import { putJson, type Api } from "./shared";

interface SiteSettings {
  on: boolean;
  about: string;
  index: boolean;
}
interface SiteState {
  slug: string | null;
  settings: SiteSettings;
  suggested?: string;
}

/**
 * Марка → „Страница на агенцията“: ogledom.bg/a/<адрес> with every published property page, the agents and „За нас“.
 * Owners and admins publish it; the address is chosen once (it can be changed, but old links stop working).
 */
export function SiteCard({ api, agencyId, canEdit }: { api: Api; agencyId: string; canEdit: boolean }) {
  const [st, setSt] = useState<SiteState | null>(null);
  const [slug, setSlug] = useState("");
  const [about, setAbout] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let live = true;
    api(`/api/agencies/${agencyId}/site`)
      .then(async (r) => {
        const j = await r.json();
        if (!live) return;
        if (!r.ok) return setError(j.error || "Не успяхме да заредим страницата.");
        setSt(j);
        setSlug(j.slug ?? j.suggested ?? "");
        setAbout(j.settings.about ?? "");
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [api, agencyId]);

  const save = async (patch: { on?: boolean; index?: boolean }) => {
    if (!st) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      const body: { slug?: string; settings: SiteSettings } = { settings: { ...st.settings, about, ...patch } };
      if (slug.trim() && slug.trim() !== st.slug) body.slug = slug.trim().toLowerCase();
      const r = await api(`/api/agencies/${agencyId}/site`, putJson(body));
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Не успяхме да запазим.");
      setSt(j);
      setSlug(j.slug ?? "");
      setNote(patch.on === true ? "Страницата е публикувана." : patch.on === false ? "Страницата е скрита." : "Запазено.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const url = st?.slug ? `${location.origin}/a/${st.slug}` : "";
  const copy = async () => {
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const changed = !!st && (about !== st.settings.about || (slug.trim() && slug.trim() !== st.slug));

  return (
    <section className="card" id="site">
      <div className="card-head">
        <h2>Страница на агенцията</h2>
        {st?.settings.on ? <span className="badge-tone ok dot">Публикувана</span> : <span className="muted">Всички имоти на едно място</span>}
      </div>
      {!st && !error && <p className="muted">Зареждаме…</p>}
      {error && <p className="field-hint warn-text">{error}</p>}
      {st && (
        <div className="stack">
          <p className="field-hint">
            Ваш сайт с всички имоти, чиято страница е публикувана: снимки, видео, цена и „Заявете оглед“. С брокерите и техните страници, ако показвате телефона
            на агента. Сложете линка във Facebook, в Google и в подписа на имейла.
          </p>
          {st.settings.on && url && (
            <div className="page-link">
              <a href={url} target="_blank" rel="noopener noreferrer">
                {url.replace(/^https?:\/\//, "")}
              </a>
              <button type="button" onClick={copy}>
                {copied ? "Копирано" : "Копирай линка"}
              </button>
            </div>
          )}
          <label>
            <span>Адрес</span>
            <div className="slug-field">
              <span className="muted">ogledom.bg/a/</span>
              <input
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                maxLength={40}
                placeholder="morski-imoti"
                disabled={!canEdit}
                aria-label="Адрес на страницата"
              />
            </div>
            {st.slug && slug.trim() !== st.slug && <span className="field-hint warn-text">Старият линк спира да работи.</span>}
          </label>
          <label>
            <span>За нас (по желание)</span>
            <textarea
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              maxLength={1200}
              rows={4}
              disabled={!canEdit}
              placeholder="Агенция в Бургас от 2012 г. Продаваме и отдаваме апартаменти и къщи в Бургас, Созопол и Поморие. Работим с купувачи от България и чужбина."
            />
            <span className="field-hint">Първият абзац излиза най-горе на страницата и в Google.</span>
          </label>
          {canEdit ? (
            <div className="row">
              {!st.settings.on ? (
                <button type="button" className="primary" onClick={() => save({ on: true })} disabled={busy || !slug.trim()}>
                  {busy ? "Публикуваме…" : "Публикувай страницата"}
                </button>
              ) : (
                <>
                  {changed && (
                    <button type="button" className="primary" onClick={() => save({})} disabled={busy}>
                      {busy ? "Запазваме…" : "Запази"}
                    </button>
                  )}
                  <button type="button" onClick={() => save({ on: false })} disabled={busy}>
                    Скрий страницата
                  </button>
                </>
              )}
              {note && <span className="muted">{note}</span>}
            </div>
          ) : (
            <p className="field-hint">Само собственикът или администратор може да публикува страницата.</p>
          )}
          {st.settings.on && canEdit && (
            <label className="check">
              <input type="checkbox" checked={st.settings.index} onChange={(e) => save({ index: e.target.checked })} disabled={busy} />
              <span>Показвай страницата в Google</span>
            </label>
          )}
        </div>
      )}
    </section>
  );
}
