"use client";

import { useState } from "react";
import { fmtWhen } from "./PageCard";
import { nextFreeSlot, postTime } from "./post-time";
import { json, type Api } from "./shared";

export type Platform = "facebook" | "instagram" | "tiktok";
export const PLATFORM_NAME: Record<Platform, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok" };

export interface PublishState {
  on: boolean;
  allowed: boolean;
  accounts: { id: string; platform: Platform; username: string }[];
  error?: string;
}

/** What is posted: the property's video, a banner or a carousel. */
export type Product = "video" | "banner" | "carousel";
const PRODUCT_WORD: Record<Product, string> = { video: "видеото", banner: "банера", carousel: "карусела" };

/** Whether the product is ready to post, and (banners, carousels) how to get its images. */
export interface Media {
  ready: boolean;
  /** Why it can't be posted yet, e.g. "Направете видео за имота". */
  why?: string;
  /** The product's own text (a banner's), posted in place of the network's. */
  text?: string;
  /** The images to upload and post (JPEG); none for the video, which is already stored. */
  images?: () => Promise<Blob[]>;
}

export interface PostView {
  id: string;
  kind?: Product;
  platform: Platform;
  account: string;
  at: string;
  scheduledFor: string | null;
  status: string;
  url: string | null;
  error: string | null;
  stats: { views: number; likes: number; comments: number; shares: number; saves: number } | null;
  removedAt?: string | null;
  canDelete?: boolean;
  canCancel?: boolean;
}

