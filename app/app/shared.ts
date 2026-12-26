"use client";

import type { VideoStyle } from "@/lib/style";

import type { BrandFont } from "@/lib/fonts";
import { APP_NAME } from "@/lib/brand";

/** Helpers and types shared by the app's screens (properties, property page, brand). */

export const APP = APP_NAME;
export const MAX_VIDEO_PHOTOS = 15; // a video uses up to this many photos, cover first
export const MAX_PROPERTY_PHOTOS = 30;
const MAX_SIDE = 2400;

export type Lang = "bg" | "en";
export type Voice = "female" | "male";

/** The form's version of a property: numbers as typed. */
export const emptyProperty = {
  title: "",
  type: "",
  city: "",
  neighbourhood: "",
  priceEur: "",
  sizeM2: "",
  rooms: "",
  floor: "",
  construction: "",
  description: "",
  /** Street address for the agency's own use: shown only in the app, never sent to the AI or put on anything public. */
  address: "",
  /** Продажба / наем ("" = продажба). */
  deal: "",
  /** Област (district town), for listing sites; "" = the city when it is one. */
  region: "",
  furniture: "",
  /** Двор, м² (houses). */
  yard: "",
  /** Година на строителство. */
  built: "",
};
export type PropertyForm = typeof emptyProperty;

export const TYPES = ["едностаен апартамент", "двустаен апартамент", "тристаен апартамент", "многостаен апартамент", "мезонет", "студио", "къща", "вила", "етаж от къща", "офис", "магазин", "парцел", "гараж"];
export const CONSTRUCTION = ["тухла", "панел", "ЕПК", "ПК", "гредоред", "монолит"];

export function toForm(d: Record<string, unknown>): PropertyForm {
  const out = { ...emptyProperty };
  for (const k of Object.keys(out) as (keyof PropertyForm)[]) {
    const v = d[k];
    out[k] = v === null || v === undefined ? "" : String(v);
  }
  return out;
}

export function fromForm(f: PropertyForm) {
  const num = (s: string) => {
    const n = Number(s.replace(/\s/g, "").replace(",", "."));
    return s.trim() && Number.isFinite(n) ? n : null;
  };
  return { ...f, priceEur: num(f.priceEur), sizeM2: num(f.sizeM2), yard: num(f.yard), built: num(f.built) };
}

/** The name a property goes by in the app: its address when there is one, else its title. */
export function nameOf(f: { address?: string; title?: string; rooms?: string; type?: string; neighbourhood?: string; city?: string }): string {
  return f.address?.trim() || titleOf(f);
}

export type PropertyStatus = "active" | "reduced" | "reserved" | "sold" | "rented";
export const STATUS_LABEL: Record<PropertyStatus, string> = { active: "В продажба", reduced: "Намалена цена", reserved: "Резервиран", sold: "Продаден", rented: "Отдаден" };
export interface LogEntry {
  at: string;
  kind: "status" | "banner" | "carousel" | "text" | "page" | "share" | "publish" | "photos";
  text: string;
}

export function titleOf(f: { title?: string; rooms?: string; type?: string; neighbourhood?: string; city?: string }): string {
  return f.title || [f.rooms, f.type, f.neighbourhood || f.city].filter(Boolean).join(", ") || "Имот без име";
}

export interface AgencyState {
  name: string;
  phone: string;
  brandColor: string;
  accentColor: string; // "" = no second colour
  font: BrandFont;
  style: VideoStyle; // colours of each part of the video; {} = automatic
  logoDataUrl: string | null;
  /** The agent's name, set by withAgent when the agency shows the agent's contact (then `phone` is theirs). */
  agent?: string;
}

/** Someone in the team, with the name and work phone from their Профил. */
export interface TeamPerson {
  userId: string;
  name: string | null;
  email: string;
  phone: string;
}

/**
 * The brand as the property's videos, banners and carousel show it: with the agency's choice „телефон на агента“
 * and an agent with a phone on the property, the agent's name and phone take the office's place.
 */
export function withAgent(brand: AgencyState, agent: TeamPerson | null | undefined): AgencyState {
  if (brand.style.contact !== "agent" || !agent?.phone.trim()) return brand;
  return { ...brand, phone: agent.phone.trim(), agent: (agent.name ?? "").trim() || undefined };
}

/** An agency saved on the server (a client), with its branding. */
export interface SavedAgency {
  id: string;
  name: string;
  phone: string;
  brandColor: string;
  accentColor: string;
  font: BrandFont;
  style?: VideoStyle;
  logo: string | null;
  createdAt: string;
}

export const BLANK_AGENCY: AgencyState = { name: "", phone: "", brandColor: "#1e5aa8", accentColor: "", font: "default", style: {}, logoDataUrl: null };
export const toAgencyState = (a: SavedAgency): AgencyState => ({
  name: a.name,
  phone: a.phone,
  brandColor: a.brandColor,
  accentColor: a.accentColor,
  font: a.font,
  style: a.style ?? {},
  logoDataUrl: a.logo,
});
export const agencyPayload = (a: AgencyState) => ({ name: a.name, phone: a.phone, brandColor: a.brandColor, accentColor: a.accentColor, font: a.font, style: a.style, ...(a.agent ? { agent: a.agent } : {}) });

/** A video as the API lists it. */
export interface VideoItem {
  id: string;
  propertyId: string | null;
  status: "uploading" | "queued" | "voice" | "rendering" | "done" | "error";
  createdAt: string;
  title: string;
  priceEur: number | null;
  durationSec: number | null;
  lang?: Lang;
  voice?: Voice;
  error: string | null;
  play: string | null;
  download: string | null;
  /** The 4:5 copy for the feed; null for videos made before it existed. */
  feed?: string | null;
  /** The square copy for listing sites, without contacts; null for videos made before it existed. */
  listing?: string | null;
}

