"use client";

import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/AdminShell";
import plan from "@/content/marketing.json";

/**
 * „Маркетинг“: Огледом's own posting plan, for the owner's workspace only. One post a day with its
 * ready image (4:5) or video (9:16), the text and hashtags, copy and download buttons, and a tick
 * for „Публикувано“ kept in this browser. The plan is content/marketing.json; files are in public/marketing.
 */

type Platform = "facebook" | "instagram" | "tiktok";
interface Post {
  date: string;
  kind: "image" | "video";
  media: string;
  text: string;
  tags: string[];
  link: string | null;
  platforms: Platform[];
}

const POSTS = plan.posts as Post[];
const IG_TAGS = plan.igTags as string[];
const NAMES: Record<Platform, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok" };
const KEY = "ogledom.marketing.done";
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Sofia" });
const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("bg-BG", { weekday: "long", day: "numeric", month: "long" });
const hash = (t: string[]) => t.map((x) => `#${x}`).join(" ");

/** The text for a network: Facebook gets a few hashtags, Instagram and TikTok more. Links don't work in Instagram and TikTok captions. */
function textFor(p: Post, n: Platform): string {
  let body = p.text;
  if (n !== "facebook" && p.link) body = body.replace(p.link, "линкът е в профила");
  const tags = n === "facebook" ? p.tags : n === "instagram" ? [...p.tags, ...IG_TAGS.filter((t) => !p.tags.includes(t))] : [...p.tags, "имоти", "fyp"].filter((t, i, a) => a.indexOf(t) === i);
  return `${body}\n\n${hash(tags)}`;
}

function PostCard({ p, done, onDone, big }: { p: Post; done: string[]; onDone: (id: string) => void; big?: boolean }) {
  const [copied, setCopied] = useState<string>("");
  const src = `/marketing/${p.media}`;
  const copy = async (n: Platform) => {
    await navigator.clipboard.writeText(textFor(p, n)).catch(() => {});
    setCopied(n);
    setTimeout(() => setCopied(""), 1800);
  };
  const share = async () => {
    try {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], p.media, { type: blob.type });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: textFor(p, "facebook") });
      else location.href = src;
    } catch {}
  };
  return (
    <section className={`card mk-post${big ? " big" : ""}`}>
      <div className="mk-media">
        {p.kind === "video" ? <video src={src} controls playsInline preload="metadata" /> : <img src={src} alt="" loading="lazy" />}
      </div>
      <div className="stack mk-body">
        <div className="mk-head">
          <strong>{dayName(p.date)}</strong>
          <span className="muted">{p.kind === "video" ? "Reel 9:16" : "Публикация 4:5"} · {p.platforms.map((n) => NAMES[n]).join(", ")}</span>
        </div>
        <textarea readOnly value={textFor(p, "facebook")} rows={big ? 10 : 6} aria-label="Текст" />
        <div className="row">
          {p.platforms.map((n) => (
            <button key={n} type="button" onClick={() => copy(n)}>
              {copied === n ? "Копирано ✓" : `Текст за ${NAMES[n]}`}
            </button>
          ))}
        </div>
        <div className="row">
          <a className="btn primary" href={src} download={p.media}>Изтегли {p.kind === "video" ? "видеото" : "картинката"}</a>
          <button type="button" onClick={share}>Сподели от телефона</button>
          <label className="mk-done">
            <input type="checkbox" checked={done.includes(p.date)} onChange={() => onDone(p.date)} /> Публикувано
          </label>
        </div>
      </div>
    </section>
  );
}

export default function Marketing() {
  const [done, setDone] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  useEffect(() => {
    try {
      setDone(JSON.parse(localStorage.getItem(KEY) ?? "[]"));
    } catch {}
  }, []);
  const toggle = (id: string) => {
    const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id];
    setDone(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  };
  const t = today();
  const todays = POSTS.find((p) => p.date === t) ?? null;
  const missed = POSTS.filter((p) => p.date < t && !done.includes(p.date));
  const coming = useMemo(() => POSTS.filter((p) => p.date > t), [t]);
  const last = POSTS[POSTS.length - 1]?.date ?? "";

  return (
    <>
      <PageHeader title="Маркетинг" sub={`План за страниците на Огледом: по една публикация на ден до ${last ? dayName(last) : "края на плана"}. Изтеглете картинката или видеото, копирайте текста и публикувайте.`} />
      <div className="layout single wide">
        <div className="stack-l">
          {todays ? (
            <>
              <h2 className="mk-h">Днес</h2>
              <PostCard p={todays} done={done} onDone={toggle} big />
            </>
          ) : (
            <p className="muted">{t > last ? "Планът свърши: кажете на Claude да направи следващия." : "Днес няма публикация в плана."}</p>
          )}
          {missed.length > 0 && (
            <>
              <h2 className="mk-h">Пропуснати ({missed.length})</h2>
              <p className="muted">Не са отбелязани като публикувани. Пуснете ги в следващите дни или ги отметнете.</p>
              {missed.map((p) => <PostCard key={p.date} p={p} done={done} onDone={toggle} />)}
            </>
          )}
          <h2 className="mk-h">Следващи</h2>
          {(all ? coming : coming.slice(0, 7)).map((p) => <PostCard key={p.date} p={p} done={done} onDone={toggle} />)}
          {coming.length > 7 && (
            <button type="button" className="link-btn" onClick={() => setAll(!all)}>{all ? "Покажи по-малко" : `Покажи всички (${coming.length})`}</button>
          )}
          <details className="card howto">
            <summary>Как да публикувате</summary>
            <ul>
              <li>По една публикация на ден, по едно и също време. Отговаряйте на коментарите същия ден.</li>
              <li>Facebook: текстът с линка. Instagram и TikTok не показват линкове в текста, затова там пише „линкът е в профила“: сложете ogledom.bg в профила.</li>
              <li>Видеата: в Facebook и Instagram като Reel, в TikTok като видео.</li>
              <li>„Публикувано“ се пази в този браузър.</li>
            </ul>
          </details>
        </div>
      </div>
    </>
  );
}
