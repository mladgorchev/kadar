import { isBrandFont, type BrandFont } from "./fonts";

/**
 * Optional colour and font choices for the parts of the video. Empty = automatic (from the brand colours,
 * with text turning dark or white so it stays readable). Shared by the browser and the server.
 */
export interface VideoStyle {
  priceBg?: string; // the band with the price
  priceText?: string;
  factsBg?: string; // the band with rooms, m², floor and place
  factsText?: string;
  subHighlight?: string; // subtitle words light up in this colour as they are spoken
  endBg?: string; // the end card
  endText?: string;
  bodyFont?: BrandFont; // facts, place and "За оглед:"; default DejaVu Sans
}

export const STYLE_COLORS = ["priceBg", "priceText", "factsBg", "factsText", "subHighlight", "endBg", "endText"] as const;
export type StyleColor = (typeof STYLE_COLORS)[number];

const HEX = /^#[0-9a-f]{6}$/i;

/** Keep only valid colours and fonts from untrusted input. */
export function parseStyle(v: unknown): VideoStyle {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const out: VideoStyle = {};
  for (const k of STYLE_COLORS) {
    const c = typeof o[k] === "string" ? (o[k] as string).trim() : "";
    if (HEX.test(c)) out[k] = c.toLowerCase();
  }
  if (isBrandFont(o.bodyFont) && o.bodyFont !== "default") out.bodyFont = o.bodyFont;
  return out;
}

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0.3;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const textOn = (bg: string) => (luminance(bg) > 0.45 ? "#1c1c1c" : "#ffffff");

/** What "automatic" means for each colour, given the brand colours and the choices made (as lib/render.ts draws it). */
export function autoColors(brand: string, accent: string, s: VideoStyle): Record<StyleColor, string> {
  const priceBg = s.priceBg || brand;
  const factsBg = s.factsBg || accent || "";
  const endBg = s.endBg || brand;
  return {
    priceBg: brand,
    priceText: textOn(priceBg),
    factsBg: accent || "#3a3a3a", // without a second colour: a dark see-through band
    factsText: factsBg ? textOn(factsBg) : "#ffffff",
    subHighlight: [brand, accent].find((c) => c && luminance(c) > 0.2 && luminance(c) < 0.7) ?? "#ffd54a",
    endBg: brand,
    endText: textOn(endBg),
  };
}
