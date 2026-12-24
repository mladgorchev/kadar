import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { existsSync, promises as fs } from "fs";
import path from "path";
import type { Agency, Lang, Property, VoiceGender } from "./types";

/** The 4:5 copy of a finished video, for the Facebook and Instagram feed (cut in lib/render.ts). */
export const FEED_FILE = "video-4x5.mp4";
/** The square copy for listing sites, without contacts or labels (cut in lib/render.ts). */
export const LISTING_FILE = "video-obyava.mp4";

/**
 * Where jobs and files live.
 *  - Supabase (production / Vercel): a `jobs` table + a private Storage bucket. The browser uploads
 *    photos straight to Storage with signed URLs, so they never pass through Vercel's 4.5 MB body limit.
 *  - Local (no Supabase env): data/jobs/<id>/ on disk, for running on your own machine.
 */

export type JobStatus = "uploading" | "queued" | "voice" | "rendering" | "done" | "error";

export interface JobInput {
  property: Property;
  agency: Agency;
  script: string;
  lang: Lang;
  voice?: VoiceGender; // older jobs have none: female
  photos: string[]; // file names, in display order
  logo: string | null;
  showTag: boolean;
  agencyId?: string; // saved agency this video was made for
  workspaceId?: string; // workspace that owns the video
  propertyId?: string; // the property (имот) it was made from
  /** What the plan counts this video as (see lib/property-count.ts); older videos have none: their property. */
  countKey?: string;
  /** The property's photo files the video was made from, and their fingerprints (null: unreadable). */
  sourcePhotos?: string[];
  photoHashes?: (string | null)[];
  /** A free try from the website („Пробно видео“, lib/demo.ts): no workspace, and only its own page shows it. */
  demo?: boolean;
  /** „Видео интро“ (lib/intro.ts): the agent's own recording, copied into the inputs, and the name plate over it. */
  intro?: { file: string; name: string; agency: string };
}

export interface JobRow {
  id: string;
  status: JobStatus;
  created_at: string;
  updated_at: string;
  error: string | null;
  warnings: string[];
  duration_sec: number | null;
  voice_provider: string | null;
  input: JobInput;
  workspace_id?: string | null;
  property_id?: string | null;
}

export interface UploadTarget {
  name: string;
  url: string;
  method: "PUT";
  headers: Record<string, string>;
}

export interface Store {
  /** Save one input file from the server (the website's free try fetches the listing's photos itself). */
  putFile(id: string, name: string, data: Buffer, contentType: string): Promise<void>;
  kind: "supabase" | "local";
  createJob(id: string, input: JobInput): Promise<void>;
  getJob(id: string): Promise<JobRow | null>;
  updateJob(id: string, patch: Partial<Omit<JobRow, "id" | "created_at" | "input">>): Promise<void>;
  uploadTargets(id: string, files: { name: string; contentType: string }[]): Promise<UploadTarget[]>;
  listFiles(id: string): Promise<string[]>;
  download(id: string, name: string, dest: string): Promise<void>;
  /** Saves the finished video (video.mp4, or another name such as the 4:5 copy). */
  uploadVideo(id: string, file: string, name?: string): Promise<void>;
  /** Links to watch and download the video; `feed` downloads the 4:5 copy, null for videos made before it existed. */
  videoUrls(id: string): Promise<{ play: string; download: string; feed: string | null; listing: string | null }>;
  removeInputs(id: string, names: string[]): Promise<void>;
  /** Newest videos made for one saved agency. */
  listJobs(agencyId: string, limit: number): Promise<JobRow[]>;
  /**
   * Properties a workspace has made videos for (not counting failed ones), each with the time of its first video:
   * property ids (p:<id>), or title+price for older videos.
   */
  propertyKeys(workspaceId: string): Promise<Map<string, string>>;
  /** Newest videos of one property. */
  listByProperty(propertyId: string, limit: number): Promise<JobRow[]>;
  /** Newest videos of a workspace ("local" = all, without accounts). */
  listWorkspace(workspaceId: string, limit: number): Promise<JobRow[]>;
}

/** The plan key of a video: what it was counted as, else its property, or (videos from before properties) its title and price. */
export const jobKey = (r: { property_id?: string | null; input: JobInput }) => r.input?.countKey ?? (r.property_id ?? r.input.propertyId ? `p:${r.property_id ?? r.input.propertyId}` : propertyKey(r.input.property));

/** A job is visible only in its own workspace (jobs from before accounts belong to the local workspace). */
export function ownsJob(ctx: { userId: string | null; workspaceId: string }, job: JobRow): boolean {
  if (!ctx.userId) return true; // no accounts configured
  return job.workspace_id === ctx.workspaceId;
}

/** One key per property, so re-rendering the same listing isn't counted as a new video. */
export function propertyKey(p: Property): string {
  const t = (p.title || [p.type, p.neighbourhood, p.city].join(" ")).toLowerCase().replace(/\s+/g, " ").trim();
  return `${t}|${p.priceEur ?? ""}`;
}

const objectPath = (id: string, name: string) => `jobs/${id}/${name}`;

