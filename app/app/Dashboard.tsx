"use client";

import { useEffect, useState } from "react";
import { BANNER_KINDS } from "@/lib/banner";
import type { LeadView } from "./PageCard";
import { type Api, dayBg, type LogEntry, nameOf, type PlanUsage, type PropertyStatus, type PropertySummary, STATUS_LABEL } from "./shared";

/** What a click on Начало opens: a property (optionally on a tab) or another page. */
export type Open = { property: string; query?: string } | { view: "leads" | "new" | "properties" | "plan" | "brand" | "social" | "team" };

const STATUS_BANNER: Partial<Record<PropertyStatus, { kind: string; channel: string }>> = {
  reduced: { kind: "reduced", channel: "banner-reduced" },
  reserved: { kind: "reserved", channel: "banner-reserved" },
  sold: { kind: "sold", channel: "banner-sold" },
  rented: { kind: "rented", channel: "banner-rented" },
};
const ICON: Record<string, string> = { status: "●", banner: "▣", carousel: "▤", text: "¶", page: "↗", share: "⤴", publish: "➚", photos: "✦" };
const DAY = 864e5;
const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return m <= 1 ? "току-що" : `преди ${m} мин`;
  const h = Math.round(m / 60);
  if (h < 24) return `преди ${h} ч`;
  const d = Math.round(h / 24);
  return d === 1 ? "вчера" : `преди ${d} дни`;
};
const n = (v: number) => new Intl.NumberFormat("bg-BG").format(v);
const logOf = (p: PropertySummary) => (Array.isArray(p.data.log) ? (p.data.log as LogEntry[]) : []);

/** The title and number, never the address (Начало may be on a shared screen). */
const label = (p: PropertySummary) => {
  const d = p.data as Record<string, string>;
  return [p.ref ? `№ ${p.ref}` : "", d.title?.trim() || nameOf({ ...d, address: "" }) || "Имот"].filter(Boolean).join(" · ");
};

/** Counts per week for the last 6 weeks, oldest first. */
function weekly(dates: string[]): number[] {
  const now = Date.now();
  const out = [0, 0, 0, 0, 0, 0];
  for (const d of dates) {
    const w = Math.floor((now - Date.parse(d)) / (7 * DAY));
    if (w >= 0 && w < 6) out[5 - w]++;
  }
  return out;
}

function Bars({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <span className="m-bars" aria-hidden="true">
      {values.map((v, i) => (
        <span key={i} className={i === values.length - 1 ? "now" : ""} style={{ height: `${Math.max(6, (v / max) * 100)}%` }} />
      ))}
    </span>
  );
}

function Ring({ part }: { part: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg className="m-ring" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r={r} />
      <circle cx="32" cy="32" r={r} className="fill" strokeDasharray={`${Math.min(1, part) * c} ${c}`} transform="rotate(-90 32 32)" />
    </svg>
  );
}

function greeting(name: string) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Sofia" }).format(new Date()));
  const hi = h < 11 ? "Добро утро" : h < 18 ? "Добър ден" : "Добър вечер";
  return name ? `${hi}, ${name}` : hi;
}

/**
 * Начало: a greeting with the two main actions, „Първи стъпки“ for a new agency (each ticks itself off), the numbers
 * once there's something to count, what needs doing, the latest activity, and short guides.
 */
