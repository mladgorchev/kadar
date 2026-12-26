import { createHmac, timingSafeEqual } from "crypto";
import { personPhone } from "./auth";
import { aloAd, aloPlan, parseAloState, type AloFields, type AloPlan, type AloState } from "./alo";
import { featuresOf, type Plan } from "./plans";
import { parsePropertyData, type PropertyStatus } from "./properties";
import { SITE } from "./seo";
import { getAdmin } from "./supabase-admin";

/**
 * Storage and the feed for alo.bg (see lib/alo.ts). The choice lives in properties.alo (migration 0012); the feed
 * (/api/alo/<agency>/<token>) lists the agency's marked properties that are still on offer, in alo.bg's format.
 */

/** The secret part of an agency's feed address: it can't be guessed from the agency's id. */
export function feedToken(agencyId: string): string {
  const secret = process.env.FEED_SECRET || process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "local-feed-secret";
  return createHmac("sha256", secret).update(`alo:${agencyId}`).digest("base64url").slice(0, 32);
}

export const feedPath = (agencyId: string) => `/api/alo/${agencyId}/${feedToken(agencyId)}`;

const db = () => {
  const a = getAdmin();
  if (!a) throw new Error("Публикуването в alo.bg изисква база данни.");
  return a;
};

/** Still on offer: these go to alo.bg. Sold or let properties drop out of the feed, and alo.bg lets them expire. */
const LIVE: PropertyStatus[] = ["active", "reduced", "reserved"];

export const tokenOk = (agencyId: string, token: string) => {
  const want = Buffer.from(feedToken(agencyId));
  const got = Buffer.from(token);
  return want.length === got.length && timingSafeEqual(want, got);
};

export const photoLink = (agencyId: string, propertyId: string, n: number) => `${SITE}${feedPath(agencyId)}/photo/${propertyId}/${n}.jpg`;

export interface AloView {
  state: AloState;
  plan: AloPlan;
  live: boolean;
  agencyId: string | null;
  feedUrl: string | null;
}

/** A property's alo.bg state and what is still missing. */
export async function getAlo(ws: string, propertyId: string): Promise<AloView | null> {
  const { data, error } = await db().from("properties").select("agency_id, data, photos, alo").eq("workspace_id", ws).eq("id", propertyId).maybeSingle();
  if (error) throw new Error(/alo/.test(error.message) ? "Изпълнете SQL 0012 в Supabase." : error.message);
  if (!data) return null;
  const r = data as { agency_id: string | null; data: unknown; photos: unknown; alo: unknown };
  const d = parsePropertyData(r.data);
  const state = parseAloState(r.alo);
  const photos = Array.isArray(r.photos) ? r.photos.length : 0;
  return {
    state,
    plan: aloPlan(d, state.fields, photos),
    live: LIVE.includes(d.status),
    agencyId: r.agency_id,
    feedUrl: r.agency_id ? SITE + feedPath(r.agency_id) : null,
  };
}

/** Turn publishing on or off and keep the agent's answers. A property without an agency gets the workspace's first. */
export async function setAlo(ws: string, propertyId: string, patch: { on?: boolean; fields?: AloFields }): Promise<AloView | null> {
  const cur = await getAlo(ws, propertyId);
  if (!cur) return null;
  const state: AloState = { ...cur.state, fields: patch.fields ? { ...cur.state.fields, ...patch.fields } : cur.state.fields };
  const update: Record<string, unknown> = {};
  if (patch.on !== undefined) {
    if (patch.on) {
      const raw = await readData(ws, propertyId);
      const plan = aloPlan(parsePropertyData(raw.data), state.fields, raw.photos);
      if (plan.missing.length) throw new Error(`Попълнете: ${plan.missing.join(", ")}.`);
      if (!cur.agencyId) {
        const { data: ags } = await db().from("agencies").select("id").eq("workspace_id", ws).order("created_at").limit(1);
        const first = (ags as { id: string }[] | null)?.[0]?.id;
        if (!first) throw new Error("Първо въведете агенцията в „Марка“.");
        update.agency_id = first;
      }
      if (!state.on) state.since = new Date().toISOString();
    }
    state.on = patch.on;
  }
  update.alo = state;
  const { error } = await db().from("properties").update(update).eq("workspace_id", ws).eq("id", propertyId);
  if (error) throw new Error(error.message);
  return getAlo(ws, propertyId);
}

