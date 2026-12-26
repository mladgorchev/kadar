import { randomBytes } from "crypto";
import { type AgencyRecord } from "./agencies";
import { personName, personPhone } from "./auth";
import { type PropertyData, parsePropertyData } from "./properties";
import { featuresOf, type Plan } from "./plans";
import { hasPhoto } from "./people";
import { getAdmin } from "./supabase-admin";

/**
 * A public page for each property (ogledom.bg/i/<code>): photos, the video, the details, a 3D tour and a
 * „Заявете оглед“ form whose requests (leads) go to the agency. The agent publishes it and chooses what shows.
 * Supabase only (migration 0007): columns page_code, page_on, page, page_views on `properties`, table `leads`.
 */

export interface PageSettings {
  /** A Matterport, Kuula or other 3D / 360° tour link; "" = none. */
  tourUrl: string;
  showPrice: boolean;
  showVideo: boolean;
}

export const DEFAULT_PAGE: PageSettings = { tourUrl: "", showPrice: true, showVideo: true };

export interface PageState {
  code: string | null;
  on: boolean;
  settings: PageSettings;
  views: number;
}

export interface Lead {
  id: string;
  propertyId: string | null;
  propertyTitle: string;
  name: string;
  phone: string;
  message: string;
  createdAt: string;
  seen: boolean;
}

/** What the public page shows. */
export interface PublicPage {
  code: string;
  propertyId: string;
  workspaceId: string | null;
  data: PropertyData;
  photos: string[];
  settings: PageSettings;
  /** `agent` is set (and `phone` is theirs) when the agency shows the agent's contact and the property has one. */
  agency: (Pick<AgencyRecord, "name" | "phone" | "brandColor" | "accentColor" | "font" | "logo"> & { agent?: string }) | null;
  /** The agency's id and, when its own page is on, that page's address (ogledom.bg/a/<slug>). */
  agencyId: string | null;
  siteSlug: string | null;
  /** The agent shown (their user id and whether they have a photo), when `agency.agent` is set. */
  agentId: string | null;
  agentPhoto: boolean;
  videoJobId: string | null;
  free: boolean;
  /** Номер на имота, shown on the page so a buyer can quote it. */
  ref: string | null;
}

export const CODE = /^[a-z0-9]{8}$/;
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no 0/o, 1/l/i: easy to read off a leaflet

function newCode(): string {
  const bytes = randomBytes(8);
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join("");
}

const NEEDS_DB = "Страниците на имоти работят с Supabase.";

function db() {
  const a = getAdmin();
  if (!a) throw new Error(NEEDS_DB);
  return a;
}

function dbError(message: string): Error {
  if (/page_code|page_on|page_views|leads|page_view/.test(message) && /does not exist|schema cache|Could not find/i.test(message)) {
    return new Error("Липсват таблиците за страниците: пуснете supabase/migrations/0007_property_pages.sql в Supabase (SQL Editor).");
  }
  return new Error(`Database: ${message}`);
}

/** Clean untrusted settings. Only http(s) links are kept as the tour. */
export function parsePageSettings(v: unknown): PageSettings {
  const o = (v ?? {}) as Record<string, unknown>;
  let tourUrl = typeof o.tourUrl === "string" ? o.tourUrl.trim().slice(0, 500) : "";
  try {
    const u = new URL(tourUrl);
    if (u.protocol !== "https:" && u.protocol !== "http:") tourUrl = "";
  } catch {
    tourUrl = "";
  }
  return {
    tourUrl,
    showPrice: o.showPrice !== false,
    showVideo: o.showVideo !== false,
  };
}

/**
 * The tour as an embeddable address, for services known to allow it (Matterport, Kuula, Momento360); null for
 * any other link, which the page shows as a button instead.
 */
export function tourEmbed(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "");
  if (host === "my.matterport.com" && u.pathname.startsWith("/show") && /^[A-Za-z0-9]{6,20}$/.test(u.searchParams.get("m") ?? "")) {
    return `https://my.matterport.com/show/?m=${u.searchParams.get("m")}&play=0&qs=1`;
  }
  const kuula = /^\/(share|post)\/(collection\/)?([A-Za-z0-9]{3,20})/.exec(u.pathname);
  if (host === "kuula.co" && kuula) return `https://kuula.co/share/${kuula[2] ?? ""}${kuula[3]}?logo=0&info=0&fs=1&vr=1&thumbs=1`;
  if (host === "momento360.com" && u.pathname.startsWith("/e/")) return `https://momento360.com${u.pathname}${u.search}`;
  return null;
}

export const pagePath = (code: string) => `/i/${code}`;

