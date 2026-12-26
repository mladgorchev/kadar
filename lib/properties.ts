import { writeFileAtomic } from "./store";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import type { Lang, Property, VoiceGender } from "./types";
import { parseLang, parseProperty, parseVoice } from "./validate";
import { FURNITURE } from "./alo";

/**
 * Properties (имоти): the main record. Details and photos are entered once, then any number of videos
 * (later floor plans) are made from them. Supabase table `properties` (migration 0004) with photos in
 * Storage under properties/<id>/, or data/properties/ when running locally.
 * Photos are removed 90 days after the property was last edited or used (see /api/cron/cleanup).
 */

/** Where a property is in its life: on sale, cheaper, reserved, sold or let. */
export type PropertyStatus = "active" | "reduced" | "reserved" | "sold" | "rented";
export const STATUSES: PropertyStatus[] = ["active", "reduced", "reserved", "sold", "rented"];

/** One line of a property's history, kept on the server (status changes, banners and other things made). */
export interface LogEntry {
  at: string;
  kind: "status" | "banner" | "carousel" | "text" | "page" | "share" | "publish" | "photos";
  text: string;
}
export const MAX_LOG = 100;

/** Details plus the last voice settings, so the next video starts where the last one left off. */
export interface PropertyData extends Property {
  script: string;
  lang: Lang;
  voice: VoiceGender;
  /** The street address, for the agency only: never on the public page, the video, banners or AI texts. */
  address: string;
  status: PropertyStatus;
  /** The price before the last reduction, for „Намалена цена“; null when there was none. */
  oldPrice: number | null;
  log: LogEntry[];
  /** The texts written for each channel, kept so they aren't written again on every visit. */
  texts: Partial<Record<"facebook" | "instagram" | "tiktok" | "portal", string>>;
  /** Posts published through „Публикувай“ (newest last), kept by the server. */
  posts: PublishedPost[];
  /**
   * When a banner or carousel counted the property toward the plan (a video counts it through its job). Same rules
   * as videos: the key, and the photos' fingerprints that decide when mostly new photos count again. Server-kept.
   */
  counted: CountMark[];
  /** Improved photos („Подобри снимките“): the improved photo's name → the original's, kept for „Върни оригинала“. */
  originals: Record<string, string>;
  /** The team member handling the property (user id), whose name and phone show when the agency picks „на агента“. */
  agentId: string;
  /** Продажба or наем; "" = not said (taken as a sale, unless the words say „под наем“). */
  deal: "sale" | "rent" | "";
  /** The district town (област), for listing sites such as alo.bg; "" = the city when it is a district town. */
  region: string;
  /** Обзавеждане: Обзаведен, Частично обзаведен, Необзаведен or "". */
  furniture: string;
  /** Двор in м² (houses); null = not said. */
  yard: number | null;
  /** Година на строителство; null = not said. */
  built: number | null;
}


export interface CountMark {
  key: string;
  at: string;
  photoHashes: string[];
}

export interface PublishedPost {
  id: string;
  /** What was posted: the video, a banner or a carousel. */
  kind: "video" | "banner" | "carousel";
  /** The connected account it went to (needed to delete it from Facebook). */
  accountId?: string | null;
  /** Gone from the network: deleted from Ogledom ("deleted" status), by hand on the network, or taken down. */
  removedAt?: string | null;
  /** Last time a published post was checked for having been removed by hand. */
  checkedAt?: string | null;
  platform: "facebook" | "instagram" | "tiktok";
  account: string;
  at: string;
  scheduledFor: string | null;
  status: string;
  url: string | null;
  error: string | null;
}
export const MAX_POSTS = 60;

export interface PropertyRecord {
  id: string;
  agencyId: string | null;
  data: PropertyData;
  photos: string[]; // file names, cover first
  sourceUrl: string | null;
  createdAt: string;
  updatedAt: string;
  activeAt: string;
  photosRemovedAt: string | null;
  /** The property's number (номер на имота), e.g. "МИ-1001": given when it is made, or typed by the agent. */
  ref: string | null;
}

