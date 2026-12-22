"use client";

import { useEffect, useRef, useState } from "react";
import type { PlannedStep } from "@/lib/assistant";
import { BANNER_KINDS } from "@/lib/banner";
import { type Api, json, STATUS_LABEL } from "./shared";

const NET: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok" };
const TEXT_FOR: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", portal: "сайтовете за обяви" };
const bannerName = (k?: string | null) => `банер „${BANNER_KINDS.find((x) => x.key === k)?.label ?? "Нова оферта"}“`;
const eur = (n: number) => `${new Intl.NumberFormat("bg-BG").format(n)} €`;
const when = (iso: string) =>
  new Intl.DateTimeFormat("bg-BG", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Sofia" }).format(new Date(iso));

/** How a step reads in the list: from its fields, never from the AI's words. */
export function stepLabel(s: PlannedStep): string {
  switch (s.do) {
    case "status":
      return `Статус: ${STATUS_LABEL[s.status]}${s.price ? `, ${eur(s.price)}` : ""}`;
    case "photos":
      return "Подобряване на снимките: светлина, цветове, острота";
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

type Run = "wait" | "busy" | "done" | "error" | "skip";

/**
 * „Кажете какво да направя“ on the property page: a request in plain words becomes a list of steps
 * (lib/assistant.ts); the agent unticks what they don't want and presses „Направи“. `run` does one step with the
 * page's own functions and returns a short note.
 */
export function Assistant(props: {
  api: Api;
  propertyId: string;
  run: (s: PlannedStep, all: PlannedStep[]) => Promise<string>;
  /** A request from Начало: shown and planned at once (still run only on „Направи“). */
  initial?: string;
  onInitial?: () => void;
}) {
  const [message, setMessage] = useState(props.initial ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const [steps, setSteps] = useState<PlannedStep[] | null>(null);
  const [on, setOn] = useState<boolean[]>([]);
  const [state, setState] = useState<{ run: Run; note: string }[]>([]);
  const [running, setRunning] = useState(false);
  const [ran, setRan] = useState(false);

  const plan = async () => {
    if (!message.trim() || busy) return;
    setBusy(true);
    setError("");
    setSteps(null);
    setRan(false);
    try {
      const res = await props.api(`/api/properties/${props.propertyId}/assistant`, json({ message }));
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Грешка");
      setReply(j.reply || "");
      const list: PlannedStep[] = j.steps ?? [];
      setSteps(list);
      setOn(list.map((s) => s.do !== "cannot" && !s.blocked));
      setState(list.map(() => ({ run: "wait", note: "" })));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const first = useRef(false);
  useEffect(() => {
    if (first.current || !props.initial?.trim()) return;
    first.current = true;
    props.onInitial?.();
    plan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = async () => {
    if (!steps) return;
    setRunning(true);
    const mark = (i: number, run: Run, note = "") => setState((st) => st.map((x, k) => (k === i ? { run, note } : x)));
    const chosen = steps.filter((_, i) => on[i]);
    let failed = false;
    for (let i = 0; i < steps.length; i++) {
      if (!on[i]) {
        mark(i, "skip");
        continue;
      }
      // After a failed step, the ones that may depend on it wait for the agent.
      if (failed) {
        mark(i, "skip", "Пропуснато след грешката горе.");
        continue;
      }
      mark(i, "busy");
      try {
        mark(i, "done", await props.run(steps[i], chosen));
      } catch (e) {
        mark(i, "error", (e as Error).message);
        failed = true;
      }
    }
    setRunning(false);
    setRan(true);
  };

  const reset = () => {
    setSteps(null);
    setReply("");
    setMessage("");
    setRan(false);
  };
  const any = on.some(Boolean);

  return (
    <section className="card assist" aria-label="Кажете какво да направя">
      <form
        className="assist-ask"
        onSubmit={(e) => {
          e.preventDefault();
          plan();
        }}
      >
        <span className="assist-spark" aria-hidden="true">
          ✦
        </span>
        <input
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Кажете какво да направя, напр. „Видео и банер нова оферта, пусни ги във Facebook утре в 10“"
          aria-label="Кажете какво да направя"
          maxLength={600}
          disabled={busy || running}
        />
        <button type="submit" className="primary" disabled={!message.trim() || busy || running}>
          {busy ? "Мисля…" : "Покажи стъпките"}
        </button>
      </form>
      {error && <p className="err">{error}</p>}
      {steps && (
        <div className="assist-plan">
          {reply && <p className="assist-reply">{reply}</p>}
          {steps.length > 0 && (
            <ol className="assist-steps">
              {steps.map((s, i) => {
                const st = state[i];
                const cannot = s.do === "cannot" || !!s.blocked;
                return (
                  <li key={i} className={`assist-step ${st?.run ?? "wait"}${cannot ? " off" : ""}`}>
                    <label>
                      <input
                        type="checkbox"
                        checked={!!on[i]}
                        disabled={cannot || running || ran}
                        onChange={(e) => setOn((o) => o.map((x, k) => (k === i ? e.target.checked : x)))}
                      />
                      <span>{s.do === "cannot" ? `Не мога: ${stepLabel(s)}` : stepLabel(s)}</span>
                    </label>
                    <span className="assist-state">
                      {st?.run === "busy" ? "Работи…" : st?.run === "done" ? "Готово" : st?.run === "error" ? "Грешка" : ""}
                    </span>
                    {(s.blocked || st?.note) && <p className={st?.run === "error" ? "err" : "field-hint"}>{st?.note || s.blocked}</p>}
                  </li>
                );
              })}
            </ol>
          )}
          <div className="assist-actions">
            {!ran && steps.length > 0 && (
              <button type="button" className="primary" onClick={go} disabled={!any || running}>
                {running ? "Работи…" : "Направи"}
              </button>
            )}
            <button type="button" onClick={reset} disabled={running}>
              {ran ? "Готово, нова задача" : "Откажи"}
            </button>
            {running && <span className="muted">Оставете страницата отворена, докато стъпките свършат.</span>}
          </div>
        </div>
      )}
    </section>
  );
}