async function readData(ws: string, id: string): Promise<{ data: unknown; photos: number }> {
  const { data } = await db().from("properties").select("data, photos").eq("workspace_id", ws).eq("id", id).maybeSingle();
  const r = (data ?? {}) as { data?: unknown; photos?: unknown };
  return { data: r.data, photos: Array.isArray(r.photos) ? r.photos.length : 0 };
}

/** How many of the agency's properties are marked for alo.bg and on offer. */
export async function feedCount(agencyId: string): Promise<number> {
  const { data } = await db().from("properties").select("data").eq("agency_id", agencyId).eq("alo->>on", "true");
  return ((data ?? []) as { data: unknown }[]).filter((r) => LIVE.includes(parsePropertyData(r.data).status)).length;
}

/** The feed: every marked property of the agency that is on offer and complete, in alo.bg's format. */
export async function buildFeed(agencyId: string): Promise<Record<string, unknown>[]> {
  const a = db();
  const { data: ag } = await a.from("agencies").select("id, workspace_id, phone, style").eq("id", agencyId).maybeSingle();
  if (!ag) return [];
  const agency = ag as { workspace_id: string | null; phone: string | null; style: { contact?: string } | null };
  const { data: w } = await a
    .from("workspaces")
    .select("plan, created_at")
    .eq("id", agency.workspace_id ?? "")
    .maybeSingle();
  const ws = w as { plan?: string; created_at?: string } | null;
  const features = featuresOf({ plan: (ws?.plan ?? "free") as Plan, createdAt: ws?.created_at ?? null });
  // Without a plan nothing is sent; listings already on alo.bg expire after their 30 days.
  if (!features.publish) return [];
  const { data: rows } = await a.from("properties").select("id, data, photos, alo").eq("agency_id", agencyId).eq("alo->>on", "true").limit(500);
  const showAgent = agency.style?.contact === "agent" && features.agentContact;
  const phones = new Map<string, string>();
  const ads: Record<string, unknown>[] = [];
  for (const r of (rows ?? []) as { id: string; data: unknown; photos: unknown; alo: unknown }[]) {
    const d = parsePropertyData(r.data);
    if (!LIVE.includes(d.status)) continue;
    const photos = Array.isArray(r.photos) ? r.photos.length : 0;
    let phone = agency.phone ?? "";
    if (showAgent && d.agentId) {
      if (!phones.has(d.agentId)) {
        const { data: u } = await a.auth.admin.getUserById(d.agentId).catch(() => ({ data: null }));
        phones.set(d.agentId, personPhone(u?.user?.user_metadata) ?? "");
      }
      phone = phones.get(d.agentId) || phone;
    }
    const urls = Array.from({ length: Math.min(photos, 15) }, (_, n) => photoLink(agencyId, r.id, n));
    const { ad } = aloAd(r.id, d, parseAloState(r.alo).fields, urls, phone);
    if (ad) ads.push(ad);
  }
  return ads;
}

/** The storage name of a marked property's photo n, for the feed's photo links. */
export async function feedPhoto(agencyId: string, propertyId: string, n: number): Promise<string | null> {
  const { data } = await db().from("properties").select("photos, alo").eq("agency_id", agencyId).eq("id", propertyId).maybeSingle();
  const r = data as { photos?: unknown; alo?: unknown } | null;
  if (!r || !parseAloState(r.alo).on || !Array.isArray(r.photos)) return null;
  const name = r.photos[n];
  return typeof name === "string" ? name : null;
}