export interface PropertyPatch {
  ref?: string;
  agencyId?: string | null;
  data?: PropertyData;
  photos?: string[];
}

export interface UploadTarget {
  name: string;
  url: string;
  method: "PUT";
  headers: Record<string, string>;
}

export const MAX_PROPERTY_PHOTOS = 30;
export const PHOTO_NAME = /^p_[0-9a-f]{12}\.(jpg|png|webp)$/;
/** A banner or carousel slide uploaded for publishing, kept under properties/<id>/posts/. */
export const MEDIA_NAME = /^m_[0-9a-f]{12}\.jpg$/;
const NO_ACCOUNTS = "local";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const scoped = (q: any, ws: string) => (ws === NO_ACCOUNTS ? q : q.eq("workspace_id", ws));

/** Clean untrusted details and voice settings. */
export function parsePropertyData(v: unknown): PropertyData {
  const o = (v ?? {}) as Record<string, unknown>;
  return {
    ...parseProperty(o),
    script: typeof o.script === "string" ? o.script.slice(0, 1200) : "",
    lang: parseLang(o.lang),
    voice: parseVoice(o.voice),
    address: typeof o.address === "string" ? o.address.replace(/\s+/g, " ").trim().slice(0, 160) : "",
    agentId: typeof o.agentId === "string" && /^[0-9a-f-]{36}$/.test(o.agentId) ? o.agentId : "",
    status: STATUSES.includes(o.status as PropertyStatus) ? (o.status as PropertyStatus) : "active",
    deal: o.deal === "sale" || o.deal === "rent" ? o.deal : "",
    region: typeof o.region === "string" ? o.region.trim().slice(0, 40) : "",
    furniture: typeof o.furniture === "string" && FURNITURE.includes(o.furniture) ? o.furniture : "",
    yard: typeof o.yard === "number" && Number.isFinite(o.yard) && o.yard >= 0 && o.yard <= 100000 ? Math.round(o.yard) : null,
    built: typeof o.built === "number" && Number.isInteger(o.built) && o.built >= 1800 && o.built <= 2050 ? o.built : null,
    oldPrice: typeof o.oldPrice === "number" && Number.isFinite(o.oldPrice) && o.oldPrice > 0 ? o.oldPrice : null,
    texts: parseTexts(o.texts),
    posts: Array.isArray(o.posts) ? (o.posts as unknown[]).map(parsePost).filter((p): p is PublishedPost => !!p).slice(-MAX_POSTS) : [],
    originals: Object.fromEntries(
      Object.entries((o.originals ?? {}) as Record<string, unknown>)
        .filter(([k, v]) => PHOTO_NAME.test(k) && typeof v === "string" && PHOTO_NAME.test(v))
        .slice(0, 60),
    ) as Record<string, string>,
    counted: Array.isArray(o.counted)
      ? (o.counted as unknown[])
          .map((v) => (v ?? {}) as Record<string, unknown>)
          .filter((m) => typeof m.key === "string" && typeof m.at === "string")
          .map((m) => ({
            key: m.key as string,
            at: m.at as string,
            photoHashes: Array.isArray(m.photoHashes) ? (m.photoHashes as unknown[]).filter((h): h is string => typeof h === "string").slice(0, 60) : [],
          }))
          .slice(-50)
      : [],
    log: Array.isArray(o.log) ? (o.log as unknown[]).map(parseLog).filter((e): e is LogEntry => !!e).slice(-MAX_LOG) : [],
  };
}

function parsePost(v: unknown): PublishedPost | null {
  const o = (v ?? {}) as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : null);
  if (!s("id") || !["facebook", "instagram", "tiktok"].includes(s("platform") ?? "") || !s("at")) return null;
  return {
    id: s("id")!,
    kind: (["video", "banner", "carousel"].includes(s("kind") ?? "") ? s("kind") : "video") as PublishedPost["kind"],
    platform: s("platform") as PublishedPost["platform"],
    account: (s("account") ?? "").slice(0, 120),
    at: s("at")!,
    scheduledFor: s("scheduledFor"),
    status: (s("status") ?? "publishing").slice(0, 30),
    url: s("url"),
    error: s("error")?.slice(0, 300) ?? null,
    accountId: s("accountId"),
    removedAt: s("removedAt"),
    checkedAt: s("checkedAt"),
  };
}

