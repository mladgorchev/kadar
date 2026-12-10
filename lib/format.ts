import type { Lang, Property } from "./types";

/** 125000 -> "125 000 €" (Bulgarian style, thin groups with a regular space). */
export function formatPrice(eur: number | null): string {
  if (!eur || eur <= 0) return "";
  const s = Math.round(eur)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${s} €`;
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
