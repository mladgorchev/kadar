"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/AdminShell";
import { BANNER_KINDS } from "@/lib/banner";
import type { LeadView } from "./PageCard";
import { type Api, json, nameOf, type PlanUsage, type PropertySummary, STATUS_LABEL, type LogEntry, type PropertyStatus } from "./shared";

/** What a click on Начало opens: a property (optionally on a tab), another page, or a property with a request. */
export type Open = { property: string; query?: string; ask?: string } | { view: "leads" | "new" | "properties" | "plan" };

const STATUS_BANNER: Partial<Record<PropertyStatus, { kind: string; channel: string }>> = {
  reduced: { kind: "reduced", channel: "banner-reduced" },
  reserved: { kind: "reserved", channel: "banner-reserved" },
  sold: { kind: "sold", channel: "banner-sold" },
  rented: { kind: "rented", channel: "banner-rented" },
};
const ICON: Record<string, string> = { status: "●", banner: "▣", carousel: "▤", text: "¶", page: "↗", share: "⤴", publish: "➚", photos: "✦" };
const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return m <= 1 ? "току-що" : `преди ${m} мин`;
  const h = Math.round(m / 60);
  if (h < 24) return `преди ${h} ч`;
  const d = Math.round(h / 24);
  return d === 1 ? "вчера" : `преди ${d} дни`;
};
const n = (v: number) => new Intl.NumberFormat("bg-BG").format(v);

const label = (p: PropertySummary) => {
  const d = p.data as Record<string, string>;
  // Начало may be on a shared screen: the title, not the address.
  return [p.ref ? `№ ${p.ref}` : "", d.title?.trim() || nameOf({ ...d, address: "" }) || "Имот"].filter(Boolean).join(" · ");
};

/**
 * Начало: the AI box for any property (or a new one from a link), this month's numbers, what needs doing, and the
 * latest activity.
 */
