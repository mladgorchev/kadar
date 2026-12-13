"use client";

import { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/AdminShell";
import { apiFetch } from "@/lib/client-auth";
import { APP_NAME } from "@/lib/brand";
import { PAID_PLANS } from "@/lib/plans";
import { dayBg, usageLine, type PlanUsage } from "./shared";

export interface BillingView {
  enabled: boolean;
  status: string | null;
  periodEnd: string | null;
  cancelAt: string | null;
  hasCustomer: boolean;
  canManage: boolean;
}

export interface PlanInfo {
  workspace: { id: string; name: string; plan: string };
  usage: PlanUsage | null;
  billing?: BillingView;
}

const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "";

interface Card {
  key: "free" | "agent" | "agency" | "large";
  name: string;
  price: string;
  per: string;
  points: string[];
}

const CARDS: Card[] = [
  { key: "free", name: "Безплатен", price: "€0", per: "", points: ["3 имота за начало", "после 1 нов имот на месец", `надпис „Създадено с ${APP_NAME}“ в края`] },
  { key: "agent", name: PAID_PLANS.agent.label, price: `€${PAID_PLANS.agent.priceEur}`, per: "на месец", points: [`до ${PAID_PLANS.agent.limit} нови имота на месец`, "без надпис", "видеа на български и английски"] },
  { key: "agency", name: PAID_PLANS.agency.label, price: `€${PAID_PLANS.agency.priceEur}`, per: "на месец", points: [`до ${PAID_PLANS.agency.limit} нови имота на месец`, "без надпис", "марки на няколко агенции и екип"] },
  { key: "large", name: "Голяма агенция", price: "от €99", per: "на месец", points: ["200 и повече имота на месец", "по договаряне"] },
];

/** План и плащане: the current plan and its usage, the plans, and Stripe's pages for paying and invoices. */
export function Plan(props: { info: PlanInfo | null; onRefresh: () => Promise<void> | void }) {
  const info = props.info;
  const plan = info?.workspace.plan ?? "free";
  const b = info?.billing;
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [paid, setPaid] = useState(false);
  const refresh = useRef(props.onRefresh);
  refresh.current = props.onRefresh;

  // Back from Stripe's checkout: the webhook switches the plan within seconds, so look again a few times.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get("paid") !== "1") return;
    setPaid(true);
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
  const isPaid = plan === "agent" || plan === "agency";

  const action = (c: Card) => {
    if (plan === "unlimited") return null;
    if (c.key === plan) return <span className="badge-tone ok">Текущ план</span>;
    if (c.key === "large") {
      return CONTACT ? <a className="btn" href={`mailto:${CONTACT}?subject=${encodeURIComponent(`${APP_NAME}: голяма агенция`)}`}>Пишете ни</a> : <span className="muted">Пишете ни</span>;
    }
    if (c.key === "free") {
      return isPaid && canPay && b?.hasCustomer ? (
        <button type="button" className="link-btn" onClick={() => go("/api/billing/portal", undefined, "portal")} disabled={!!busy}>
          Спри плана
        </button>
      ) : null;
    }
    return (
      <button type="button" className={c.key === "agent" && !isPaid ? "cta" : "primary"} disabled={!canPay || !!busy} onClick={() => go("/api/billing/checkout", { plan: c.key }, c.key)}>
        {busy === c.key ? "Отваряме…" : isPaid ? "Смени плана" : "Избери"}
      </button>
    );
  };

  return (
    <>
      <PageHeader title="План и плащане" sub="Плащате за имотите, не за видеата: още видеа за един и същи имот са винаги безплатни." />
      <div className="list-wrap stack plan-page">
        {paid && (
          <div className={`banner ${isPaid ? "ok" : "info"}`}>
            {isPaid ? `Благодарим! Планът „${PAID_PLANS[plan as "agent" | "agency"].label}“ е включен.` : "Благодарим! Плащането мина, планът се включва до минута."}
          </div>
        )}
        {b?.status === "past_due" && (
          <div className="banner warn">Последното плащане не мина. Обновете картата в „Управление на плащането“, иначе планът ще спре.</div>
        )}
        {isPaid && b?.cancelAt && <div className="banner info">Планът е спрян и остава до {dayBg(b.cancelAt)}. След това става безплатен.</div>}
        {error && <div className="banner crit">{error}</div>}

        <section className="card plan-now">
          <div className="plan-now-head">
            <div>
              <div className="muted">Текущ план</div>
              <h2>{plan === "unlimited" ? "Без ограничение" : CARDS.find((c) => c.key === plan)?.name ?? plan}</h2>
            </div>
            {canPay && b?.hasCustomer && (
              <button type="button" className="btn" onClick={() => go("/api/billing/portal", undefined, "portal")} disabled={!!busy}>
                {busy === "portal" ? "Отваряме…" : "Управление на плащането"}
              </button>
            )}
          </div>
          {info?.usage && (
            <div className="plan-usage">
              <div className="plan-usage-line">
                <span>{usageLine(info.usage)}</span>
                {info.usage.resetsAt && <span className="muted">Нулира се на {dayBg(info.usage.resetsAt)}</span>}
              </div>
              <div className="meter light">
                <div style={{ width: `${Math.min(100, (info.usage.used / Math.max(1, info.usage.limit)) * 100)}%` }} />
              </div>
            </div>
          )}
          {canPay && b?.hasCustomer && <p className="field-hint">Карта, фактури, данни на фирмата и смяна на плана: в „Управление на плащането“ (страница на Stripe).</p>}
        </section>

        {plan !== "unlimited" && (
          <div className="plan-grid">
            {CARDS.map((c) => (
              <section key={c.key} className={`card plan-card${c.key === plan ? " current" : ""}${c.key === "agent" && plan === "free" ? " featured" : ""}`}>
                <h3>{c.name}</h3>
                <div className="plan-price">
                  <strong>{c.price}</strong> <span className="muted">{c.per}</span>
                </div>
                <ul>
                  {c.points.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
                <div className="plan-action">{action(c)}</div>
              </section>
            ))}
          </div>
        )}

        {plan !== "unlimited" && (
          <p className="muted plan-notes">
            Цените са в евро, без ДДС. Плащате с карта всеки месец; фактурата идва по имейл. Имате код за отстъпка? Въведете го на страницата за плащане.
            Може да спрете по всяко време: планът остава до края на платения месец.
            {!b?.enabled && " Плащането с карта се включва скоро."}
            {b?.enabled && !b.canManage && " Само собственикът или администратор може да сменя плана."}
          </p>
        )}
      </div>
    </>
  );
}
