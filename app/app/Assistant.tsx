"use client";

import { useEffect, useRef, useState } from "react";
import type { PlannedStep, Route } from "@/lib/assistant";
import { BANNER_KINDS } from "@/lib/banner";
import { formatPrice } from "@/lib/format";
import type { PropertyStatus } from "@/lib/properties";
import { type Api, json, STATUS_LABEL } from "./shared";

const NET: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok" };
const TEXT_FOR: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", portal: "сайтовете за обяви" };
const bannerName = (k?: string | null) => `банер „${BANNER_KINDS.find((x) => x.key === k)?.label ?? "Нова оферта"}“`;
const eur = (n: number) => formatPrice(n);
const when = (iso: string) =>
  new Intl.DateTimeFormat("bg-BG", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Sofia" }).format(new Date(iso));

/** How a step reads in the list: from its fields, never from the AI's words. */
export function stepLabel(s: PlannedStep): string {
  switch (s.do) {
    case "status":
      return `Статус: ${STATUS_LABEL[s.status]}${s.price ? `, ${eur(s.price)}` : ""}`;
    case "photos":
      return "Подобряване на снимките: всяка поотделно, преди и след";
    case "video":
      return "Ново видео с вашата марка";
    case "banner":
      return `${bannerName(s.kind).replace(/^б/, "Б")}${s.kind === "reduced" && s.newPrice ? `, ${eur(s.newPrice)}` : ""} (изтегля се)`;
    case "text":
      return `Текст за ${TEXT_FOR[s.channel]}`;
    case "publish":
      return `Публикуване на ${s.what === "video" ? "видеото" : bannerName(s.bannerKind)} във ${NET[s.platform]}${s.at ? `, ${when(s.at)}` : ", веднага"}`;
    case "cannot":
      return s.what;
  }
}

/** Runs one step of a plan on the property's page; returns a short note. */
export type Runner = (s: PlannedStep, all: PlannedStep[]) => Promise<string>;
/** The property open in the app, whose page can run steps. */
export interface Target {
  id: string;
  label: string;
  /** What the property has so far, for the suggestions. */
  state?: TargetState;
}
export interface TargetState {
  status: PropertyStatus;
  price: number | null;
  oldPrice: number | null;
  photos: number;
  videos: number;
  /** A video is published or scheduled on a network. */
  videoPosted: boolean;
}
/** The latest property, suggested on other pages. */
export interface RecentProperty {
  label: string;
  videos: number;
}
type Run = "wait" | "busy" | "done" | "error" | "skip";
interface Turn {
  id: number;
  ask: string;
  target: Target | null;
  status: "thinking" | "plan" | "running" | "ran" | "error" | "note";
  reply: string;
  steps: PlannedStep[];
  on: boolean[];
  state: { run: Run; note: string }[];
  error: string;
}

const RECENTS = "ogledom.assist.recents";
const recentsGet = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENTS) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 8) : [];
  } catch {
    return [];
  }
};

/**
 * Ideas to start from, picked from where the property is: sent as they are, or (ending in "…") put in the field to
 * finish. At most four, the likeliest next step first.
 */
const SHARE = "във Facebook и Instagram";
const DONE_BANNER: Partial<Record<PropertyStatus, string>> = { sold: "Продаден", rented: "Отдаден", reserved: "Резервиран" };
export function ideasFor(target: Target | null, recent: RecentProperty | null): string[] {
  if (!target) {
    const out: string[] = [];
    if (recent) out.push(recent.videos ? `Пусни видеото за ${recent.label} ${SHARE}` : `Видео и банер „Нова оферта“ за ${recent.label}`);
    out.push("https://www.alo.bg/… направи видео", "Банер „Продаден“ за № …");
    if (!recent) out.push("Видео и банер „Нова оферта“ за № …");
    return out;
  }
  const s = target.state;
  if (!s) return ["Направи видео и банер „Нова оферта“", "Напиши текстове за Facebook и Instagram", "Банер „Намалена цена“ с цена …"];
  const out: string[] = [];
  const done = DONE_BANNER[s.status];
  if (done) {
    out.push(`Банер „${done}“ и пост ${SHARE}`);
    if (s.videos && !s.videoPosted && s.status === "reserved") out.push(`Пусни видеото ${SHARE}`);
    return out;
  }
  if (s.status === "reduced" && s.price) {
    out.push(`Банер „Намалена цена“${s.oldPrice ? ` от ${eur(s.oldPrice)}` : ""} на ${eur(s.price)} и пост ${SHARE}`);
  }
  if (!s.videos) {
    if (s.photos) out.push("Подобри снимките и направи видео с банер „Нова оферта“", "Направи видео и банер „Нова оферта“");
  } else if (!s.videoPosted) out.push(`Пусни видеото ${SHARE}`);
  else out.push("Банер „Ексклузивно“ и пост във Facebook");
  if (s.videos) out.push("Напиши текстове за Facebook, Instagram и сайтовете за обяви");
  out.push("Продаден е: статус, банер „Продаден“ и пост");
  if (s.status === "active") out.push("Намали цената на … €");
  return out.slice(0, 4);
}

