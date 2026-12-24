"use client";

import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/AdminShell";
import { type Api } from "./shared";
import { dayOf, nextFreeSlot, postTime, setPostTime } from "./post-time";

export interface CalendarPost {
  id: string;
  propertyId: string;
  title: string;
  ref: string | null;
  kind: "video" | "banner" | "carousel";
  platform: "facebook" | "instagram" | "tiktok";
  account: string;
  when: string;
  status: string;
  url: string | null;
}

const NET: Record<CalendarPost["platform"], string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok" };
const NET_SHORT: Record<CalendarPost["platform"], string> = { facebook: "FB", instagram: "IG", tiktok: "TT" };
const KIND: Record<CalendarPost["kind"], string> = { video: "Видео", banner: "Банер", carousel: "Карусел" };
const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"];

/**
 * „Календар“: every post of the agency, published and scheduled, across all properties, by day. The rhythm „един
 * пост на ден“ is a time of day; „Следващ свободен ден“ in each property's Публикуване uses it.
 */
export function Calendar(props: { api: Api; canPublish: boolean; onOpen: (propertyId: string) => void; onPlan: () => void }) {
  const [posts, setPosts] = useState<CalendarPost[] | null>(null);
  const [error, setError] = useState("");
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [time, setTime] = useState(DEFAULT);

  useEffect(() => {
    setTime(postTime());
    props
      .api("/api/posts")
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Календарът не се зареди.");
        setPosts(j.posts ?? []);
      })
      .catch((e) => setError((e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const byDay = useMemo(() => {
    const m = new Map<string, CalendarPost[]>();
    for (const p of posts ?? []) {
      const k = dayOf(new Date(p.when));
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return m;
  }, [posts]);

  // The month's grid, Monday first, with the days of the next and previous month greyed out.
  const days = useMemo(() => {
    const first = new Date(month);
    const lead = (first.getDay() + 6) % 7;
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - lead);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const cells = Math.ceil((lead + last.getDate()) / 7) * 7;
    return Array.from({ length: cells }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [month]);

  const today = dayOf(new Date());
  const upcoming = (posts ?? []).filter((p) => new Date(p.when).getTime() > Date.now());
  const free = posts ? nextFreeSlot(posts.map((p) => p.when), time) : null;
  // Days in the next week with nothing going out: gaps in the rhythm.
  const gaps = useMemo(() => {
    const out: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      if (!byDay.has(dayOf(d))) out.push(d);
    }
    return out;
  }, [byDay]);

  const label = month.toLocaleDateString("bg-BG", { month: "long", year: "numeric" });
  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const fmtTime = (w: string) => new Date(w).toLocaleTimeString("bg-BG", { hour: "2-digit", minute: "2-digit" });

  return (
    <>
      <PageHeader title="Календар" sub="Всички публикации на агенцията: излезли и насрочени" />
      {error && <div className="banner crit">{error}</div>}
      {!props.canPublish && (
        <div className="banner warn">
          Публикуването направо във Facebook, Instagram и TikTok е в платените планове.{" "}
          <button type="button" className="link-btn" onClick={props.onPlan}>
            Вижте плановете
          </button>
        </div>
      )}
      <div className="cal-top">
        <section className="card cal-rhythm">
          <div className="card-head"><h2>Ритъм: един пост на ден</h2></div>
          <label className="cal-time">
            <span>Час за публикуване</span>
            <input
              type="time"
              value={time}
              onChange={(e) => {
                setTime(e.target.value);
                setPostTime(e.target.value);
              }}
            />
          </label>
          <p className="field-hint">
            В Публикуване на всеки имот „Следващ свободен ден“ насрочва за първия ден без публикация, в този час. Насрочва се до 6 дни напред.
          </p>
          {posts && (
            <p className="cal-next">
              {free
                ? `Следващ свободен ден: ${new Date(free).toLocaleDateString("bg-BG", { weekday: "long", day: "numeric", month: "long" })}, ${time}.`
                : "Следващите 6 дни са заети. Чудесно!"}
              {gaps.length > 0 && gaps.length < 7 && ` Без публикация тази седмица: ${gaps.map((d) => `${WEEKDAYS[(d.getDay() + 6) % 7].toLowerCase()} ${d.getDate()}`).join(", ")}.`}
            </p>
          )}
        </section>
        <section className="card cal-sum">
          <div className="card-head"><h2>Предстоящи</h2></div>
          {!posts ? (
            <p className="muted">Зареждаме…</p>
          ) : upcoming.length === 0 ? (
            <p className="muted">Нищо не е насрочено. Отворете имот → Публикуване → Насрочи.</p>
          ) : (
            <ul className="cal-list">
              {upcoming.slice(0, 6).map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => props.onOpen(p.propertyId)}>
                    <span className={`cal-net ${p.platform}`}>{NET_SHORT[p.platform]}</span>
                    <span className="cal-what">
                      {KIND[p.kind]} · {p.ref ? `№ ${p.ref} · ` : ""}
                      {p.title}
                    </span>
                    <span className="muted">
                      {new Date(p.when).toLocaleDateString("bg-BG", { weekday: "short", day: "numeric", month: "numeric" })}, {fmtTime(p.when)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card cal">
        <div className="cal-head">
          <button type="button" onClick={() => shift(-1)} aria-label="Предишен месец">←</button>
          <h2>{label}</h2>
          <button type="button" onClick={() => shift(1)} aria-label="Следващ месец">→</button>
        </div>
        <div className="cal-grid" role="grid" aria-label={label}>
          {WEEKDAYS.map((w) => (
            <div key={w} className="cal-wd">{w}</div>
          ))}
          {days.map((d) => {
            const k = dayOf(d);
            const list = byDay.get(k) ?? [];
            const out = d.getMonth() !== month.getMonth();
            return (
              <div key={k} className={`cal-day${out ? " out" : ""}${k === today ? " today" : ""}${list.length ? " has" : ""}`} role="gridcell">
                <span className="cal-n">
                  <span className="cal-wd-m">{WEEKDAYS[(d.getDay() + 6) % 7]} </span>
                  {d.getDate()}
                </span>
                {list.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`cal-post ${p.platform}${new Date(p.when).getTime() > Date.now() ? " soon" : ""}${p.status === "failed" || p.status === "error" ? " failed" : ""}`}
                    title={`${KIND[p.kind]} във ${NET[p.platform]} (${p.account}), ${fmtTime(p.when)}: ${p.title}`}
                    onClick={() => props.onOpen(p.propertyId)}
                  >
                    <span className="cal-net">{NET_SHORT[p.platform]}</span> {fmtTime(p.when)} {p.title}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
        <p className="field-hint cal-legend">
          <span className="cal-dot soon" /> насрочена <span className="cal-dot" /> излязла. Натиснете публикация, за да отворите имота.
        </p>
      </section>
    </>
  );
}

const DEFAULT = "18:00";