interface PageRow {
  page_code: string | null;
  page_on: boolean;
  page: unknown;
  page_views: number;
}

const fromPageRow = (r: PageRow): PageState => ({
  code: r.page_code,
  on: !!r.page_on,
  settings: { ...DEFAULT_PAGE, ...parsePageSettings(r.page) },
  views: r.page_views ?? 0,
});

/** The page's state for a property of this workspace, or null if there's no such property. */
export async function getPageState(ws: string, propertyId: string): Promise<PageState | null> {
  const { data, error } = await db()
    .from("properties")
    .select("page_code, page_on, page, page_views")
    .eq("workspace_id", ws)
    .eq("id", propertyId)
    .maybeSingle();
  if (error) throw dbError(error.message);
  return data ? fromPageRow(data as PageRow) : null;
}

/** Publish or hide the page and save its settings; the link's code is made on first publish and then kept. */
export async function setPage(ws: string, propertyId: string, patch: { on?: boolean; settings?: PageSettings }): Promise<PageState | null> {
  const cur = await getPageState(ws, propertyId);
  if (!cur) return null;
  const update: Record<string, unknown> = {};
  if (patch.settings) update.page = patch.settings;
  if (patch.on !== undefined) update.page_on = patch.on;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (!cur.code && patch.on) update.page_code = newCode();
    const { data, error } = await db()
      .from("properties")
      .update(update)
      .eq("workspace_id", ws)
      .eq("id", propertyId)
      .select("page_code, page_on, page, page_views")
      .maybeSingle();
    if (!error) return data ? fromPageRow(data as PageRow) : null;
    if (!/duplicate key|unique/i.test(error.message)) throw dbError(error.message);
  }
  throw new Error("Линкът не можа да се създаде. Опитайте отново.");
}

