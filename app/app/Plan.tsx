"use client";

import { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/AdminShell";
import { apiFetch } from "@/lib/client-auth";
import { APP_NAME } from "@/lib/brand";
import { CREDIT_PACKS, PAID_PLANS, PLAN_LABEL, type Plan as PlanKey } from "@/lib/plans";
import { EXTRA_LINE, PLAN_CARDS, TRIAL_LINE, type PlanCard } from "@/lib/plan-cards";
import { LimitBox } from "./LimitBox";
import { dayBg, usageLine, type PlanUsage } from "./shared";

export interface BillingView {
  enabled: boolean;
  status: string | null;
  periodEnd: string | null;
  cancelAt: string | null;
  hasCustomer: boolean;
  canManage: boolean;
  /** A live subscription: extra properties go on its next invoice. */
  subscribed?: boolean;
  yearly?: boolean;
  /** Spent on extra properties in the plan's current month (€). */
  boughtEur: number;
}

export interface PlanInfo {
  workspace: { id: string; name: string; plan: string };
  usage: PlanUsage | null;
  billing?: BillingView;
  trialEndsAt?: string | null;
}

const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "";

type Card = PlanCard;
const CARDS = PLAN_CARDS;

/** План и плащане: the current plan and its usage, the plans, and Stripe's pages for paying and invoices. */
export function Plan(props: { info: PlanInfo | null; onRefresh: () => Promise<void> | void }) {
  const info = props.info;
  const plan = info?.workspace.plan ?? "free";
  const b = info?.billing;
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [paid, setPaid] = useState(false);
  const [bought, setBought] = useState(0);
  const [yearly, setYearly] = useState(false);
  const refresh = useRef(props.onRefresh);
  refresh.current = props.onRefresh;

  // Back from Stripe's checkout: the webhook switches the plan within seconds, so look again a few times.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const n0 = Number(q.get("bought"));
    if (q.get("paid") !== "1" && !(n0 > 0)) return;
    if (n0 > 0) setBought(n0);
    else setPaid(true);
    history.replaceState(null, "", "/app?view=plan");
    let n = 0;
    const t = setInterval(() => {
      n++;
      refresh.current();
      if (n >= 8) clearInterval(t);
    }, 2500);
    return () => clearInterval(t);
  }, []);

  const go = async (url: string, body?: unknown, key = url) => {
    setError("");
    setBusy(key);
    try {
      const res = await apiFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
      const j = await res.json();
      if (!res.ok || !j.url) throw new Error(j.error || "Нещо се обърка. Опитайте пак.");
      location.href = j.url;
    } catch (e) {
      setError((e as Error).message);
      setBusy("");
    }
  };

  const canPay = !!b?.enabled && !!b?.canManage;
  const isPaid = plan === "start" || plan === "agent" || plan === "agency";
  const usage = info?.usage ?? null;
  const trialLeft = plan === "free" && info?.trialEndsAt ? Math.ceil((Date.parse(info.trialEndsAt) - Date.now()) / 86_400_000) : 0;

  const action = (c: Card) => {
    if (plan === "unlimited") return null;
    if (c.key === plan) return <span className="badge-tone ok">Текущ план</span>;
    if (c.key === "large") {
      return CONTACT ? <a className="btn" href={`mailto:${CONTACT}?subject=${encodeURIComponent(`${APP_NAME}: голяма агенция`)}`}>Пишете ни</a> : <span className="muted">Пишете ни</span>;
    }
    return (
      <button
        type="button"
        className={c.key === "agent" && !isPaid ? "cta" : "primary"}
        disabled={!canPay || !!busy}
        onClick={() => go("/api/billing/checkout", { plan: c.key, interval: yearly ? "year" : "month" }, c.key)}
      >
        {busy === c.key ? "Отваряме…" : isPaid ? "Смени плана" : "Избери"}
      </button>
    );
  };

  const title =
    plan === "unlimited" ? "Без ограничение" : plan === "free" ? (trialLeft > 0 ? "Пробен период" : "Без план") : (PLAN_LABEL[plan as PlanKey] ?? plan);

  return (
    <>
      <PageHeader title="План и плащане" sub="Плащате за имотите: имотът се брои с първото видео, банер или карусел, после всичко за него е безплатно." />
      <div className="list-wrap stack plan-page">
        {paid && (
          <div className={`banner ${isPaid ? "ok" : "info"}`}>
            {isPaid ? `Благодарим! Планът „${PAID_PLANS[plan as keyof typeof PAID_PLANS].label}“ е включен.` : "Благодарим! Плащането мина, планът се включва до минута."}
          </div>
        )}
        {bought > 0 && <div className="banner ok">Благодарим! {bought === 1 ? "1 имот е добавен" : `${bought} имота са добавени`} до минута.</div>}
        {b?.status === "past_due" && (
          <div className="banner warn">Последното плащане не мина. Обновете картата в „Управление на плащането“, иначе планът ще спре.</div>
        )}
        {isPaid && b?.cancelAt && <div className="banner info">Планът е спрян и остава до {dayBg(b.cancelAt)}. След това можете да купувате имот по имот.</div>}
        {error && <div className="banner crit">{error}</div>}

        <section className="card plan-now">
          <div className="plan-now-head">
            <div>
              <div className="muted">Текущ план{b?.yearly ? " (за година)" : ""}</div>
              <h2>{title}</h2>
            </div>
            {canPay && b?.hasCustomer && (
              <button type="button" className="btn" onClick={() => go("/api/billing/portal", undefined, "portal")} disabled={!!busy}>
                {busy === "portal" ? "Отваряме…" : "Управление на плащането"}
              </button>
            )}
          </div>
          {plan === "free" && trialLeft > 0 && (
            <p className="field-hint">
              Остават {trialLeft} {trialLeft === 1 ? "ден" : "дни"} (до {dayBg(info!.trialEndsAt!)}): всичко е включено. След това изберете план или купувайте имот по имот.
            </p>
          )}
          {plan === "free" && trialLeft <= 0 && (
            <p className="field-hint">Пробният период свърши. Направеното остава: видеата и банерите се отварят и свалят. За нови имоти изберете план или купете имот.</p>
          )}
          {usage && usage.kind !== "none" && (
            <div className="plan-usage">
              <div className="plan-usage-line">
                <span>{usageLine(usage)}</span>
                {usage.resetsAt && <span className="muted">{usage.kind === "trial" ? "До" : "Нулира се на"} {dayBg(usage.resetsAt)}</span>}
              </div>
              <div className="meter light">
                <div style={{ width: `${Math.min(100, (usage.used / Math.max(1, usage.limit)) * 100)}%` }} />
              </div>
            </div>
          )}
          {usage && usage.credits > 0 && <p className="field-hint">Купени имоти, които още не сте използвали: {usage.credits}. Без срок.</p>}
          {canPay && b?.hasCustomer && <p className="field-hint">Карта, фактури, данни на фирмата и смяна на плана: в „Управление на плащането“ (страница на Stripe).</p>}
        </section>

        {usage && plan !== "unlimited" && (
          <section className="card">
            <div className="card-head"><h2>Още имоти</h2></div>
            <p className="muted">{EXTRA_LINE}</p>
            <LimitBox usage={usage} plan={plan} billing={b} onBought={props.onRefresh} note={isPaid ? "Купените имоти се ползват след имотите по плана." : "Без абонамент: купувате имот по имот."} />
          </section>
        )}

        {plan !== "unlimited" && (
          <>
            <div className="seg plan-interval" role="group" aria-label="Плащане">
              <button type="button" className={!yearly ? "on" : ""} onClick={() => setYearly(false)}>Всеки месец</button>
              <button type="button" className={yearly ? "on" : ""} onClick={() => setYearly(true)}>За година: 2 месеца безплатно</button>
            </div>
            <div className="plan-grid">
              {CARDS.map((c) => (
                <section key={c.key} className={`card plan-card${c.key === plan ? " current" : ""}${c.key === "agent" && !isPaid ? " featured" : ""}`}>
                  <h3>{c.name}</h3>
                  <div className="plan-price">
                    <strong>{yearly && c.yearPrice ? c.yearPrice : c.price}</strong> <span className="muted">{c.per}</span>
                    {yearly && c.yearPrice && <div className="field-hint">плащате {c.key in PAID_PLANS ? `${PAID_PLANS[c.key as keyof typeof PAID_PLANS].yearEur} €` : ""} за година</div>}
                  </div>
                  <p className="muted">{c.for}</p>
                  <ul>
                    {c.points.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                  <div className="plan-action">{action(c)}</div>
                </section>
              ))}
            </div>
          </>
        )}

        {plan !== "unlimited" && (
          <p className="muted plan-notes">
            {TRIAL_LINE} Цените са в евро, без ДДС. Плащате с карта; фактурата идва по имейл. Допълнителен имот: {CREDIT_PACKS.one.eur} €, или 5 за
            {CREDIT_PACKS.five.eur} €. Имате код за отстъпка? Въведете го на страницата за плащане. Може да спрете по всяко време: планът остава до края на платения
            период.
            {!b?.enabled && " Плащането с карта се включва скоро."}
            {b?.enabled && !b.canManage && " Само собственикът или администратор може да сменя плана."}
          </p>
        )}
      </div>
    </>
  );
}