const STATUS: Record<string, string> = {
  published: "Публикувано",
  scheduled: "Насрочено",
  publishing: "Публикува се…",
  pending: "Публикува се…",
  partial: "Частично",
  failed: "Неуспешно",
  cancelled: "Отменено",
  deleted: "Изтрито",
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
 * „Публикувай“ for one product on one network: post it with the network's text, now or at a set time, and see how
 * each post did. Accounts are connected once for the agency, in „Социални мрежи“.
 */
export function PublishCard(props: {
  product: Product;
  platform: Platform;
  api: Api;
  propertyId: string;
  state: PublishState | null;
  posts: PostView[];
  text: string;
  media: Media;
  onSocial: () => void;
  onPublished: () => void;
  onPlan: () => void;
}) {
  const { platform, state } = props;
  const name = PLATFORM_NAME[platform];
  const account = state?.accounts.find((a) => a.platform === platform) ?? null;
  const posts = props.posts.filter((p) => p.platform === platform && (p.kind ?? "video") === props.product);
  const what = PRODUCT_WORD[props.product];
  const text = props.media.text ?? props.text;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState(() => localIn(60 * 3));

  if (!state || !state.on) return null;

  const remove = async (p: PostView) => {
    const ask = p.canCancel ? `Да отменим ли насрочената публикация във ${name}? Няма да излезе.` : `Да изтрием ли публикацията от ${name}? Изтрива се и там, с харесванията и коментарите.`;
    if (!confirm(ask)) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      const res = await props.api(`/api/properties/${props.propertyId}/publish?post=${encodeURIComponent(p.id)}`, { method: "DELETE" });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Грешка");
      setNote(p.canCancel ? "Публикацията е отменена." : `Изтрита от ${name}.`);
      props.onPublished();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // „Следващ свободен ден“: the first day with nothing posted or scheduled by the agency, at its posting time.
  const freeDay = async () => {
    setError("");
    setNote("");
    try {
      const r = await props.api("/api/posts");
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Календарът не се зареди.");
      const slot = nextFreeSlot((j.posts ?? []).map((p: { when: string }) => p.when));
      if (slot) setWhen(slot);
      else setNote("Следващите 6 дни вече имат публикации: изберете ден и час.");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const publish = async () => {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const at = later ? new Date(when).toISOString() : null;
      let media: string[] | undefined;
      if (props.media.images) {
        // Banners and slides are drawn here: upload them first, where the posting service can fetch them.
        const blobs = await props.media.images();
        const t = await props.api(`/api/properties/${props.propertyId}/media`, json({ count: blobs.length }));
        const tj = await t.json();
        if (!t.ok) throw new Error(tj.error || "Изображенията не бяха качени.");
        const targets: { name: string; url: string; method: string; headers: Record<string, string> }[] = tj.targets;
        const ok = await Promise.all(targets.map((u, i) => fetch(u.url, { method: u.method, headers: u.headers, body: blobs[i] }).then((r) => r.ok).catch(() => false)));
        if (ok.includes(false)) throw new Error("Изображенията не бяха качени. Опитайте отново.");
        media = targets.map((u) => u.name);
      }
      const res = await props.api(`/api/properties/${props.propertyId}/publish`, json({ platform, text, at, kind: props.product, media }));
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
        <h2>Публикувай {what} във {name}</h2>
        {account && <span className="badge-tone ok">{account.username || name}</span>}
      </div>

      {!state.allowed ? (
        <div className="stack">
          <p className="muted">Публикувайте {what} направо във {name} и вижте харесванията и гледанията. Включено е в платените планове.</p>
          <button type="button" onClick={props.onPlan}>Виж плановете</button>
        </div>
      ) : !account ? (
        <div className="stack">
          <p className="muted">Свържете {name} на агенцията веднъж, в „Социални мрежи“. После публикувате всеки имот с един бутон.</p>
          <button type="button" onClick={props.onSocial} style={{ alignSelf: "start" }}>
            Към „Социални мрежи“
          </button>
          {state.error && <p className="err">{state.error}</p>}
        </div>
      ) : !props.media.ready ? (
        <p className="muted">{props.media.why || "Още няма какво да се публикува."}</p>
      ) : (
        <div className="stack">
          <p className="muted">
            {props.product === "video"
              ? platform === "instagram"
                ? "Видеото излиза като Reel и в профила."
                : platform === "tiktok"
                  ? "Видеото излиза публично."
                  : "Видеото излиза на страницата."
              : props.product === "carousel"
                ? platform === "instagram"
                  ? "Слайдовете излизат като карусел в профила."
                  : "Слайдовете излизат като публикация с няколко снимки."
                : "Банерът излиза като публикация."}{" "}
            С текста горе.
          </p>
          <div className="seg" role="group" aria-label="Кога">
            <button type="button" className={!later ? "on" : ""} aria-pressed={!later} onClick={() => setLater(false)}>Сега</button>
            <button type="button" className={later ? "on" : ""} aria-pressed={later} onClick={() => setLater(true)}>Насрочи</button>
          </div>
          {later && (
            <label>
              <span>Дата и час</span>
              <input type="datetime-local" value={when} min={localIn(10)} max={localIn(6 * 24 * 60)} onChange={(e) => setWhen(e.target.value)} />
              <span className="row">
                <button type="button" className="link-btn" onClick={freeDay} disabled={busy}>
                  Следващ свободен ден ({postTime()})
                </button>
                <span className="field-hint">Денят без друга публикация на агенцията. Часът се сменя в Календар.</span>
              </span>
            </label>
          )}
          <button type="button" className="cta" onClick={publish} disabled={busy || !text.trim()}>
            {busy ? "Публикуваме…" : later ? `Насрочи във ${name}` : `Публикувай във ${name}`}
          </button>
          {!text.trim() && <p className="field-hint">Първо напишете текста горе.</p>}
        </div>
      )}
      {error && <p className="err" style={{ marginTop: 8 }}>{error}</p>}
      {note && <p className="ok" style={{ marginTop: 8 }}>{note}</p>}

      {posts.length > 0 && (
        <ul className="post-list">
          {posts.map((p) => (
            <li key={p.id}>
              <div className="post-top">
                {p.removedAt && p.status !== "deleted" ? (
                  <span className="badge-tone">Изтрито във {name}</span>
                ) : (
                  <span className={`badge-tone ${p.status === "published" ? "ok" : p.status === "failed" ? "crit" : ""}`}>{STATUS[p.status] ?? p.status}</span>
                )}
                <span className="muted">{fmtWhen(p.scheduledFor && p.status === "scheduled" ? p.scheduledFor : p.at)}</span>
                <span className="post-actions">
                  {p.url && (
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="link-btn">Отвори ↗</a>
                  )}
                  {(p.canCancel || p.canDelete) && (
                    <button type="button" className="link-btn danger-link" onClick={() => remove(p)} disabled={busy}>
                      {p.canCancel ? "Отмени" : `Изтрий от ${name}`}
                    </button>
                  )}
                </span>
              </div>
              {p.status === "published" && !p.removedAt && !p.canDelete && p.url && (
                <p className="field-hint" style={{ margin: 0 }}>{name} не позволява изтриване от приложения: отворете публикацията и я изтрийте там.</p>
              )}
              {p.stats ? (
                <div className="post-stats">
                  <span><strong>{num(p.stats.views)}</strong> гледания</span>
                  <span><strong>{num(p.stats.likes)}</strong> харесвания</span>
                  <span><strong>{num(p.stats.comments)}</strong> коментара</span>
                  <span><strong>{num(p.stats.shares)}</strong> споделяния</span>
                </div>
              ) : p.status === "published" && !p.removedAt ? (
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