/** After a plan has run: the next step, if the plan left one out (e.g. a video made but not posted). */
export function nextFor(steps: PlannedStep[], ran: boolean[]): string[] {
  const did = (d: PlannedStep["do"]) => steps.some((s, i) => ran[i] && s.do === d);
  const has = (f: (s: PlannedStep) => boolean) => steps.some((s, i) => ran[i] && f(s));
  const out: string[] = [];
  const sold = steps.find((s, i) => ran[i] && s.do === "status" && DONE_BANNER[s.status]);
  if (sold && sold.do === "status" && !did("banner")) out.push(`Банер „${DONE_BANNER[sold.status]}“ и пост ${SHARE}`);
  if (did("photos") && !did("video")) out.push("Направи видео с подобрените снимки");
  if (did("video") && !has((s) => s.do === "publish" && s.what === "video")) out.push(`Пусни видеото ${SHARE}`);
  const banner = steps.find((s, i) => ran[i] && s.do === "banner");
  if (banner && banner.do === "banner" && !has((s) => s.do === "publish" && s.what === "banner")) out.push(`Публикувай ${bannerName(banner.kind)} ${SHARE}`);
  if (did("video") && !did("text")) out.push("Напиши текст за сайтовете за обяви");
  return out.slice(0, 2);
}

/**
 * „Помощник“: the side panel. On a property, a request becomes steps for that property (lib/assistant.ts); elsewhere
 * it creates a property from a listing link, or opens the one it names and hands it the rest of the request.
 * Nothing runs until „Направи“; each step runs on the property's page with the page's own calls.
 */