// ---------------- Supabase ----------------

class SupabaseStore implements Store {
  kind = "supabase" as const;
  private db: SupabaseClient;
  private bucket: string;

  constructor(url: string, key: string) {
    this.db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    this.bucket = process.env.SUPABASE_BUCKET || "kadar";
  }

  private files() {
    return this.db.storage.from(this.bucket);
  }

  async createJob(id: string, input: JobInput) {
    const { error } = await this.db.from("jobs").insert({
      id,
      status: "uploading",
      input,
      warnings: [],
      ...(input.agencyId ? { agency_id: input.agencyId } : {}),
      ...(input.workspaceId ? { workspace_id: input.workspaceId } : {}),
      ...(input.propertyId ? { property_id: input.propertyId } : {}),
    });
    if (error) throw new Error(`Database: ${error.message}`);
  }

  async getJob(id: string) {
    const { data, error } = await this.db.from("jobs").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(`Database: ${error.message}`);
    return (data as JobRow) ?? null;
  }

  async updateJob(id: string, patch: Partial<JobRow>) {
    const { error } = await this.db.from("jobs").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) throw new Error(`Database: ${error.message}`);
  }

  async uploadTargets(id: string, files: { name: string; contentType: string }[]) {
    return Promise.all(
      files.map(async (f) => {
        const { data, error } = await this.files().createSignedUploadUrl(objectPath(id, f.name));
        if (error || !data) throw new Error(`Storage: ${error?.message ?? "no upload URL"}`);
        // Same request supabase-js makes in uploadToSignedUrl for a raw body.
        return {
          name: f.name,
          url: data.signedUrl,
          method: "PUT" as const,
          headers: { "content-type": f.contentType, "x-upsert": "false", "cache-control": "max-age=3600" },
        };
      }),
    );
  }

  async putFile(id: string, name: string, data: Buffer, contentType: string) {
    const { error } = await this.files().upload(objectPath(id, name), data, { contentType, upsert: true });
    if (error) throw new Error(`Storage: could not save ${name}: ${error.message}`);
  }

  async listFiles(id: string) {
    const { data, error } = await this.files().list(`jobs/${id}`, { limit: 100 });
    if (error) throw new Error(`Storage: ${error.message}`);
    return (data ?? []).map((f) => f.name);
  }

  async download(id: string, name: string, dest: string) {
    const { data, error } = await this.files().download(objectPath(id, name));
    if (error || !data) throw new Error(`Storage: could not download ${name}: ${error?.message}`);
    await fs.writeFile(dest, Buffer.from(await data.arrayBuffer()));
  }

  async uploadVideo(id: string, file: string, name = "video.mp4") {
    const buf = await fs.readFile(file);
    const { error } = await this.files().upload(objectPath(id, name), buf, { contentType: "video/mp4", upsert: true });
    if (error) throw new Error(`Storage: could not save the video: ${error.message}`);
  }

  async videoUrls(id: string) {
    const p = objectPath(id, "video.mp4");
    const week = 7 * 24 * 3600;
    const [play, dl, feed, listing] = await Promise.all([
      this.files().createSignedUrl(p, week),
      this.files().createSignedUrl(p, week, { download: `video-${id.slice(0, 8)}.mp4` }),
      // Older videos have no 4:5 copy: then there's an error here, and no link.
      this.files().createSignedUrl(objectPath(id, FEED_FILE), week, { download: `video-${id.slice(0, 8)}-4x5.mp4` }),
      this.files().createSignedUrl(objectPath(id, LISTING_FILE), week, { download: `video-${id.slice(0, 8)}-obyava.mp4` }),
    ]);
    if (play.error || dl.error) throw new Error(`Storage: ${(play.error ?? dl.error)!.message}`);
    return { play: play.data.signedUrl, download: dl.data.signedUrl, feed: feed.error ? null : feed.data.signedUrl, listing: listing.error ? null : listing.data.signedUrl };
  }

  async removeInputs(id: string, names: string[]) {
    if (names.length) await this.files().remove(names.map((n) => objectPath(id, n)));
  }

  async listJobs(agencyId: string, limit: number) {
    const { data, error } = await this.db.from("jobs").select("*").eq("agency_id", agencyId).order("created_at", { ascending: false }).limit(limit);
    if (error) throw new Error(`Database: ${error.message}`);
    return data as JobRow[];
  }

  async propertyKeys(workspaceId: string) {
    const { data, error } = await this.db
      .from("jobs")
      .select("input, property_id, created_at")
      .eq("workspace_id", workspaceId)
      .neq("status", "error")
      .order("created_at", { ascending: true })
      .limit(10000);
    if (error) throw new Error(`Database: ${error.message}`);
    const firsts = new Map<string, string>();
    for (const r of data as { input: JobInput; property_id: string | null; created_at: string }[]) {
      const k = jobKey(r);
      if (!firsts.has(k)) firsts.set(k, r.created_at);
    }
    return firsts;
  }

  async listByProperty(propertyId: string, limit: number) {
    const { data, error } = await this.db.from("jobs").select("*").eq("property_id", propertyId).order("created_at", { ascending: false }).limit(limit);
    if (error) throw new Error(`Database: ${error.message}`);
    return data as JobRow[];
  }

  async listWorkspace(workspaceId: string, limit: number) {
    let q = this.db.from("jobs").select("*");
    if (workspaceId !== "local") q = q.eq("workspace_id", workspaceId);
    const { data, error } = await q.order("created_at", { ascending: false }).limit(limit);
    if (error) throw new Error(`Database: ${error.message}`);
    return data as JobRow[];
  }
}