export function Dashboard(props: {
  api: Api;
  workspaceId: string;
  name: string;
  properties: PropertySummary[] | null;
  usage: PlanUsage | null;
  unseenLeads: number;
  /** The agency has its logo in Марка. */
  hasBrand: boolean;
  onAssistant: () => void;
  onOpen: (o: Open) => void;
}) {
  const { api, properties } = props;
  const [pub, setPub] = useState<{ on: boolean; allowed: boolean; accounts: unknown[] } | null>(null);
  const [stats, setStats] = useState<{ on: boolean; posts?: number; views?: number; likes?: number } | null>(null);
  const [leads, setLeads] = useState<LeadView[] | null>(null);
  const [team, setTeam] = useState<number | null>(null);
  const hideKey = `ogledom.steps.hidden.${props.workspaceId}`;
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    setHidden(localStorage.getItem(hideKey) === "1");
  }, [hideKey]);

  useEffect(() => {
    api("/api/publish")
      .then((r) => r.json())
      .then(setPub)
      .catch(() => setPub({ on: false, allowed: false, accounts: [] }));
    api("/api/publish/stats")
      .then((r) => r.json())
      .then(setStats)
      .catch(() => setStats({ on: false }));
    api("/api/leads")
      .then((r) => r.json())
      .then((j) => setLeads(j.leads ?? []))
      .catch(() => setLeads([]));
    api("/api/workspace/members")
      .then((r) => r.json())
      .then((j) => setTeam((j.members?.length ?? 0) + (j.invites?.length ?? 0)))
      .catch(() => setTeam(null));
  }, [api]);

  const list = properties ?? [];
  const logs = list.flatMap((p) => logOf(p).map((l) => ({ ...l, p })));
  const made = list.some((p) => p.videos > 0 || (Array.isArray(p.data.counted) && p.data.counted.length > 0)) || logs.some((l) => l.kind === "banner" || l.kind === "publish");
  const improved = logs.some((l) => l.kind === "photos");

  // „Първи стъпки“: each one ticks itself off.
  const steps: { key: string; title: string; text: string; done: boolean; action: string; open: () => void; tone: string; icon: string }[] = [
    { key: "brand", title: "Марка", text: "Логото, цветовете и телефонът влизат във всяко видео и банер.", done: props.hasBrand, action: "Добави логото", open: () => props.onOpen({ view: "brand" }), tone: "t1", icon: "◐" },
    { key: "property", title: "Първият имот", text: "Поставете линк към обява от alo.bg, или качете снимките и въведете данните.", done: list.length > 0, action: "Добави имот", open: () => props.onOpen({ view: "new" }), tone: "t2", icon: "⌂" },
    {
      key: "ad",
      title: "Снимки, видео, банер",
      text: "„Подобри снимките“ оправя светлината. После видео с глас и банер „Нова оферта“.",
      done: made,
      action: list.length ? "Към имота" : "Първо имот",
      open: () => (list[0] ? props.onOpen({ property: list[0].id, query: improved ? "t=promo&c=video" : "" }) : props.onOpen({ view: "new" })),
      tone: "t3",
      icon: "▶",
    },
    ...(pub?.on
      ? [
          {
            key: "social",
            title: "Facebook и Instagram",
            text: pub.allowed ? "Свържете страниците на агенцията веднъж, после публикувате с един бутон." : "Публикуване направо от Огледом и харесванията на всеки пост: в платените планове.",
            done: pub.accounts.length > 0,
            action: pub.allowed ? "Свържи" : "Виж плановете",
            open: () => props.onOpen({ view: pub.allowed ? "social" : "plan" }),
            tone: "t4",
            icon: "⤴",
          },
        ]
      : []),
    {
      key: "page",
      title: "Страница на имота",
      text: "Снимки, видео и форма за оглед на един линк. Пратете го или сложете QR кода на табелата.",
      done: logs.some((l) => l.kind === "page"),
      action: list.length ? "Публикувай" : "Първо имот",
      open: () => (list[0] ? props.onOpen({ property: list[0].id, query: "t=page" }) : props.onOpen({ view: "new" })),
      tone: "t5",
      icon: "↗",
    },
    ...(team !== null
      ? [{ key: "team", title: "Колегите", text: "Поканете брокерите от агенцията: всеки работи със същата марка и имоти.", done: team > 1, action: "Покани", open: () => props.onOpen({ view: "team" }), tone: "t6", icon: "☺" }]
      : []),
  ];
  const left = steps.filter((s) => !s.done).length;
  const showSteps = properties !== null && !hidden && left > 0;
  const fresh = list.length === 0 || steps.filter((s) => s.done).length < 3;

  // Numbers.
  const now = Date.now();
  const live = list.filter((p) => !["sold", "rented"].includes(String(p.data.status ?? "active")));
  const leadDates = (leads ?? []).map((l) => l.createdAt);
  const leads30 = leadDates.filter((d) => now - Date.parse(d) < 30 * DAY).length;
  const adDates = logs.filter((l) => ["banner", "carousel", "publish", "share"].includes(l.kind)).map((l) => l.at);
  const ads30 = adDates.filter((d) => now - Date.parse(d) < 30 * DAY).length;
  const posts = list.flatMap((p) => (Array.isArray(p.data.posts) ? (p.data.posts as { at: string; status: string }[]) : []));
  const postDates = posts.map((x) => x.at);

  // What needs doing.
  const todo: { text: string; open: Open }[] = [];
  if (props.unseenLeads) todo.push({ text: props.unseenLeads === 1 ? "1 нова заявка от купувач: обадете се" : `${props.unseenLeads} нови заявки от купувачи: обадете се`, open: { view: "leads" } });
  for (const p of list) {
    const st = String(p.data.status ?? "active") as PropertyStatus;
    const want = STATUS_BANNER[st];
    if (!want) continue;
    const log = logOf(p);
    const changed = [...log].reverse().find((l) => l.kind === "status")?.at ?? "";
    if (!log.some((l) => (l.kind === "banner" || l.kind === "publish") && l.at >= changed))
      todo.push({ text: `${STATUS_LABEL[st]}: банер „${BANNER_KINDS.find((k) => k.key === want.kind)?.label}“ за ${label(p)}`, open: { property: p.id, query: `t=promo&c=${want.channel}` } });
  }
  for (const p of list) {
    if (todo.length >= 6) break;
    const log = logOf(p);
    const any = p.videos > 0 || (Array.isArray(p.data.counted) && p.data.counted.length > 0) || log.some((l) => l.kind === "banner" || l.kind === "publish");
    if (!p.photoCount && !p.photosRemovedAt) todo.push({ text: `Добавете снимки на ${label(p)}`, open: { property: p.id } });
    else if (p.photoCount && !any && !["sold", "rented"].includes(String(p.data.status))) todo.push({ text: `Видео или банер за ${label(p)}`, open: { property: p.id, query: "t=promo&c=video" } });
  }
  const recent = [...logs].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);

  const u = props.usage;
  const metrics = (
    <div className="m-grid">
      <button type="button" className="m-card" onClick={() => props.onOpen({ view: "plan" })}>
        <span className="m-label">{u?.kind === "trial" ? "Пробен период" : u?.kind === "none" ? "Купени имоти" : "Имоти този месец"}</span>
        <span className="m-main">
          <span>
            <span className="m-num">{u ? (u.kind === "none" ? String(u.credits) : `${Math.min(u.used, u.limit)} от ${u.limit}`) : "—"}</span>
            <span className="m-sub">
              {u?.kind === "none" ? "изберете план" : u?.resetsAt ? `${u.kind === "trial" ? "до" : "нови от"} ${dayBg(u.resetsAt)}` : "по плана"}
              {u && u.kind !== "none" && u.credits > 0 ? `, + ${u.credits} купени` : ""}
            </span>
          </span>
          {u && <Ring part={u.used / Math.max(1, u.limit)} />}
        </span>
      </button>
      <button type="button" className="m-card" onClick={() => props.onOpen({ view: "leads" })}>
        <span className="m-label">
          Заявки за оглед
          {props.unseenLeads > 0 && <span className="m-badge">{props.unseenLeads} нови</span>}
        </span>
        <span className="m-main">
          <span>
            <span className="m-num">{leads ? n(leads30) : "—"}</span>
            <span className="m-sub">последните 30 дни</span>
          </span>
          <Bars values={weekly(leadDates)} />
        </span>
      </button>
      <button type="button" className="m-card" onClick={() => props.onOpen({ view: "properties" })}>
        <span className="m-label">Реклами</span>
        <span className="m-main">
          <span>
            <span className="m-num">{n(ads30)}</span>
            <span className="m-sub">
              банери и споделяния за 30 дни · {n(live.length)} {live.length === 1 ? "активен имот" : "активни имота"}
            </span>
          </span>
          <Bars values={weekly(adDates)} />
        </span>
      </button>
      <div className="m-card">
        <span className="m-label">{stats?.on ? "Гледания в социалните мрежи" : "Публикации"}</span>
        <span className="m-main">
          <span>
            <span className="m-num">{stats?.on ? n(stats.views ?? 0) : n(postDates.filter((d) => now - Date.parse(d) < 30 * DAY).length)}</span>
            <span className="m-sub">{stats?.on ? `${n(stats.likes ?? 0)} харесвания · ${n(stats.posts ?? 0)} публикации за 30 дни` : "за 30 дни, направо от Огледом"}</span>
          </span>
          <Bars values={weekly(postDates)} />
        </span>
      </div>
    </div>
  );

  const stepsBlock = showSteps && (
    <section className="d-section">
      <div className="d-head">
        <h2>Първи стъпки</h2>
        <span className="muted">
          {steps.length - left} от {steps.length} готови
        </span>
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            localStorage.setItem(hideKey, "1");
            setHidden(true);
          }}
        >
          Скрий
        </button>
      </div>
      {steps.some((s) => s.done) && (
        <div className="s-done-row">
          {steps
            .filter((s) => s.done)
            .map((s) => (
              <span key={s.key} className="s-chip">
                ✓ {s.title}
              </span>
            ))}
        </div>
      )}
      <div className={`s-grid n${left}`}>
        {steps
          .filter((s) => !s.done)
          .map((s, i) => (
            <div key={s.key} className="s-card">
              <div className={`s-top ${s.tone}`}>
                <span className="s-icon" aria-hidden="true">
                  {s.icon}
                </span>
                <span className="s-num">{steps.indexOf(s) + 1}</span>
              </div>
              <div className="s-body">
                <h3>{s.title}</h3>
                <p>{s.text}</p>
                <button type="button" className={i === 0 ? "primary" : ""} onClick={s.open}>
                  {s.action}
                </button>
              </div>
            </div>
          ))}
      </div>
    </section>
  );

  return (
    <div className="d-wrap">
      <div className="d-hello">
        <h1>{greeting(props.name)}</h1>
        <div className="page-actions">
          <button type="button" onClick={props.onAssistant}>
            <span className="assist-spark" aria-hidden="true">
              ✦
            </span>{" "}
            Помощник
          </button>
          <button type="button" className="primary" onClick={() => props.onOpen({ view: "new" })}>
            + Нов имот
          </button>
        </div>
      </div>

      {fresh ? (
        <>
          {stepsBlock}
          {list.length > 0 && metrics}
        </>
      ) : (
        <>
          {metrics}
          {stepsBlock}
        </>
      )}

      {list.length > 0 && (
        <div className="d-cols">
          <section className="card">
            <div className="card-head">
              <h2>Какво чака</h2>
            </div>
            {todo.length ? (
              <ul className="dash-list">
                {todo.slice(0, 6).map((t, i) => (
                  <li key={i}>
                    <button type="button" className="dash-row" onClick={() => props.onOpen(t.open)}>
                      <span>{t.text}</span>
                      <span aria-hidden="true">→</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Всичко е наред. Кажете на Помощника какво да направим, или добавете нов имот.</p>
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
      )}

      <section className="d-section">
        <div className="d-head">
          <h2>Как да…</h2>
          <a className="link-btn" href="/blog" target="_blank" rel="noopener noreferrer">
            Всички статии ↗
          </a>
        </div>
        <div className="r-grid">
          {[
            { title: "Как работи Огледом", text: "От линка към обявата до готовата реклама, стъпка по стъпка.", href: "/blog/kak-raboti-ogledom" },
            { title: "Снимки с телефон", text: "15 съвета за светли, прави и подредени снимки.", href: "/blog/snimki-na-imot-s-telefon" },
            { title: "Какво да публикувате", text: "Седмичен план за социалните мрежи на брокера.", href: "/blog/socialni-mrezhi-za-brokeri" },
            { title: "Текст за обявата", text: "Заглавие и описание, които се четат докрай.", href: "/blog/tekst-za-obyava-za-imot" },
          ].map((r) => (
            <a key={r.href} className="r-card" href={r.href} target="_blank" rel="noopener noreferrer">
              <strong>{r.title}</strong>
              <span>{r.text}</span>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