function parseTexts(v: unknown): PropertyData["texts"] {
  const o = (v ?? {}) as Record<string, unknown>;
  const out: PropertyData["texts"] = {};
  for (const k of ["facebook", "instagram", "tiktok", "portal"] as const) if (typeof o[k] === "string" && o[k]) out[k] = (o[k] as string).slice(0, 4000);
  return out;
}

const LOG_KINDS: LogEntry["kind"][] = ["status", "banner", "carousel", "text", "page", "share", "publish", "photos"];
function parseLog(v: unknown): LogEntry | null {
  const o = (v ?? {}) as Record<string, unknown>;
  if (typeof o.at !== "string" || !LOG_KINDS.includes(o.kind as LogEntry["kind"]) || typeof o.text !== "string") return null;
  return { at: o.at, kind: o.kind as LogEntry["kind"], text: o.text.slice(0, 200) };
}

/** The property with one more line in its history (the oldest drop off after MAX_LOG). */
export function withLog(d: PropertyData, kind: LogEntry["kind"], text: string): PropertyData {
  return { ...d, log: [...d.log, { at: new Date().toISOString(), kind, text: text.slice(0, 200) }].slice(-MAX_LOG) };
}

export function propertyTitle(p: Property): string {
  return p.title || [p.rooms, p.type, p.neighbourhood || p.city].filter(Boolean).join(", ") || "Имот без име";
}

export interface PropertyStore {
  kind: "supabase" | "local";
  list(ws: string): Promise<PropertyRecord[]>;
  get(ws: string, id: string): Promise<PropertyRecord | null>;
  create(ws: string, f: { agencyId: string | null; data: PropertyData; sourceUrl: string | null }): Promise<PropertyRecord>;
  update(ws: string, id: string, patch: PropertyPatch): Promise<PropertyRecord | null>;
  /** A video was made: keep its photos another 90 days. */
  touch(id: string): Promise<void>;
  remove(ws: string, id: string): Promise<void>;
  uploadTargets(id: string, files: { name: string; contentType: string }[]): Promise<UploadTarget[]>;
  listFiles(id: string): Promise<string[]>;
  photoUrls(id: string, names: string[]): Promise<Record<string, string>>;
  removeFiles(id: string, names: string[]): Promise<void>;
  /** Upload links for banners and carousel slides that are about to be published. */
  mediaTargets(id: string, names: string[]): Promise<UploadTarget[]>;
  /** Links the posting service can download them from, valid for `seconds`. */
  mediaUrls(id: string, names: string[], seconds: number): Promise<string[]>;
  /** One photo's bytes (for its fingerprint). */
  readPhoto(id: string, name: string): Promise<Buffer>;
  /** Copy photos into a video job's folder (inside Storage), named photo_00.jpg, photo_01.jpg, … */
  copyToJob(id: string, names: string[], jobId: string): Promise<string[]>;
  /** Properties (any workspace) with photos that nobody has touched since `before`. */
  idle(before: Date, limit: number): Promise<{ id: string; photos: string[] }[]>;
  markPhotosRemoved(id: string): Promise<void>;
}

function dbError(message: string): Error {
  if (/properties_ws_ref_idx|duplicate key/.test(message)) return new Error("Този номер вече е на друг имот.");
  if (/properties|property_id/.test(message) && /does not exist|schema cache|Could not find/i.test(message)) {
    return new Error("Таблицата за имоти липсва: пуснете supabase/migrations/0004_properties.sql в Supabase (SQL Editor).");
  }
  return new Error(`Database: ${message}`);
}

interface Row {
  id: string;
  agency_id: string | null;
  data: unknown;
  photos: unknown;
  source_url: string | null;
  created_at: string;
  updated_at: string;
  active_at: string;
  photos_removed_at: string | null;
  ref?: string | null;
}

