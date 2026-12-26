"use client";

import { useEffect, useState } from "react";
import type { Api } from "./shared";

/** Марка → alo.bg: the agency's secret import address and how to give it to alo.bg, once. */
export function AloFeedCard({ api, agencyId }: { api: Api; agencyId: string }) {
  const [st, setSt] = useState<{ feedUrl: string; count: number } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    api(`/api/agencies/${agencyId}/alo`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Не успяхме да заредим.");
        setSt(j);
      })
      .catch((e) => setError((e as Error).message));
  }, [api, agencyId]);
  const copy = async () => {
    if (!st) return;
    await navigator.clipboard.writeText(st.feedUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <section className="card" id="alo-feed">
      <div className="card-head">
        <h2>alo.bg</h2>
        {st && <span className="muted">{st.count === 1 ? "1 имот за alo.bg" : `${st.count} имота за alo.bg`}</span>}
      </div>
      {error && <p className="field-hint warn-text">{error}</p>}
      {st && (
        <div className="stack">
          <p className="field-hint">
            Имотите, за които натиснете „Публикувай в alo.bg“, влизат в този адрес. Дайте го на alo.bg веднъж и после всеки имот се публикува с един бутон.
          </p>
          <div className="page-link">
            <a href={st.feedUrl} target="_blank" rel="noopener noreferrer">
              {st.feedUrl.replace(/^https?:\/\//, "")}
            </a>
            <button type="button" onClick={copy}>
              {copied ? "Копирано" : "Копирай адреса"}
            </button>
          </div>
          <ol className="field-hint alo-steps">
            <li>Влезте в профила на агенцията в alo.bg и отворете импорта на обяви.</li>
            <li>Изберете подаване по URL и поставете адреса отгоре.</li>
            <li>Стартирайте импорта. alo.bg показва отчет: коя обява е добавена и коя има грешка.</li>
          </ol>
          <p className="field-hint">
            Пазете адреса за себе си: в него са само имотите, които сте пратили към alo.bg. Обявите в alo.bg важат 30 дни; всеки нов импорт ги подновява.
          </p>
        </div>
      )}
    </section>
  );
}
