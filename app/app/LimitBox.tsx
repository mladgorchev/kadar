"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/client-auth";
import { CREDIT_PACKS, PAID_PLANS, type PaidPlan } from "@/lib/plans";
import type { BillingView } from "./Plan";
import { limitText, type PlanUsage } from "./shared";

const NEXT: Record<string, PaidPlan | null> = { free: "start", start: "agent", agent: "agency", agency: null };

/**
 * When the plan's properties (or the trial's) are used: buy more right here (1 for 5 €, 5 for 15 €) or move up a plan.
 * With a paid plan the purchase goes on the next invoice in one click; without one it opens Stripe's payment page.
 * After a few purchases in a month it says how much the next plan would have saved.
 */
export function LimitBox(props: { usage: PlanUsage; plan: string; billing?: BillingView; onPlan?: () => void; onBought: () => void; note?: string }) {
  const { usage, billing: b } = props;
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const next = NEXT[props.plan] ?? null;
  const canBuy = !!b?.enabled && !!b?.canManage;
  const onInvoice = !!b?.subscribed;

  const buy = async (pack: "one" | "five") => {
    setBusy(pack);
    setError("");
    try {
      const res = await apiFetch("/api/billing/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pack, back: location.pathname + location.search }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Нещо се обърка. Опитайте пак.");
      if (j.url) return void (location.href = j.url);
      setDone(`Добавени: ${j.added} ${j.added === 1 ? "имот" : "имота"}. Плащат се със следващата месечна фактура.`);
      props.onBought();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy("");
  };

  // "A bigger plan pays off": what was spent on extra properties this month against the next plan's difference.
  let nudge = "";
  if (next && props.plan !== "free" && b && b.boughtEur >= CREDIT_PACKS.five.eur - CREDIT_PACKS.one.eur) {
    const cur = PAID_PLANS[props.plan as PaidPlan];
    const nx = PAID_PLANS[next];
    nudge = `Този месец купихте имоти за ${b.boughtEur} €. С „${nx.label}“ имате ${nx.limit - cur.limit} имота повече на месец за ${nx.priceEur - cur.priceEur} € разлика.`;
  }

  return (
    <div className="banner warn limit-box">
      <div className="limit-text">
        {usage.used >= usage.limit && <strong>{limitText(usage)}</strong>}
        <span>{props.note ?? "Още видеа за вече направените имоти са безплатни."}</span>
        {nudge && <span className="limit-nudge">{nudge}</span>}
      </div>
      {done && <div className="banner ok">{done}</div>}
      {error && <div className="banner crit">{error}</div>}
      <div className="limit-actions">
        {canBuy && (
          <>
            <button type="button" className="primary" disabled={!!busy} onClick={() => buy("one")}>
              {busy === "one" ? "…" : `+1 имот за ${CREDIT_PACKS.one.eur} €`}
            </button>
            <button type="button" disabled={!!busy} onClick={() => buy("five")}>
              {busy === "five" ? "…" : `+5 имота за ${CREDIT_PACKS.five.eur} €`}
            </button>
          </>
        )}
        {next && props.onPlan && (
          <button type="button" className={nudge ? "cta" : "link-btn"} onClick={props.onPlan}>
            {props.plan === "free" ? "Виж плановете" : `${PAID_PLANS[next].label}: ${PAID_PLANS[next].limit} имота за ${PAID_PLANS[next].priceEur} €`}
          </button>
        )}
      </div>
      {canBuy && (
        <span className="field-hint">
          {onInvoice ? "Добавят се веднага, плащат се със следващата фактура. Без срок." : "Плащате с карта. Купените имоти са без срок."}
        </span>
      )}
      {b?.enabled && !b.canManage && <span className="field-hint">Собственикът или администратор може да купи имоти или да смени плана.</span>}
    </div>
  );
}