const fromRow = (r: Row): PropertyRecord => ({
  id: r.id,
  agencyId: r.agency_id,
  data: parsePropertyData(r.data),
  photos: Array.isArray(r.photos) ? (r.photos as unknown[]).filter((n): n is string => typeof n === "string") : [],
  sourceUrl: r.source_url,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  activeAt: r.active_at,
  photosRemovedAt: r.photos_removed_at,
  ref: r.ref ?? null,
});

/** What a typed-in property number may contain. */
export const REF_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._\/#-]{0,29}$/u;

const folder = (id: string) => `properties/${id}`;
const ext = (name: string) => name.split(".").pop() || "jpg";

class SupabaseProperties implements PropertyStore {
  kind = "supabase" as const;
  constructor(
    private db: SupabaseClient,
    private bucket: string,
  ) {}
  private files() {
    return this.db.storage.from(this.bucket);
  }

  async list(ws: string) {
    const { data, error } = await scoped(this.db.from("properties").select("*"), ws).order("updated_at", { ascending: false }).limit(500);
    if (error) throw dbError(error.message);
    return (data as Row[]).map(fromRow);
  }

  async get(ws: string, id: string) {
    const { data, error } = await scoped(this.db.from("properties").select("*"), ws).eq("id", id).maybeSingle();
    if (error) throw dbError(error.message);
    return data ? fromRow(data as Row) : null;
  }

  async create(ws: string, f: { agencyId: string | null; data: PropertyData; sourceUrl: string | null }) {
    const row = { agency_id: f.agencyId, data: f.data, source_url: f.sourceUrl, ...(ws === NO_ACCOUNTS ? {} : { workspace_id: ws }) };
    const { data, error } = await this.db.from("properties").insert(row).select("*").single();
    if (error) throw dbError(error.message);
    return fromRow(data as Row);
  }

  async update(ws: string, id: string, p: PropertyPatch) {
    const now = new Date().toISOString();
    const row: Record<string, unknown> = { updated_at: now, active_at: now };
    if (p.agencyId !== undefined) row.agency_id = p.agencyId;
    if (p.data) row.data = p.data;
    if (p.ref !== undefined) row.ref = p.ref;
    if (p.photos) {
      row.photos = p.photos;
      if (p.photos.length) row.photos_removed_at = null;
    }
    const { data, error } = await scoped(this.db.from("properties").update(row), ws).eq("id", id).select("*").maybeSingle();
    if (error) throw dbError(error.message);
    return data ? fromRow(data as Row) : null;
  }

  async touch(id: string) {
    await this.db.from("properties").update({ active_at: new Date().toISOString() }).eq("id", id);
  }

  async remove(ws: string, id: string) {
    const rec = await this.get(ws, id);
    if (!rec) return;
    const names = await this.listFiles(id).catch(() => rec.photos);
    await this.removeFiles(id, names).catch(() => {});
    const media = await this.files().list(`${folder(id)}/posts`, { limit: 1000 }).catch(() => ({ data: [] }));
    const posted = (media.data ?? []).map((f) => `${folder(id)}/posts/${f.name}`);
    if (posted.length) await this.files().remove(posted).catch(() => {});
    const { error } = await scoped(this.db.from("properties").delete(), ws).eq("id", id);
    if (error) throw dbError(error.message);
  }

  async uploadTargets(id: string, files: { name: string; contentType: string }[]) {
    return Promise.all(
      files.map(async (f) => {
        const { data, error } = await this.files().createSignedUploadUrl(`${folder(id)}/${f.name}`);
        if (error || !data) throw new Error(`Storage: ${error?.message ?? "no upload URL"}`);
        return { name: f.name, url: data.signedUrl, method: "PUT" as const, headers: { "content-type": f.contentType, "x-upsert": "false", "cache-control": "max-age=3600" } };
      }),
    );
  }

  async mediaTargets(id: string, names: string[]) {
    return Promise.all(
      names.map(async (n) => {
        const { data, error } = await this.files().createSignedUploadUrl(`${folder(id)}/posts/${n}`);
        if (error || !data) throw new Error(`Storage: ${error?.message ?? "no upload URL"}`);
        return { name: n, url: data.signedUrl, method: "PUT" as const, headers: { "content-type": "image/jpeg", "x-upsert": "false" } };
      }),
    );
  }

