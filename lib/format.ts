import type { Lang, Property } from "./types";

/** 125000 -> "125 000 €": Bulgarian style (as the BNB and the Institute for Bulgarian Language advise), the euro sign after the amount. */
export function formatPrice(eur: number | null): string {
  if (!eur || eur <= 0) return "";
  const s = Math.round(eur)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${s} €`;
}

/**
 * A price as a Bulgarian voice should say it: "168 хиляди евро", "1 милион и 200 хиляди евро".
 * Bare digits like "168 000 евро" give the voice no language clue and it can read them in Russian.
 */
export function spokenPriceBg(eur: number | null, unit = "евро"): string {
  if (!eur || eur <= 0) return "";
  const n = Math.round(eur);
  const m = Math.floor(n / 1_000_000);
  const k = Math.floor((n % 1_000_000) / 1000);
  const r = n % 1000;
  const parts: string[] = [];
  if (m) parts.push(m === 1 ? "1 милион" : `${m} милиона`);
  if (k) parts.push(k === 1 ? "1 хиляда" : `${k} хиляди`);
  if (r || !parts.length) parts.push(String(r));
  const said = parts.length > 1 ? `${parts.slice(0, -1).join(" ")} и ${parts[parts.length - 1]}` : parts[0];
  return `${said} ${unit}`;
}

/** Rewrite amounts of 1000 or more ("168 000 евро", "168000 €", "€168 000") the way spokenPriceBg says them. */
export function speakableBg(text: string): string {
  text = text.replace(/€\s?(\d{1,3}(?:[ \u00a0.]\d{3})+|\d{4,})(?![\d])/gu, (whole, num: string) => {
    const n = Number(num.replace(/[ \u00a0.]/g, ""));
    return !Number.isFinite(n) || n < 1000 ? whole : spokenPriceBg(n);
  });
  return text.replace(/(\d{1,3}(?:[ \u00a0.]\d{3})+|\d{4,})\s*(евро|€|EUR|лева|лв\.?)(?![\p{L}])/giu, (whole, num: string, unit: string) => {
    const n = Number(num.replace(/[ \u00a0.]/g, ""));
    if (!Number.isFinite(n) || n < 1000) return whole;
    const u = /^(лева|лв)/i.test(unit) ? "лева" : "евро";
    return spokenPriceBg(n, u) + (unit.endsWith(".") ? "." : "");
  });
}

export function formatSize(m2: number | null): string {
  if (!m2 || m2 <= 0) return "";
  return `${Math.round(m2 * 10) / 10} м²`;
}

/** Short facts line for the overlay, e.g. "85 м²  /  3-стаен  /  ет. 3 от 6". */
export function factsLine(p: Property, lang: Lang): string {
  const parts: string[] = [];
  const size = formatSize(p.sizeM2);
  if (size) parts.push(lang === "en" ? size.replace("м²", "m²") : size);
  if (p.rooms.trim()) parts.push(p.rooms.trim());
  if (p.floor.trim()) parts.push((lang === "en" ? "floor " : "ет. ") + p.floor.trim());
  return parts.join("  /  ");
}

export function placeLine(p: Property): string {
  return [p.neighbourhood.trim(), p.city.trim()].filter(Boolean).join(", ");
}

/** Bulgarian "в", which becomes "във" before a word starting with в or ф. */
export function vuv(word: string): string {
  return /^[вф]/i.test(word.trim()) ? "във" : "в";
}
