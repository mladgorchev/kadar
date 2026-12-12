import { writeFileAtomic } from "./store";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { isBrandFont, type BrandFont } from "./fonts";
import { parseStyle, type VideoStyle } from "./style";

/** Without accounts there is one shared workspace: no filter, as before accounts existed. */
const NO_ACCOUNTS = "local";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const scoped = (q: any, ws: string) => (ws === NO_ACCOUNTS ? q : q.eq("workspace_id", ws));

/**
 * Saved agencies, each with its branding, so videos for several clients can be made and found again.
 * Supabase table `agencies` (migration 0002), or data/agencies.json when running locally.
 * When accounts come, users join an agency; this stays the organisation record.
 */
export interface AgencyRecord {
  id: string;
  name: string;
  phone: string;
  brandColor: string;
  accentColor: string;
  font: BrandFont;
  style: VideoStyle; // colours of each part of the video; {} = automatic
  logo: string | null; // PNG/JPEG data URL
  createdAt: string;
}

export type AgencyFields = Omit<AgencyRecord, "id" | "createdAt">;

const HEX = /^#[0-9a-f]{6}$/i;
const MAX_LOGO = 1_500_000; // characters of data URL (~1.1 MB image); the browser resizes before saving

/** Clean untrusted input into agency fields. */
export function parseAgencyFields(v: unknown): AgencyFields {
  const o = (v ?? {}) as Record<string, unknown>;
  const s = (x: unknown, n: number) => (typeof x === "string" ? x.trim().slice(0, n) : "");
  const brand = s(o.brandColor, 7);
  const accent = s(o.accentColor, 7);
  const logo = typeof o.logo === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(o.logo) && o.logo.length <= MAX_LOGO ? o.logo : null;
  return {
    name: s(o.name, 60),
    phone: s(o.phone, 30),
    brandColor: HEX.test(brand) ? brand : "#1e5aa8",
    accentColor: HEX.test(accent) ? accent : "",
    font: isBrandFont(o.font) ? o.font : "default",
    style: parseStyle(o.style),
    logo,
  };
}

export const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

/** All calls are scoped to one workspace; another workspace's agencies are invisible. */
export interface AgencyStore {
  list(ws: string): Promise<AgencyRecord[]>;
  get(ws: string, id: string): Promise<AgencyRecord | null>;
  create(ws: string, f: AgencyFields): Promise<AgencyRecord>;
  update(ws: string, id: string, f: AgencyFields): Promise<AgencyRecord | null>;
  remove(ws: string, id: string): Promise<void>;
}

/** Turn a missing-table error into a clear instruction. */
function dbError(message: string): Error {
  if (/agencies|agency_id/.test(message) && /does not exist|schema cache|Could not find/i.test(message)) {
    return new Error("Таблицата за агенции липсва: пуснете supabase/migrations/0002_agencies.sql в Supabase (SQL Editor).");
  }
  return new Error(`Database: ${message}`);
}

interface Row {
  id: string;
  name: string;
  phone: string;
  brand_color: string;
  accent_color: string;
  font: string;
  style?: unknown; // migration 0005
  logo: string | null;
  created_at: string;
}

const fromRow = (r: Row): AgencyRecord => ({
  id: r.id,
  name: r.name,
  phone: r.phone,
  brandColor: r.brand_color,
  accentColor: r.accent_color,
  font: isBrandFont(r.font) ? r.font : "default",
  style: parseStyle(r.style),
  logo: r.logo,
  createdAt: r.created_at,
});

const toRow = (f: AgencyFields) => ({
  name: f.name,
  phone: f.phone,
  brand_color: f.brandColor,
  accent_color: f.accentColor,
  font: f.font,
  style: f.style,
  logo: f.logo,
});

/** Before migration 0005 there is no style column: save everything else rather than fail. */
const noStyleColumn = (m: string) => /style/.test(m) && /column|schema cache|Could not find/i.test(m);
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const withoutStyle = ({ style, ...rest }: ReturnType<typeof toRow>) => rest;

class SupabaseAgencies implements AgencyStore {
  constructor(private db: SupabaseClient) {}

  async list(ws: string) {
    const { data, error } = await scoped(this.db.from("agencies").select("*"), ws).order("created_at", { ascending: true });
    if (error) throw dbError(error.message);
    return (data as Row[]).map(fromRow);
  }

  async get(ws: string, id: string) {
    const { data, error } = await scoped(this.db.from("agencies").select("*"), ws).eq("id", id).maybeSingle();
    if (error) throw dbError(error.message);
    return data ? fromRow(data as Row) : null;
  }

  async create(ws: string, f: AgencyFields) {
    const owner = ws === NO_ACCOUNTS ? {} : { workspace_id: ws };
    let { data, error } = await this.db.from("agencies").insert({ ...toRow(f), ...owner } as Record<string, unknown>).select("*").single();
    if (error && noStyleColumn(error.message)) {
      ({ data, error } = await this.db.from("agencies").insert({ ...withoutStyle(toRow(f)), ...owner } as Record<string, unknown>).select("*").single());
    }
    if (error) throw dbError(error.message);
    return fromRow(data as Row);
  }

  async update(ws: string, id: string, f: AgencyFields) {
    const save = (row: Record<string, unknown>) =>
      scoped(this.db.from("agencies").update({ ...row, updated_at: new Date().toISOString() }), ws).eq("id", id).select("*").maybeSingle();
    let { data, error } = await save(toRow(f));
    if (error && noStyleColumn(error.message)) ({ data, error } = await save(withoutStyle(toRow(f))));
    if (error) throw dbError(error.message);
    return data ? fromRow(data as Row) : null;
  }

  async remove(ws: string, id: string) {
    const { error } = await scoped(this.db.from("agencies").delete(), ws).eq("id", id);
    if (error) throw dbError(error.message);
  }
}

const LOCAL_FILE = path.join(process.env.DATA_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "jobs"), "..", "agencies.json");

class LocalAgencies implements AgencyStore {
  private async read(): Promise<AgencyRecord[]> {
    try {
      return JSON.parse(await fs.readFile(LOCAL_FILE, "utf8"));
    } catch {
      return [];
    }
  }
  private async write(all: AgencyRecord[]) {
    await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
    await writeFileAtomic(LOCAL_FILE, JSON.stringify(all));
  }
  async list() {
    return this.read();
  }
  async get(_ws: string, id: string) {
    return (await this.read()).find((a) => a.id === id) ?? null;
  }
  async create(_ws: string, f: AgencyFields) {
    const all = await this.read();
    const rec: AgencyRecord = { ...f, id: randomUUID(), createdAt: new Date().toISOString() };
    await this.write([...all, rec]);
    return rec;
  }
  async update(_ws: string, id: string, f: AgencyFields) {
    const all = await this.read();
    const i = all.findIndex((a) => a.id === id);
    if (i < 0) return null;
    all[i] = { ...all[i], ...f };
    await this.write(all);
    return all[i];
  }
  async remove(_ws: string, id: string) {
    await this.write((await this.read()).filter((a) => a.id !== id));
  }
}

let agencies: AgencyStore | null = null;

export function getAgencies(): AgencyStore {
  if (agencies) return agencies;
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  agencies =
    url && key
      ? new SupabaseAgencies(createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }))
      : new LocalAgencies();
  return agencies;
}