/** A property in the list. */
export interface PropertySummary {
  id: string;
  /** Номер на имота, e.g. "МИ-1001" (null until migration 0008). */
  ref?: string | null;
  agencyId: string | null;
  data: Record<string, unknown>;
  photoCount: number;
  cover: string | null;
  videos: number;
  sourceUrl: string | null;
  updatedAt: string;
  photosRemovedAt: string | null;
}

export interface JobView {
  id: string;
  status: "uploading" | "queued" | "voice" | "rendering" | "done" | "error";
  error?: string;
  warnings: string[];
  durationSec?: number;
  videoUrl: string | null;
  downloadUrl?: string | null;
  feedUrl?: string | null;
  listingUrl?: string | null;
}

/** fetch() to our API with the session; throws NeedsCode when the person must sign in or enter the access code. */
export type Api = (url: string, init?: RequestInit) => Promise<Response>;
export class NeedsCode extends Error {}

export const statusText: Record<JobView["status"], string> = {
  uploading: "Подготвяме снимките…",
  queued: "Започваме…",
  voice: "Записваме гласа…",
  rendering: "Сглобяваме видеото… (обикновено 20–60 секунди)",
  done: "Готово",
  error: "Грешка",
};

export const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export const putJson = (body: unknown): RequestInit => ({ method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Downscale and re-encode on the device: smaller uploads on mobile data, EXIF rotation applied. */
export async function prepareImage(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", 0.88));
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [head, b64] = dataUrl.split(",");
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? "image/png";
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

/** Run `fn` over items, three at a time. */
export async function eachLimited<T>(items: T[], fn: (item: T, i: number) => Promise<void>, n = 3) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
}

/**
 * Upload photos to a property: signed URLs from the server, straight to Storage, then the new order is saved
 * (the existing photos first). Returns the property's photo names.
 */
export async function uploadPhotos(api: Api, propertyId: string, blobs: Blob[], existing: string[], onProgress?: (done: number) => void): Promise<string[]> {
  if (!blobs.length) return existing;
  const res = await api(`/api/properties/${propertyId}/photos`, json({ files: blobs.map((b) => ({ type: b.type || "image/jpeg", size: b.size })) }));
  const j = await res.json();
  if (!res.ok) throw new Error(j.error || "Снимките не бяха качени.");
  const uploads: { name: string; url: string; method: string; headers: Record<string, string> }[] = j.uploads;
  const ok: boolean[] = new Array(uploads.length).fill(false);
  let done = 0;
  await eachLimited(uploads, async (u, i) => {
    const r = await fetch(u.url, { method: u.method, headers: u.headers, body: blobs[i] }).catch(() => null);
    ok[i] = !!r?.ok;
    onProgress?.(++done);
  });
  const names = [...existing, ...uploads.filter((_, i) => ok[i]).map((u) => u.name)];
  const saved = await api(`/api/properties/${propertyId}`, putJson({ photos: names }));
  const sj = await saved.json();
  if (!saved.ok) throw new Error(sj.error || "Снимките не бяха запазени.");
  if (ok.includes(false)) throw new Error(`${ok.filter((x) => !x).length} снимки не бяха качени. Опитайте отново.`);
  return sj.property.photos as string[];
}

export const fmtDate = (iso: string) => new Date(iso).toLocaleString("bg-BG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("bg-BG", { day: "numeric", month: "short", year: "numeric" });

/** The plan's usage, from /api/workspace: "trial" = the 7 days to try, "month" = this month's, "none" = no plan. */
export interface PlanUsage {
  kind: "trial" | "month" | "none";
  free: boolean;
  used: number;
  limit: number;
  resetsAt: string | null;
  /** Extra properties bought and not used yet. */
  credits: number;
}

/** What the plan includes beyond the number of properties (lib/plans.ts featuresOf). */
export interface PlanFeatures {
  people: number;
  publish: boolean;
  agentContact: boolean;
  teamLeads: boolean;
}

/** No room left for a new property: the plan's month (or trial) is used and nothing bought is left. */
export const atLimit = (u: PlanUsage | null | undefined) => !!u && u.used >= u.limit && !(u.credits > 0);
/** The next new property will take one of the bought ones. */
export const onCredit = (u: PlanUsage | null | undefined) => !!u && u.used >= u.limit && u.credits > 0;

export const dayBg = (iso: string) => new Date(iso).toLocaleDateString("bg-BG", { day: "numeric", month: "long", timeZone: "Europe/Sofia" });

/** Why no new property can get a video now, and when it can. */
export function limitText(u: PlanUsage): string {
  if (u.kind === "none") return "Пробният период свърши. Изберете план или купете имот.";
  if (u.kind === "trial") return `Използвахте ${u.limit}-те имота от пробния период.`;
  const when = u.resetsAt ? ` Нови имоти по плана отново от ${dayBg(u.resetsAt)}.` : "";
  return `Използвахте имотите за този месец (${u.used} от ${u.limit}).${when}`;
}

/** One line for the sidebar and banners, e.g. "Този месец: 5 от 15 имота". */
export function usageLine(u: PlanUsage): string {
  const extra = u.credits > 0 ? ` + ${u.credits} купени` : "";
  if (u.kind === "none") return u.credits > 0 ? `Купени имоти: ${u.credits}` : "Без план";
  const n = Math.min(u.used, u.limit);
  const word = u.limit === 1 ? "имот" : "имота";
  return u.kind === "trial" ? `Пробен период: ${n} от ${u.limit} ${word}${extra}` : `Този месец: ${n} от ${u.limit} ${word}${extra}`;
}