/** A published page by its code, or null. Photos are file names; the page asks for links to them. */
export async function getPublicPage(code: string): Promise<PublicPage | null> {
  if (!CODE.test(code)) return null;
  const a = db();
  const { data, error } = await a
    .from("properties")
    .select("*")
    .eq("page_code", code)
    .eq("page_on", true)
    .maybeSingle();
  if (error) throw dbError(error.message);
  if (!data) return null;
  const r = data as { id: string; workspace_id: string | null; agency_id: string | null; data: unknown; photos: unknown; page: unknown; page_code: string; ref?: string | null };
  const [agency, job, ws] = await Promise.all([
    r.agency_id
      ? a.from("agencies").select("*").eq("id", r.agency_id).maybeSingle()
      : Promise.resolve({ data: null }),
    a.from("jobs").select("id").eq("property_id", r.id).eq("status", "done").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    r.workspace_id ? a.from("workspaces").select("plan, created_at").eq("id", r.workspace_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const ag = agency.data as {
    name: string;
    phone: string;
    brand_color: string;
    accent_color: string | null;
    font: string | null;
    logo: string | null;
    style?: { contact?: string } | null;
    site_slug?: string | null;
    site?: { on?: boolean } | null;
  } | null;
  const w = ws.data as { plan?: string; created_at?: string } | null;
  const details = parsePropertyData(r.data);
  // „Телефон на агента“: the agent's name and work phone from their profile, when they gave one.
  // Only on plans that include it (Агент and up, or the trial), as in the videos.
  let agent: { name: string; phone: string; photo: boolean } | null = null;
  const agentOk = featuresOf({ plan: (w?.plan ?? "free") as Plan, createdAt: w?.created_at ?? null }).agentContact;
  if (ag?.style?.contact === "agent" && agentOk && details.agentId) {
    const { data: u } = await a.auth.admin.getUserById(details.agentId).catch(() => ({ data: null }));
    const phone = personPhone(u?.user?.user_metadata);
    if (phone) agent = { name: personName(u?.user?.user_metadata) ?? "", phone, photo: hasPhoto(u?.user?.user_metadata) };
  }
  return {
    code: r.page_code,
    propertyId: r.id,
    ref: r.ref ?? null,
    workspaceId: r.workspace_id,
    data: details,
    photos: Array.isArray(r.photos) ? (r.photos as unknown[]).filter((n): n is string => typeof n === "string") : [],
    settings: { ...DEFAULT_PAGE, ...parsePageSettings(r.page) },
    agency: ag
      ? {
          name: ag.name ?? "",
          phone: agent?.phone ?? ag.phone ?? "",
          ...(agent?.name ? { agent: agent.name } : {}),
          brandColor: ag.brand_color || "#1e5aa8",
          accentColor: ag.accent_color ?? "",
          font: (ag.font ?? "default") as AgencyRecord["font"],
          logo: ag.logo,
        }
      : null,
    agencyId: r.agency_id,
    siteSlug: ag?.site_slug && ag.site?.on === true ? ag.site_slug : null,
    agentId: agent ? details.agentId : null,
    agentPhoto: agent?.photo ?? false,
    videoJobId: (job.data as { id: string } | null)?.id ?? null,
    free: (w?.plan ?? "free") === "free",
  };
}

export async function countView(code: string): Promise<void> {
  if (!CODE.test(code)) return;
  await db().rpc("page_view", { code });
}

// ---------- leads ----------

export const LEAD_LIMITS = { name: 80, phone: 40, message: 600 };

/** A Bulgarian or international phone number, loosely: 6–15 digits with the usual separators. */
export function validPhone(s: string): boolean {
  if (!/^[+\d\s()./-]+$/.test(s)) return false;
  const digits = s.replace(/\D/g, "");
  return digits.length >= 6 && digits.length <= 15;
}

export async function addLead(page: PublicPage, f: { name: string; phone: string; message: string }): Promise<Lead> {
  const a = db();
  // At most 30 requests a day per property: enough for any real listing, a stop for scripted spam.
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await a.from("leads").select("id", { count: "exact", head: true }).eq("property_id", page.propertyId).gte("created_at", since);
  if ((count ?? 0) >= 30) throw new Error("Твърде много заявки за този имот днес. Обадете се по телефона.");
  const { data, error } = await a
    .from("leads")
    .insert({ workspace_id: page.workspaceId, property_id: page.propertyId, name: f.name, phone: f.phone, message: f.message })
    .select("*")
    .single();
  if (error) throw dbError(error.message);
  return fromLeadRow(data as LeadRow, refTitle(page.ref, page.data.title));
}

interface LeadRow {
  id: string;
  property_id: string | null;
  name: string;
  phone: string;
  message: string;
  created_at: string;
  seen_at: string | null;
  properties?: { data: unknown; ref?: string | null } | null;
}

/** "№ МИ-1001 · Тристаен апартамент", or just the title. */
export const refTitle = (ref: string | null | undefined, title: string) => (ref ? `№ ${ref} · ${title}` : title);

function fromLeadRow(r: LeadRow, title?: string): Lead {
  const d = r.properties ? parsePropertyData(r.properties.data) : null;
  return {
    id: r.id,
    propertyId: r.property_id,
    propertyTitle: title ?? (d ? refTitle(r.properties?.ref, d.title || [d.rooms, d.type, d.neighbourhood || d.city].filter(Boolean).join(", ")) : ""),
    name: r.name,
    phone: r.phone,
    message: r.message,
    createdAt: r.created_at,
    seen: !!r.seen_at,
  };
}

/** The workspace's newest requests (or one property's), and how many are new. */
export async function listLeads(ws: string, propertyId?: string): Promise<{ leads: Lead[]; unseen: number }> {
  const a = db();
  let q = a.from("leads").select("*, properties(*)").eq("workspace_id", ws).order("created_at", { ascending: false }).limit(200);
  if (propertyId) q = q.eq("property_id", propertyId);
  const [{ data, error }, unseen] = await Promise.all([q, a.from("leads").select("id", { count: "exact", head: true }).eq("workspace_id", ws).is("seen_at", null)]);
  if (error) throw dbError(error.message);
  return { leads: (data as LeadRow[]).map((r) => fromLeadRow(r)), unseen: unseen.count ?? 0 };
}

export async function unseenLeads(ws: string): Promise<number> {
  const { count, error } = await db().from("leads").select("id", { count: "exact", head: true }).eq("workspace_id", ws).is("seen_at", null);
  if (error) throw dbError(error.message);
  return count ?? 0;
}

export async function markLeadsSeen(ws: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const { error } = await db().from("leads").update({ seen_at: new Date().toISOString() }).eq("workspace_id", ws).in("id", ids).is("seen_at", null);
  if (error) throw dbError(error.message);
}

/** The emails of a workspace's members, to tell them about a request: everyone, or (`all` false) the owner and admins. */
export async function memberEmails(ws: string, all = true): Promise<string[]> {
  const a = db();
  const { data } = await a.from("workspace_members").select("user_id, role").eq("workspace_id", ws).limit(20);
  const ids = ((data ?? []) as { user_id: string; role: string }[]).filter((r) => all || r.role !== "member").map((r) => r.user_id);
  const users = await Promise.all(ids.map((id) => a.auth.admin.getUserById(id).then((r) => r.data.user?.email ?? null, () => null)));
  return users.filter((e): e is string => !!e);
}