  async mediaUrls(id: string, names: string[], seconds: number) {
    const { data, error } = await this.files().createSignedUrls(names.map((n) => `${folder(id)}/posts/${n}`), seconds);
    if (error) throw new Error(`Storage: ${error.message}`);
    return names.map((n, i) => {
      const u = data?.[i]?.signedUrl;
      if (!u) throw new Error("Изображението за публикуване не беше качено. Опитайте отново.");
      return u;
    });
  }

  async listFiles(id: string) {
    const { data, error } = await this.files().list(folder(id), { limit: 200 });
    if (error) throw new Error(`Storage: ${error.message}`);
    return (data ?? []).map((f) => f.name).filter((n) => PHOTO_NAME.test(n));
  }

  async photoUrls(id: string, names: string[]) {
    if (!names.length) return {};
    const { data, error } = await this.files().createSignedUrls(names.map((n) => `${folder(id)}/${n}`), 3600);
    if (error) throw new Error(`Storage: ${error.message}`);
    const out: Record<string, string> = {};
    (data ?? []).forEach((d, i) => {
      if (d.signedUrl) out[names[i]] = d.signedUrl;
    });
    return out;
  }

  async removeFiles(id: string, names: string[]) {
    if (names.length) await this.files().remove(names.map((n) => `${folder(id)}/${n}`));
  }

  async readPhoto(id: string, name: string) {
    const { data, error } = await this.files().download(`${folder(id)}/${name}`);
    if (error || !data) throw new Error(`Storage: ${error?.message ?? "photo not found"}`);
    return Buffer.from(await data.arrayBuffer());
  }

  async copyToJob(id: string, names: string[], jobId: string) {
    const out: string[] = [];
    for (const [i, n] of names.entries()) {
      const to = `photo_${String(i).padStart(2, "0")}.${ext(n)}`;
      const { error } = await this.files().copy(`${folder(id)}/${n}`, `jobs/${jobId}/${to}`);
      if (error) throw new Error(`Storage: снимка ${i + 1} не беше намерена (${error.message})`);
      out.push(to);
    }
    return out;
  }

  async idle(before: Date, limit: number) {
    // Photos of a published page stay while it's published (migration 0007; before it, every property counts).
    const query = (published: boolean) => {
      const q = this.db.from("properties").select("id, photos").lt("active_at", before.toISOString()).neq("photos", "[]");
      return (published ? q.eq("page_on", false) : q).limit(limit);
    };
    let { data, error } = await query(true);
    if (error && /page_on/.test(error.message)) ({ data, error } = await query(false));
    if (error || !data) throw dbError(error?.message ?? "no data");
    return (data as { id: string; photos: unknown }[]).map((r) => ({ id: r.id, photos: Array.isArray(r.photos) ? (r.photos as string[]) : [] }));
  }

  async markPhotosRemoved(id: string) {
    const { error } = await this.db.from("properties").update({ photos: [], photos_removed_at: new Date().toISOString() }).eq("id", id);
    if (error) throw dbError(error.message);
  }
}

// ---------------- Local disk ----------------

const LOCAL_ROOT = path.join(process.env.DATA_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "jobs"), "..");
const LOCAL_FILE = path.join(LOCAL_ROOT, "properties.json");
export function localPropertyDir(id: string): string {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("bad property id");
  return path.join(LOCAL_ROOT, "properties", id);
}

