"use client";

import { useMemo, useState } from "react";
import type { SiteCard } from "@/lib/sites";
import { PropCard } from "../../i/ui";

type Sort = "new" | "cheap" | "dear" | "big";

/** The agency's properties with filters by type and town and a sort, all in the browser. */
export function Listings({ cards }: { cards: SiteCard[] }) {
  const [type, setType] = useState("");
  const [city, setCity] = useState("");
  const [sort, setSort] = useState<Sort>("new");
  const types = useMemo(() => count(cards.map((c) => c.type.toLowerCase())), [cards]);
  const cities = useMemo(() => count(cards.map((c) => c.city)), [cards]);
  const list = useMemo(() => {
    const l = cards.filter((c) => (!type || c.type.toLowerCase() === type) && (!city || c.city === city));
    const price = (c: SiteCard) => c.priceEur ?? Infinity;
    if (sort === "cheap") l.sort((a, b) => price(a) - price(b));
    if (sort === "dear") l.sort((a, b) => (b.priceEur ?? -1) - (a.priceEur ?? -1));
    if (sort === "big") l.sort((a, b) => (b.sizeM2 ?? 0) - (a.sizeM2 ?? 0));
    return l;
  }, [cards, type, city, sort]);

  return (
    <>
      <div className="ag-filters" role="group" aria-label="Филтри">
        {types.length > 1 && (
          <>
            <button type="button" className={`ag-chip${!type ? " on" : ""}`} onClick={() => setType("")}>
              Всички
            </button>
            {types.map(([t, n]) => (
              <button key={t} type="button" className={`ag-chip${type === t ? " on" : ""}`} onClick={() => setType(type === t ? "" : t)}>
                {cap(t)} <span aria-hidden="true">· {n}</span>
              </button>
            ))}
          </>
        )}
        {cities.length > 1 && (
          <select className="ag-sort" value={city} onChange={(e) => setCity(e.target.value)} aria-label="Град">
            <option value="">Всички градове</option>
            {cities.map(([c, n]) => (
              <option key={c} value={c}>
                {c} ({n})
              </option>
            ))}
          </select>
        )}
        <select className="ag-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Подредба">
          <option value="new">Най-нови</option>
          <option value="cheap">Цена: от ниска</option>
          <option value="dear">Цена: от висока</option>
          <option value="big">Площ: от голяма</option>
        </select>
      </div>
      <div className="pc-grid" style={{ marginTop: 24 }}>
        {list.map((c, i) => (
          <PropCard key={c.code} c={c} eager={i < 3} />
        ))}
      </div>
      {list.length === 0 && <p className="ag-empty">Няма имоти с тези филтри.</p>}
    </>
  );
}

const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

function count(values: string[]): [string, number][] {
  const m = new Map<string, number>();
  for (const v of values) if (v) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