// ---------------- Local disk ----------------

const LOCAL_DIR = process.env.DATA_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "jobs");

export function localJobDir(id: string): string {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("bad job id");
  return path.join(LOCAL_DIR, id);
}

/** Write a whole file at once (temp file, then rename), so a reader never sees it half-written. */
export async function writeFileAtomic(file: string, data: string) {
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await fs.writeFile(tmp, data);
  await fs.rename(tmp, file);
}

class LocalStore implements Store {
  kind = "local" as const;
  private rowFile = (id: string) => path.join(localJobDir(id), "job.json");

  async createJob(id: string, input: JobInput) {
    await fs.mkdir(localJobDir(id), { recursive: true });
    const now = new Date().toISOString();
    const row: JobRow = { id, status: "uploading", created_at: now, updated_at: now, error: null, warnings: [], duration_sec: null, voice_provider: null, input };
    await writeFileAtomic(this.rowFile(id), JSON.stringify(row));
  }

  async getJob(id: string) {
    try {
      return JSON.parse(await fs.readFile(this.rowFile(id), "utf8")) as JobRow;
    } catch {
      return null;
    }
  }

  async updateJob(id: string, patch: Partial<JobRow>) {
    const row = await this.getJob(id);
    if (!row) throw new Error("job not found");
    await writeFileAtomic(this.rowFile(id), JSON.stringify({ ...row, ...patch, updated_at: new Date().toISOString() }));
  }

  async uploadTargets(id: string, files: { name: string; contentType: string }[]) {
    return files.map((f) => ({
      name: f.name,
      url: `/api/local-upload/${id}/${f.name}`,
      method: "PUT" as const,
      headers: { "content-type": f.contentType },
    }));
  }

  async putFile(id: string, name: string, data: Buffer) {
    await fs.mkdir(path.join(localJobDir(id), "in"), { recursive: true });
    await fs.writeFile(path.join(localJobDir(id), "in", name), data);
  }

  async listFiles(id: string) {
    return fs.readdir(path.join(localJobDir(id), "in")).catch(() => []);
  }

  async download(id: string, name: string, dest: string) {
    await fs.copyFile(path.join(localJobDir(id), "in", name), dest);
  }

  async uploadVideo(id: string, file: string, name = "video.mp4") {
    // Literal names only: a variable in the path makes the build trace the whole project into the server bundle.
    const dest =
      name === FEED_FILE ? path.join(localJobDir(id), "video-4x5.mp4")
      : name === LISTING_FILE ? path.join(localJobDir(id), "video-obyava.mp4")
      : path.join(localJobDir(id), "video.mp4");
    await fs.copyFile(file, dest);
  }

  async videoUrls(id: string) {
    const feed = existsSync(path.join(localJobDir(id), "video-4x5.mp4")) ? `/api/jobs/${id}/video?download=1&format=feed` : null;
    const listing = existsSync(path.join(localJobDir(id), "video-obyava.mp4")) ? `/api/jobs/${id}/video?download=1&format=listing` : null;
    return { play: `/api/jobs/${id}/video`, download: `/api/jobs/${id}/video?download=1`, feed, listing };
  }

  async removeInputs(id: string) {
    await fs.rm(path.join(localJobDir(id), "in"), { recursive: true, force: true });
  }

  async listJobs(agencyId: string, limit: number) {
    const ids = await fs.readdir(LOCAL_DIR).catch(() => [] as string[]);
    const rows = await Promise.all(ids.filter((i) => /^[0-9a-f-]{36}$/.test(i)).map((i) => this.getJob(i)));
    return rows
      .filter((r): r is JobRow => !!r && r.input.agencyId === agencyId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit);
  }

  async propertyKeys() {
    return new Map<string, string>(); // local runs have no plan limits
  }

  private async all() {
    const ids = await fs.readdir(LOCAL_DIR).catch(() => [] as string[]);
    const rows = await Promise.all(ids.filter((i) => /^[0-9a-f-]{36}$/.test(i)).map((i) => this.getJob(i)));
    return rows.filter((r): r is JobRow => !!r).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async listByProperty(propertyId: string, limit: number) {
    return (await this.all()).filter((r) => r.input.propertyId === propertyId).slice(0, limit);
  }

  async listWorkspace(_ws: string, limit: number) {
    return (await this.all()).slice(0, limit);
  }
}

let store: Store | null = null;

export function getStore(): Store {
  if (store) return store;
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) store = new SupabaseStore(url, key);
  else if (process.env.VERCEL) throw new Error("Supabase is not configured: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel.");
  else store = new LocalStore();
  return store;
}