class LocalProperties implements PropertyStore {
  kind = "local" as const;
  private async read(): Promise<PropertyRecord[]> {
    try {
      return JSON.parse(await fs.readFile(LOCAL_FILE, "utf8"));
    } catch {
      return [];
    }
  }
  private async write(all: PropertyRecord[]) {
    await fs.mkdir(LOCAL_ROOT, { recursive: true });
    await writeFileAtomic(LOCAL_FILE, JSON.stringify(all));
  }
  async list() {
    return (await this.read()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  async get(_ws: string, id: string) {
    return (await this.read()).find((p) => p.id === id) ?? null;
  }
  async create(_ws: string, f: { agencyId: string | null; data: PropertyData; sourceUrl: string | null }) {
    const now = new Date().toISOString();
    const all = await this.read();
    const rec: PropertyRecord = {
      id: randomUUID(),
      agencyId: f.agencyId,
      data: f.data,
      photos: [],
      sourceUrl: f.sourceUrl,
      createdAt: now,
      updatedAt: now,
      activeAt: now,
      photosRemovedAt: null,
      ref: String(1001 + all.length),
    };
    await this.write([...all, rec]);
    return rec;
  }
  async update(_ws: string, id: string, p: PropertyPatch) {
    const all = await this.read();
    const i = all.findIndex((x) => x.id === id);
    if (i < 0) return null;
    const now = new Date().toISOString();
    all[i] = {
      ...all[i],
      ...(p.agencyId !== undefined ? { agencyId: p.agencyId } : {}),
      ...(p.data ? { data: p.data } : {}),
      ...(p.ref !== undefined ? { ref: p.ref } : {}),
      ...(p.photos ? { photos: p.photos, photosRemovedAt: p.photos.length ? null : all[i].photosRemovedAt } : {}),
      updatedAt: now,
      activeAt: now,
    };
    await this.write(all);
    return all[i];
  }
  async touch(id: string) {
    const all = await this.read();
    const p = all.find((x) => x.id === id);
    if (p) {
      p.activeAt = new Date().toISOString();
      await this.write(all);
    }
  }
  async remove(_ws: string, id: string) {
    await fs.rm(localPropertyDir(id), { recursive: true, force: true });
    await this.write((await this.read()).filter((p) => p.id !== id));
  }
  async uploadTargets(id: string, files: { name: string; contentType: string }[]) {
    return files.map((f) => ({ name: f.name, url: `/api/local-upload/property/${id}/${f.name}`, method: "PUT" as const, headers: { "content-type": f.contentType } }));
  }
  async mediaTargets(): Promise<UploadTarget[]> {
    throw new Error("Публикуването на банери и карусели иска облачното хранилище (Supabase).");
  }
  async mediaUrls(): Promise<string[]> {
    throw new Error("Публикуването на банери и карусели иска облачното хранилище (Supabase).");
  }
  async listFiles(id: string) {
    return (await fs.readdir(localPropertyDir(id)).catch(() => [] as string[])).filter((n) => PHOTO_NAME.test(n));
  }
  async photoUrls(id: string, names: string[]) {
    return Object.fromEntries(names.map((n) => [n, `/api/local-upload/property/${id}/${n}`]));
  }
  async removeFiles(id: string, names: string[]) {
    await Promise.all(names.map((n) => fs.rm(path.join(localPropertyDir(id), n), { force: true })));
  }
  async readPhoto(id: string, name: string) {
    if (!PHOTO_NAME.test(name)) throw new Error("bad photo name");
    return fs.readFile(path.join(localPropertyDir(id), name));
  }
  async copyToJob(id: string, names: string[], jobId: string) {
    const { localJobDir } = await import("./store");
    const dir = path.join(localJobDir(jobId), "in");
    await fs.mkdir(dir, { recursive: true });
    const out: string[] = [];
    for (const [i, n] of names.entries()) {
      const to = `photo_${String(i).padStart(2, "0")}.${ext(n)}`;
      await fs.copyFile(path.join(localPropertyDir(id), n), path.join(dir, to));
      out.push(to);
    }
    return out;
  }
  async idle(before: Date, limit: number) {
    return (await this.read()).filter((p) => p.photos.length && p.activeAt < before.toISOString()).slice(0, limit).map((p) => ({ id: p.id, photos: p.photos }));
  }
  async markPhotosRemoved(id: string) {
    const all = await this.read();
    const p = all.find((x) => x.id === id);
    if (p) {
      p.photos = [];
      p.photosRemovedAt = new Date().toISOString();
      await this.write(all);
    }
  }
}

let store: PropertyStore | null = null;

export function getProperties(): PropertyStore {
  if (store) return store;
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  store =
    url && key
      ? new SupabaseProperties(createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }), process.env.SUPABASE_BUCKET || "kadar")
      : new LocalProperties();
  return store;
}