export function Dashboard(props: {
  api: Api;
  name: string;
  properties: PropertySummary[] | null;
  usage: PlanUsage | null;
  unseenLeads: number;
  onOpen: (o: Open) => void;
}) {
  const { api, properties } = props;
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [stats, setStats] = useState<{ on: boolean; posts?: number; views?: number; likes?: number; comments?: number } | null>(null);
  const [leads, setLeads] = useState<LeadView[] | null>(null);

  useEffect(() => {
    api("/api/publish/stats")
      .then((r) => r.json())
      .then(setStats)
      .catch(() => setStats({ on: false }));
    api("/api/leads")
      .then((r) => r.json())
      .then((j) => setLeads(j.leads ?? []))
      .catch(() => setLeads([]));
  }, [api]);

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || busy) return;
    setBusy(true);
    setError("");
    setReply("");
    try {
      const res = await api("/api/assistant", json({ message }));
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Грешка");
      if (j.action === "new") props.onOpen({ property: "", query: j.url, ask: j.rest });
      else if (j.action === "open") props.onOpen({ property: j.propertyId, ask: j.rest || undefined });
      else setReply(j.reply);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const list = properties ?? [];
  const live = list.filter((p) => !["sold", "rented"].includes(String(p.data.status ?? "active")));
  const monthAgo = Date.now() - 30 * 864e5;
  const posts = list.flatMap((p) => (Array.isArray(p.data.posts) ? (p.data.posts as { at: string; status: string }[]) : [])).filter((x) => Date.parse(x.at) >= monthAgo);

  // What needs doing, most useful first.
  const todo: { text: string; open: Open }[] = [];
  if (props.unseenLeads) todo.push({ text: props.unseenLeads === 1 ? "1 нова заявка от купувач: обадете се" : `${props.unseenLeads} нови заявки от купувачи: обадете се`, open: { view: "leads" } });
  for (const p of list) {
    const st = String(p.data.status ?? "active") as PropertyStatus;
    const want = STATUS_BANNER[st];
    if (!want) continue;
    const log = (Array.isArray(p.data.log) ? p.data.log : []) as LogEntry[];
    const changed = [...log].reverse().find((l) => l.kind === "status")?.at ?? "";
    const done = log.some((l) => (l.kind === "banner" || l.kind === "publish") && l.at >= changed);
    if (!done) todo.push({ text: `${STATUS_LABEL[st]}: банер „${BANNER_KINDS.find((k) => k.key === want.kind)?.label}“ за ${label(p)}`, open: { property: p.id, query: `t=promo&c=${want.channel}` } });
  }
  for (const p of list) {
    if (todo.length >= 7) break;
    const log = (Array.isArray(p.data.log) ? p.data.log : []) as LogEntry[];
    const made = p.videos > 0 || (Array.isArray(p.data.counted) && p.data.counted.length > 0) || log.some((l) => l.kind === "banner" || l.kind === "publish");
    if (!p.photoCount && !p.photosRemovedAt) todo.push({ text: `Добавете снимки на ${label(p)}`, open: { property: p.id } });
    else if (p.photoCount && !made && !["sold", "rented"].includes(String(p.data.status))) todo.push({ text: `Подгответе видео или банер за ${label(p)}`, open: { property: p.id, query: "t=promo&c=video" } });
  }

  // The latest activity across all properties.
  const recent = list
    .flatMap((p) => ((Array.isArray(p.data.log) ? p.data.log : []) as LogEntry[]).map((l) => ({ ...l, p })))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8);
  const newLeads = (leads ?? []).filter((l) => Date.parse(l.createdAt) >= monthAgo).length;

  return (
    <>
      <PageHeader title={props.name ? `Здравейте, ${props.name}` : "Начало"} sub="Кажете какво да направим, или вижте какво чака." />
      <div className="layout single dash">
        <section className="card assist dash-ask">
          <form className="assist-ask" onSubmit={ask}>
            <span className="assist-spark" aria-hidden="true">
              ✦
            </span>
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Напр. „https://www.alo.bg/… направи видео и банер нова оферта“ или „Банер продаден за № МИ-1003“"
              aria-label="Кажете какво да направя"
              maxLength={600}
              disabled={busy}
              autoFocus
            />
            <button type="submit" className="primary" disabled={!message.trim() || busy}>
              {busy ? "Мисля…" : "Напред"}
            </button>
          </form>
          {reply && <p className="assist-reply">{reply}</p>}
          {error && <p className="err">{error}</p>}
          <p className="field-hint">С линк към обява създаваме нов имот. За имот, който вече е тук, напишете номера, квартала или вида му. Преди да направим каквото и да е, показваме стъпките.</p>
        </section>

        <div className="dash-tiles">
          <button type="button" className="tile" onClick={() => props.onOpen({ view: "plan" })}>
            <span className="tile-num">{props.usage ? `${props.usage.used} от ${props.usage.limit}` : "—"}</span>
            <span className="tile-label">{props.usage?.kind === "start" ? "безплатни имота" : "имота този месец"}</span>
          </button>
          <button type="button" className="tile" onClick={() => props.onOpen({ view: "properties" })}>
            <span className="tile-num">{properties ? n(live.length) : "—"}</span>
            <span className="tile-label">активни имота</span>
          </button>
          <button type="button" className="tile" onClick={() => props.onOpen({ view: "leads" })}>
            <span className="tile-num">{leads ? n(newLeads) : "—"}</span>
            <span className="tile-label">заявки за 30 дни{props.unseenLeads ? ` · ${props.unseenLeads} нови` : ""}</span>
          </button>
          <div className="tile">
            <span className="tile-num">{stats?.on ? n(stats.views ?? 0) : n(posts.length)}</span>
            <span className="tile-label">
              {stats?.on ? `гледания · ${n(stats.likes ?? 0)} харесвания · ${n(stats.posts ?? 0)} публикации за 30 дни` : "публикации за 30 дни"}
            </span>
          </div>
        </div>

        <div className="dash-cols">
          <section className="card">
            <div className="card-head">
              <h2>Какво чака</h2>
            </div>
            {properties === null ? (
              <p className="muted">Зареждаме…</p>
            ) : todo.length ? (
              <ul className="dash-list">
                {todo.slice(0, 7).map((t, i) => (
                  <li key={i}>
                    <button type="button" className="dash-row" onClick={() => props.onOpen(t.open)}>
                      <span>{t.text}</span>
                      <span aria-hidden="true">→</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : list.length ? (
              <p className="muted">Всичко е наред. Нов имот се добавя с линк в полето горе.</p>
            ) : (
              <div className="stack">
                <p className="muted">Още нямате имоти.</p>
                <button type="button" className="primary" style={{ alignSelf: "start" }} onClick={() => props.onOpen({ view: "new" })}>
                  Добави първия имот
                </button>
              </div>
            )}
          </section>
          <section className="card">
            <div className="card-head">
              <h2>Последно</h2>
            </div>
            {recent.length ? (
              <ul className="dash-list">
                {recent.map((r, i) => (
                  <li key={i}>
                    <button type="button" className="dash-row" onClick={() => props.onOpen({ property: r.p.id, query: "t=history" })}>
                      <span className="dash-icon" aria-hidden="true">
                        {ICON[r.kind] ?? "•"}
                      </span>
                      <span className="dash-text">
                        {r.text}
                        <small className="muted">
                          {label(r.p)} · {ago(r.at)}
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Тук ще виждате видеата, банерите и публикациите.</p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