export function AssistantPanel(props: {
  api: Api;
  onClose: () => void;
  /** The open property, or null on other pages. */
  target: Target | null;
  runnerFor: (propertyId: string) => Runner | null;
  /** Go where a request on another page points: a new property from a link, or an existing one. */
  onRoute: (r: Exclude<Route, { action: "reply" }>) => void;
  /** A request waiting for its property to open (after onRoute). */
  pending: { propertyId: string; ask: string } | null;
  onPendingTaken: () => void;
  onOpenProperty: (id: string) => void;
  /** The latest property, for a suggestion on other pages. */
  recent?: RecentProperty | null;
}) {
  const { api, target } = props;
  const [message, setMessage] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [recents, setRecents] = useState<string[]>([]);
  const seq = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    setRecents(recentsGet());
  }, []);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [turns]);
  useEffect(() => {
    input.current?.focus();
  }, []);

  const patch = (id: number, f: (t: Turn) => Partial<Turn>) => setTurns((ts) => ts.map((t) => (t.id === id ? { ...t, ...f(t) } : t)));
  const remember = (text: string) => {
    const next = [text, ...recentsGet().filter((x) => x !== text)].slice(0, 8);
    localStorage.setItem(RECENTS, JSON.stringify(next));
    setRecents(next);
  };
  const start = (ask: string, t: Target | null) => {
    const id = ++seq.current;
    setTurns((ts) => [...ts.slice(-9), { id, ask, target: t, status: "thinking", reply: "", steps: [], on: [], state: [], error: "" }]);
    return id;
  };

  const planFor = async (t: Target, ask: string) => {
    const id = start(ask, t);
    try {
      const res = await api(`/api/properties/${t.id}/assistant`, json({ message: ask }));
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Грешка");
      const steps: PlannedStep[] = j.steps ?? [];
      patch(id, () => ({
        status: "plan",
        reply: j.reply || "",
        steps,
        on: steps.map((s) => s.do !== "cannot" && !s.blocked),
        state: steps.map(() => ({ run: "wait" as Run, note: "" })),
      }));
    } catch (e) {
      patch(id, () => ({ status: "error", error: (e as Error).message }));
    }
  };

  const send = async (text: string) => {
    const ask = text.trim();
    if (!ask) return;
    setMessage("");
    remember(ask);
    // On a property page a request is for that property, unless it brings a listing link or names another property's number.
    const other = (ask.match(/[\p{L}]{1,5}-\d{1,6}/gu) ?? []).some((ref) => !target?.label.toLowerCase().includes(ref.toLowerCase()));
    if (target && !/https?:\/\//i.test(ask) && !other) return planFor(target, ask);
    const id = start(ask, null);
    try {
      const res = await api("/api/assistant", json({ message: ask }));
      const j = (await res.json().catch(() => ({}))) as Route & { error?: string };
      if (!res.ok) throw new Error(j.error || "Грешка");
      if (j.action === "reply") return patch(id, () => ({ status: "note", reply: j.reply }));
      patch(id, () => ({ status: "note", reply: j.action === "new" ? "Създаваме имота от обявата: данните и снимките идват след малко." : "Отварям имота." }));
      props.onRoute(j);
    } catch (e) {
      patch(id, () => ({ status: "error", error: (e as Error).message }));
    }
  };

  // The request handed over with onRoute: planned once its property is open.
  useEffect(() => {
    const p = props.pending;
    if (!p || !target || target.id !== p.propertyId) return;
    props.onPendingTaken();
    if (p.ask.trim()) planFor(target, p.ask);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.pending, target?.id]);

  const run = async (t: Turn) => {
    const runner = t.target && props.runnerFor(t.target.id);
    if (!runner) return;
    patch(t.id, () => ({ status: "running" }));
    const mark = (i: number, r: Run, note = "") => patch(t.id, (x) => ({ state: x.state.map((s, k) => (k === i ? { run: r, note } : s)) }));
    const chosen = t.steps.filter((_, i) => t.on[i]);
    let failed = false;
    for (let i = 0; i < t.steps.length; i++) {
      if (!t.on[i]) {
        mark(i, "skip");
        continue;
      }
      if (failed) {
        mark(i, "skip", "Пропуснато след грешката горе.");
        continue;
      }
      mark(i, "busy");
      try {
        mark(i, "done", await runner(t.steps[i], chosen));
      } catch (e) {
        mark(i, "error", (e as Error).message);
        failed = true;
      }
    }
    patch(t.id, () => ({ status: "ran" }));
  };

  const busy = turns.some((t) => t.status === "thinking" || t.status === "running");
  const ideas = ideasFor(target, props.recent ?? null);
  const useIdea = (x: string) => {
    if (x.includes("…")) {
      setMessage(x.startsWith("https://") ? "" : x.slice(0, x.indexOf("…")));
      input.current?.focus();
    } else send(x);
  };

  return (
    <div className="ap" aria-label="Помощник">
      <div className="ap-head">
        <span className="ap-title">
          <span className="assist-spark" aria-hidden="true">
            ✦
          </span>
          Помощник
        </span>
        {turns.length > 0 && (
          <button type="button" className="link-btn" onClick={() => setTurns([])} disabled={busy}>
            Нов разговор
          </button>
        )}
        <button type="button" className="ap-close" onClick={props.onClose} aria-label="Затвори помощника" title="Затвори">
          ✕
        </button>
      </div>

      <div className="ap-body">
        {turns.length === 0 ? (
          <div className="ap-empty">
            <span className="ap-big" aria-hidden="true">
              ✦
            </span>
            <h2>Откъде да започнем?</h2>
            <p className="muted">
              {target ? (
                <>
                  За <strong>{target.label}</strong>: кажете какво да направим. Първо показваме стъпките.
                </>
              ) : (
                "Поставете линк към обява за нов имот, или напишете номера или квартала на имот и какво да направим. Първо показваме стъпките."
              )}
            </p>
            <div className="ap-chips">
              {ideas.map((x) => (
                <button key={x} type="button" className="chip-btn" onClick={() => useIdea(x)}>
                  {x}
                </button>
              ))}
            </div>
            {recents.length > 0 && (
              <div className="ap-recents">
                <span className="ap-label">Последни</span>
                {recents.map((r) => (
                  <button key={r} type="button" className="ap-recent" onClick={() => setMessage(r)} title="Сложи в полето">
                    {r}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          turns.map((t) => {
            const runner = t.target ? props.runnerFor(t.target.id) : null;
            const any = t.on.some(Boolean);
            return (
              <div key={t.id} className="ap-turn">
                <p className="ap-ask">{t.ask}</p>
                <div className="ap-answer">
                  {t.target && (
                    <button type="button" className="ap-for" onClick={() => props.onOpenProperty(t.target!.id)}>
                      {t.target.label}
                    </button>
                  )}
                  {t.status === "thinking" && <p className="muted">Мисля…</p>}
                  {t.error && <p className="err">{t.error}</p>}
                  {t.reply && <p className="ap-reply">{t.reply}</p>}
                  {t.steps.length > 0 && (
                    <ol className="assist-steps">
                      {t.steps.map((s, i) => {
                        const st = t.state[i];
                        const cannot = s.do === "cannot" || !!s.blocked;
                        return (
                          <li key={i} className={`assist-step ${st?.run ?? "wait"}${cannot ? " off" : ""}`}>
                            <label>
                              <input
                                type="checkbox"
                                checked={!!t.on[i]}
                                disabled={cannot || t.status !== "plan"}
                                onChange={(e) => patch(t.id, (x) => ({ on: x.on.map((v, k) => (k === i ? e.target.checked : v)) }))}
                              />
                              <span>{s.do === "cannot" ? `Не мога: ${stepLabel(s)}` : stepLabel(s)}</span>
                            </label>
                            <span className="assist-state">{st?.run === "busy" ? "Работи…" : st?.run === "done" ? "Готово" : st?.run === "error" ? "Грешка" : ""}</span>
                            {(s.blocked || st?.note) && <p className={st?.run === "error" ? "err" : "field-hint"}>{st?.note || s.blocked}</p>}
                          </li>
                        );
                      })}
                    </ol>
                  )}
                  {t.status === "plan" && t.steps.length > 0 && (
                    <div className="assist-actions">
                      <button type="button" className="primary" onClick={() => run(t)} disabled={!any || !runner || busy}>
                        Направи
                      </button>
                      <button type="button" onClick={() => patch(t.id, () => ({ status: "ran", on: t.on.map(() => false), state: t.state.map(() => ({ run: "skip" as Run, note: "" })) }))}>
                        Откажи
                      </button>
                      {!runner && <span className="field-hint">Отворете имота, за да направим стъпките.</span>}
                    </div>
                  )}
                  {t.status === "running" && <p className="field-hint">Оставете страницата отворена, докато стъпките свършат.</p>}
                  {t.status === "ran" && t.target && t === turns[turns.length - 1] && (() => {
                    const next = nextFor(t.steps, t.state.map((s) => s.run === "done"));
                    return next.length > 0 ? (
                      <div className="ap-next">
                        <span className="ap-label">Следва</span>
                        {next.map((x) => (
                          <button key={x} type="button" className="chip-btn" disabled={busy} onClick={() => { remember(x); planFor(t.target!, x); }}>
                            {x}
                          </button>
                        ))}
                      </div>
                    ) : null;
                  })()}
                </div>
              </div>
            );
          })
        )}
        <div ref={end} />
      </div>

      <form
        className="ap-input"
        onSubmit={(e) => {
          e.preventDefault();
          send(message);
        }}
      >
        <textarea
          ref={input}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(message);
            }
          }}
          rows={2}
          maxLength={600}
          placeholder={target ? `Какво да направим за ${target.label}?` : "Линк към обява, или какво да направим и за кой имот"}
          aria-label="Кажете какво да направя"
        />
        <button type="submit" className="primary" disabled={!message.trim()} aria-label="Изпрати">
          ↑
        </button>
      </form>
    </div>
  );
}
