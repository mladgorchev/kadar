import { isBrandFont } from "./fonts";
import { parseStyle } from "./style";
import type { Agency, Lang, Property, VoiceGender } from "./types";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
};

export function parseProperty(v: unknown): Property {
  const o = (v ?? {}) as Record<string, unknown>;
  return {
    title: str(o.title, 140),
    type: str(o.type, 60),
    city: str(o.city, 60),
    neighbourhood: str(o.neighbourhood, 80),
    priceEur: num(o.priceEur),
    sizeM2: num(o.sizeM2),
    rooms: str(o.rooms, 30),
    floor: str(o.floor, 30),
    construction: str(o.construction, 40),
    description: str(o.description, 1500),
  };
}

export function parseAgency(v: unknown): Agency {
  const o = (v ?? {}) as Record<string, unknown>;
  const color = str(o.brandColor, 7);
  const accent = str(o.accentColor, 7);
  return {
    name: str(o.name, 60),
    phone: str(o.phone, 30),
    brandColor: /^#[0-9a-f]{6}$/i.test(color) ? color : "#1e5aa8",
    accentColor: /^#[0-9a-f]{6}$/i.test(accent) ? accent : "",
    font: isBrandFont(o.font) ? o.font : "default",
    style: parseStyle(o.style),
    ...(str(o.agent, 40) ? { agent: str(o.agent, 40) } : {}),
  };
}

export const parseLang = (v: unknown): Lang => (v === "en" ? "en" : "bg");
export const parseVoice = (v: unknown): VoiceGender => (v === "male" ? "male" : "female");
