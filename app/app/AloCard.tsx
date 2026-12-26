"use client";

import { useCallback, useEffect, useState } from "react";
import { putJson, type Api } from "./shared";

interface Choice {
  key: string;
  label: string;
  options?: string[];
  number?: { min: number; max: number; unit: string };
  required: boolean;
  value: string;
}
interface AloView {
  state: { on: boolean; since: string | null; fields: Record<string, string> };
  plan: { deal: "sale" | "rent"; cat: number; catLabel: string; choices: Choice[]; region: string; location: string; section: string; missing: string[] };
  live: boolean;
  allowed: boolean;
  cats: { sale: { id: number; label: string }[]; rent: { id: number; label: string }[] };
  regions: string[];
}

/**
 * Сайтове за обяви → alo.bg: one button sends the property to the agency's alo.bg profile (through the agency's
 * import address, set once in Марка). What alo.bg needs and the property doesn't say is asked here, with alo.bg's
 * own values.
 */
export function AloCard({
  api,
  propertyId,
  onPlan,
  onBrand,
  onDetails,
}: {
  api: Api;
  propertyId: string;
  onPlan?: () => void;
  onBrand?: () => void;
  onDetails?: () => void;
}) {
  const [v, setV] = useState<AloView | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api(`/api/properties/${propertyId}/alo`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Не успяхме да заредим.");
      setV(j);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api, propertyId]);
  useEffect(() => {
    load();
  }, [load]);

  const save = async (body: { on?: boolean; fields?: Record<string, string> }) => {
    setBusy(true);
    setError("");
    try {
      const r = await api(`/api/properties/${propertyId}/alo`, putJson(body));
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Не успяхме да запазим.");
      setV(j);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const set = (key: string, value: string) => save({ fields: { [key]: value } });

  const [edit, setEdit] = useState(false);
  const p = v?.plan;
  // Missing things that belong in Детайли are sent there; only alo.bg's own questions are asked here.
  const DETAILS = ["Цена", "Област", "Град", "Площ", "Заглавие", "Снимки"];
  const fromDetails = (p?.missing ?? []).filter((m) => DETAILS.some((x) => m.startsWith(x)));
  const asked = (p?.choices ?? []).filter((c) => c.required && !c.value);
  const on = !!v?.state.on;
  return (
    <section className="card" id="alo">
      <div className="card-head">
        <h2>Публикувай в alo.bg</h2>
        {on ? <span className="badge-tone ok dot">{v?.live ? "Изпраща се" : "Спряна (продаден / отдаден)"}</span> : <span className="muted">С един бутон</span>}
      </div>
      {!v && !error && <p className="muted">Зареждаме…</p>}
      {error && <p className="field-hint warn-text">{error}</p>}
      {v && p && (
        <div className="stack">
          {!v.allowed ? (
            <p className="field-hint">
              Публикуването е в платените планове.{" "}
              {onPlan && (
                <button type="button" className="link-btn" onClick={onPlan}>
                  Вижте плановете
                </button>
              )}
            </p>
          ) : (
            <p className="field-hint">
              Имотът отива в профила на агенцията в alo.bg с данните от „Детайли“, снимките, текста за сайтове и телефона. Без банери и надписи върху снимките и
              без точния адрес. Промените се пренасят при всеки импорт; продаденият имот излиза от alo.bg.
            </p>
          )}
          <p className="alo-summary">
            <strong>{p.catLabel.replace(/^(Продажби|Наеми) » /, p.deal === "rent" ? "Под наем: " : "Продажба: ")}</strong>
            {[
              ...p.choices.filter((c) => c.value).map((c) => (c.number ? `${c.label.replace(/ \(.*\)$/, "")} ${c.value} м²` : c.value)),
              [p.location, p.region && p.region !== p.location ? `обл. ${p.region}` : ""].filter(Boolean).join(", "),
            ]
              .filter(Boolean)
              .map((x) => ` · ${x}`)}
          </p>
          {fromDetails.length > 0 && (
            <p className="field-hint warn-text">
              Попълнете в Детайли: {fromDetails.join(", ")}.{" "}
              {onDetails && (
                <button type="button" className="link-btn" onClick={onDetails}>
                  Към Детайли
                </button>
              )}
            </p>
          )}
          {(asked.length > 0 || edit) && (
            <div className="alo-grid">
              {edit && (
                <label>
                  <span>Категория в alo.bg</span>
                  <select value={String(p.cat)} onChange={(e) => set("cat", e.target.value)} disabled={busy}>
                    {v.cats[p.deal].map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label.replace(/^(Продажби|Наеми) » /, "")}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(edit ? p.choices : asked).map((c) => (
                <label key={c.key}>
                  <span>
                    {c.label}
                    {!c.required && <span className="muted"> (по желание)</span>}
                  </span>
                  {c.options ? (
                    <select value={c.value} onChange={(e) => set(c.key, e.target.value)} disabled={busy} className={c.required && !c.value ? "need" : ""}>
                      <option value="">Изберете…</option>
                      {c.options.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="number"
                      inputMode="numeric"
                      min={c.number?.min}
                      max={c.number?.max}
                      defaultValue={c.value}
                      onBlur={(e) => e.target.value !== c.value && set(c.key, e.target.value)}
                      disabled={busy}
                    />
                  )}
                </label>
              ))}
            </div>
          )}
          {!edit && (
            <button type="button" className="link-btn alo-edit" onClick={() => setEdit(true)}>
              Промени категорията или полетата за alo.bg
            </button>
          )}
          {v.allowed && (
            <div className="row">
              {!on ? (
                <button type="button" className="primary" onClick={() => save({ on: true })} disabled={busy || p.missing.length > 0}>
                  {busy ? "Запазваме…" : "Публикувай в alo.bg"}
                </button>
              ) : (
                <button type="button" onClick={() => save({ on: false })} disabled={busy}>
                  Махни от alo.bg
                </button>
              )}
            </div>
          )}
          {on && (
            <p className="field-hint">
              Обявата влиза в alo.bg при следващия импорт на агенцията. Адресът за импорт се задава веднъж в{" "}
              {onBrand ? (
                <button type="button" className="link-btn" onClick={onBrand}>
                  Марка → alo.bg
                </button>
              ) : (
                "Марка → alo.bg"
              )}
              .
            </p>
          )}
        </div>
      )}
    </section>
  );
}
