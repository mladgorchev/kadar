"use client";

import { useState } from "react";
import { fmtWhen } from "./PageCard";
import { json, type Api } from "./shared";

export type Platform = "facebook" | "instagram" | "tiktok";
export const PLATFORM_NAME: Record<Platform, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok" };

export interface PublishState {
  on: boolean;
  allowed: boolean;
  accounts: { id: string; platform: Platform; username: string }[];
  error?: string;
}

export interface PostView {
  id: string;
  platform: Platform;
  account: string;
  at: string;
  scheduledFor: string | null;
  status: string;
  url: string | null;
  error: string | null;
  stats: { views: number; likes: number; comments: number; shares: number; saves: number } | null;
}

const STATUS: Record<string, string> = {
  published: "Публикувано",
  scheduled: "Насрочено",
  publishing: "Публикува се…",
  pending: "Публикува се…",
  partial: "Частично",
  failed: "Неуспешно",
  cancelled: "Отменено",
  draft: "Чернова",
};

const num = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)} хил.` : n.toLocaleString("bg-BG"));

/** The local date-time input's value for "now + minutes", for the schedule field's default and minimum. */
function localIn(minutes: number): string {
  const d = new Date(Date.now() + minutes * 60e3);
  d.setSeconds(0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
}

/**
 * „Публикувай“ for one channel: connect the agency's account once, then post the property's newest video with the
 * channel's text, now or at a set time, and see how each post does.
 */
export function PublishCard(props: {
  platform: Platform;
  api: Api;
  propertyId: string;
  state: PublishState | null;
  posts: PostView[];
  text: string;
  hasVideo: boolean;
  canConnect: boolean;
  onPublished: () => void;
  onPlan: () => void;
}) {
  const { platform, state } = props;
  const name = PLATFORM_NAME[platform];
  const account = state?.accounts.find((a) => a.platform === platform) ?? null;
  const posts = props.posts.filter((p) => p.platform === platform);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState(() => localIn(60 * 3));

  if (!state || !state.on) return null;

  const connect = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await props.api("/api/publish", json({ platform, propertyId: props.propertyId }));
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Грешка");
      window.location.href = j.url;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const publish = async () => {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const at = later ? new Date(when).toISOString() : null;
      const res = await props.api(`/api/properties/${props.propertyId}/publish`, json({ platform, text: props.text, at }));
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Грешка");
      setNote(at ? `Насрочено за ${fmtWhen(at)}.` : `Изпратено към ${name}. След минута-две ще се появи там.`);
      setLater(false);
      props.onPublished();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card publish">
      <div className="card-head">
        <h2>Публикувай във {name}</h2>
        {account && <span className="badge-tone ok">{account.username || name}</span>}
      </div>

      {!state.allowed ? (
        <div className="stack">
          <p className="muted">Публикувайте видеото направо във {name} и вижте харесванията и гледанията. Включено е в платените планове.</p>
          <button type="button" onClick={props.onPlan}>Виж плановете</button>
        </div>
      ) : !account ? (
        <div className="stack">
          <p className="muted">
            {platform === "facebook"
              ? "Свържете Facebook страницата на агенцията веднъж. После публикувате с един бутон."
              : platform === "instagram"
                ? "Свържете Instagram профила на агенцията веднъж (бизнес или авторски профил). После публикувате с един бутон."
                : "Свържете TikTok профила на агенцията веднъж. После публикувате с един бутон."}
          </p>
          {props.canConnect ? (
            <button type="button" className="primary" onClick={connect} disabled={busy}>
              {busy ? "Отваряме…" : `Свържи ${name}`}
            </button>
          ) : (
            <p className="field-hint">Профилите се свързват от собственика или администратор на екипа.</p>
          )}
          {state.error && <p className="err">{state.error}</p>}
        </div>
      ) : !props.hasVideo ? (
        <p className="muted">Направете видео за имота, за да го публикувате.</p>
      ) : (
        <div className="stack">
          <p className="muted">
            {platform === "instagram" ? "Видеото излиза като Reel и в профила." : platform === "tiktok" ? "Видеото излиза публично." : "Видеото излиза на страницата."} С текста
            горе.
          </p>
          <div className="seg" role="group" aria-label="Кога">
            <button type="button" className={!later ? "on" : ""} aria-pressed={!later} onClick={() => setLater(false)}>Сега</button>
            <button type="button" className={later ? "on" : ""} aria-pressed={later} onClick={() => setLater(true)}>Насрочи</button>
          </div>
          {later && (
            <label>
              <span>Дата и час</span>
              <input type="datetime-local" value={when} min={localIn(10)} max={localIn(6 * 24 * 60)} onChange={(e) => setWhen(e.target.value)} />
            </label>
          )}
          <button type="button" className="cta" onClick={publish} disabled={busy || !props.text.trim()}>
            {busy ? "Публикуваме…" : later ? `Насрочи във ${name}` : `Публикувай във ${name}`}
          </button>
          {!props.text.trim() && <p className="field-hint">Първо напишете текста горе.</p>}
        </div>
      )}
      {error && <p className="err" style={{ marginTop: 8 }}>{error}</p>}
      {note && <p className="ok" style={{ marginTop: 8 }}>{note}</p>}

      {posts.length > 0 && (
        <ul className="post-list">
          {posts.map((p) => (
            <li key={p.id}>
              <div className="post-top">
                <span className={`badge-tone ${p.status === "published" ? "ok" : p.status === "failed" ? "crit" : ""}`}>{STATUS[p.status] ?? p.status}</span>
                <span className="muted">{fmtWhen(p.scheduledFor && p.status === "scheduled" ? p.scheduledFor : p.at)}</span>
                {p.url && (
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="link-btn">Отвори ↗</a>
                )}
              </div>
              {p.stats ? (
                <div className="post-stats">
                  <span><strong>{num(p.stats.views)}</strong> гледания</span>
                  <span><strong>{num(p.stats.likes)}</strong> харесвания</span>
                  <span><strong>{num(p.stats.comments)}</strong> коментара</span>
                  <span><strong>{num(p.stats.shares)}</strong> споделяния</span>
                </div>
              ) : p.status === "published" ? (
                <p className="field-hint" style={{ margin: 0 }}>Резултатите идват до около 2 часа след публикуването.</p>
              ) : null}
              {p.error && <p className="err" style={{ margin: 0 }}>{p.error}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
