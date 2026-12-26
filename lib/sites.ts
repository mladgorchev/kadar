import { BRAND_FONTS, isBrandFont, type BrandFont } from "./fonts";
import { formatPrice, placeLine } from "./format";
import { personName, personPhone } from "./auth";
import { featuresOf, type Plan } from "./plans";
import { parsePageSettings, DEFAULT_PAGE } from "./pages";
import { parsePropertyData, propertyTitle, type PropertyStatus } from "./properties";
import { hasPhoto } from "./people";
import { getAdmin } from "./supabase-admin";

/**
 * The agency's public page (ogledom.bg/a/<slug>): logo, contacts, „За нас“, every property whose own page is
 * published (/i/<code>), the agents and their pages (/a/<slug>/<agent>). Opt-in per agency (Марка → Страница на
 * агенцията). Supabase only (migration 0012): columns site_slug and site on `agencies`.
 * Nothing here is new data: it collects what each property page already shows. The street address never appears.
 */

export interface SiteSettings {
  on: boolean;
  /** „За нас“: a few sentences about the agency. */
  about: string;
  /** Listed in Google (on by default). */
  index: boolean;
}

export const DEFAULT_SITE: SiteSettings = { on: false, about: "", index: true };
export const ABOUT_MAX = 1200;

export function parseSiteSettings(v: unknown): SiteSettings {
  const o = (v ?? {}) as Record<string, unknown>;
  return {
    on: o.on === true,
    about: typeof o.about === "string" ? o.about.trim().replace(/\r/g, "").slice(0, ABOUT_MAX) : "",
    index: o.index !== false,
  };
}

/** Lower-case Latin letters, digits and dashes, 3–40 long, not starting or ending with a dash. */
export const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/;
const RESERVED = new Set(["app", "api", "admin", "new", "edit", "ogledom", "imoti", "agencii", "login", "i", "a"]);
export const validSlug = (s: string) => SLUG.test(s) && !s.includes("--") && !RESERVED.has(s);

/** Bulgarian → Latin (the official streamlined system), for a suggested address: „Морски Имоти“ → morski-imoti. */
export function slugify(name: string): string {
  const map: Record<string, string> = {
    а: "a",
    б: "b",
    в: "v",
    г: "g",
    д: "d",
    е: "e",
    ж: "zh",
    з: "z",
    и: "i",
    й: "y",
    к: "k",
    л: "l",
    м: "m",
    н: "n",
    о: "o",
    п: "p",
    р: "r",
    с: "s",
    т: "t",
    у: "u",
    ф: "f",
    х: "h",
    ц: "ts",
    ч: "ch",
    ш: "sh",
    щ: "sht",
    ъ: "a",
    ь: "y",
    ю: "yu",
    я: "ya",
  };
  const latin = name
    .toLowerCase()
    .split("")
    .map((c) => map[c] ?? c)
    .join("")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
  return latin
    .replace(/&/g, "-and-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 40)
    .replace(/-+$/, "");
}

export interface SiteCard {
  code: string;
  title: string;
  place: string;
  city: string;
  type: string;
  price: string;
  oldPrice: string;
  priceEur: number | null;
  sizeM2: number | null;
  rooms: string;
  floor: string;
  status: PropertyStatus;
  photos: number;
  video: boolean;
  tour: boolean;
  agentId: string;
  ref: string | null;
  updatedAt: string;
}

export interface SiteAgent {
  /** The first 8 characters of the user id: the agent page's address. */
  key: string;
  id: string;
  name: string;
  phone: string;
  photo: boolean;
  count: number;
}

export interface AgencySite {
  id: string;
  slug: string;
  name: string;
  phone: string;
  logo: string | null;
  brandColor: string;
  accentColor: string;
  font: BrandFont;
  settings: SiteSettings;
  /** For sale or rent now, newest first. */
  active: SiteCard[];
  /** Sold or let in the last 90 days: shown as recent results. */
  closed: SiteCard[];
  /** Shown when the agency shows its agents („телефон на агента“) and its plan includes it. */
  agents: SiteAgent[];
  cities: string[];
}

const CLOSED_DAYS = 90;

function db() {
  const a = getAdmin();
  if (!a) throw new Error("Страниците на агенции работят с Supabase.");
  return a;
}

function dbError(message: string): Error {
  if (/site_slug|site\b/.test(message) && /does not exist|schema cache|Could not find/i.test(message)) {
    return new Error("Липсват колоните за страницата на агенцията: пуснете supabase/migrations/0012_agency_sites.sql в Supabase (SQL Editor).");
  }
  return new Error(`Database: ${message}`);
}

interface AgencyRow {
  id: string;
  workspace_id: string | null;
  name: string;
  phone: string;
  logo: string | null;
  brand_color: string;
  accent_color: string | null;
  font: string | null;
  style?: { contact?: string } | null;
  site_slug?: string | null;
  site?: unknown;
}

/** The agency's page settings and address, for the app. */
export async function getSiteState(ws: string, agencyId: string): Promise<{ slug: string | null; settings: SiteSettings } | null> {
  const { data, error } = await db().from("agencies").select("site_slug, site").eq("workspace_id", ws).eq("id", agencyId).maybeSingle();
  if (error) throw dbError(error.message);
  if (!data) return null;
  const r = data as { site_slug: string | null; site: unknown };
  return { slug: r.site_slug, settings: { ...DEFAULT_SITE, ...parseSiteSettings(r.site) } };
}

export async function setSiteState(ws: string, agencyId: string, patch: { slug?: string; settings?: SiteSettings }) {
  const update: Record<string, unknown> = {};
  if (patch.slug !== undefined) update.site_slug = patch.slug;
  if (patch.settings) update.site = patch.settings;
  const { data, error } = await db().from("agencies").update(update).eq("workspace_id", ws).eq("id", agencyId).select("site_slug, site").maybeSingle();
  if (error) {
    if (/duplicate key|unique/i.test(error.message)) throw new Error("Този адрес вече е зает. Изберете друг.");
    throw dbError(error.message);
  }
  if (!data) return null;
  const r = data as { site_slug: string | null; site: unknown };
  return { slug: r.site_slug, settings: { ...DEFAULT_SITE, ...parseSiteSettings(r.site) } };
}

/** A published agency page by its address, or by the agency's id (for „Още имоти“ on a property page). */
export async function getAgencySite(by: { slug: string } | { agencyId: string }): Promise<AgencySite | null> {
  if ("slug" in by && !validSlug(by.slug)) return null;
  const a = db();
  const q = a.from("agencies").select("*");
  const { data, error } = await ("slug" in by ? q.eq("site_slug", by.slug) : q.eq("id", by.agencyId)).maybeSingle();
  if (error) throw dbError(error.message);
  const ag = data as AgencyRow | null;
  if (!ag || !ag.site_slug) return null;
  const settings = { ...DEFAULT_SITE, ...parseSiteSettings(ag.site) };
  if (!settings.on) return null;

  const [props, ws] = await Promise.all([
    a
      .from("properties")
      .select("id, data, photos, page_code, page, ref, updated_at")
      .eq("agency_id", ag.id)
      .eq("page_on", true)
      .order("updated_at", { ascending: false })
      .limit(300),
    ag.workspace_id ? a.from("workspaces").select("plan, created_at").eq("id", ag.workspace_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (props.error) throw dbError(props.error.message);
  const rows = (props.data ?? []) as { id: string; data: unknown; photos: unknown; page_code: string; page: unknown; ref: string | null; updated_at: string }[];
  const ids = rows.map((r) => r.id);
  const videos = new Set<string>();
  if (ids.length) {
    const { data: jobs } = await a.from("jobs").select("property_id").in("property_id", ids).eq("status", "done");
    for (const j of (jobs ?? []) as { property_id: string }[]) videos.add(j.property_id);
  }

  const w = ws.data as { plan?: string; created_at?: string } | null;
  const features = featuresOf({ plan: (w?.plan ?? "free") as Plan, createdAt: w?.created_at ?? null });
  const showAgents = ag.style?.contact === "agent" && features.agentContact;
  const since = Date.now() - CLOSED_DAYS * 86400_000;

  const active: SiteCard[] = [];
  const closed: SiteCard[] = [];
  for (const r of rows) {
    const d = parsePropertyData(r.data);
    const s = { ...DEFAULT_PAGE, ...parsePageSettings(r.page) };
    const photos = Array.isArray(r.photos) ? r.photos.filter((n) => typeof n === "string").length : 0;
    if (!photos) continue;
    const status = d.status ?? "active";
    const card: SiteCard = {
      code: r.page_code,
      title: propertyTitle(d),
      place: placeLine(d),
      city: d.city.trim(),
      type: d.type.trim(),
      price: s.showPrice && d.priceEur ? formatPrice(d.priceEur) + (d.deal === "rent" ? " / месец" : "") : "",
      oldPrice: s.showPrice && status === "reduced" && d.oldPrice ? formatPrice(d.oldPrice) : "",
      priceEur: s.showPrice ? d.priceEur : null,
      sizeM2: d.sizeM2,
      rooms: d.rooms.trim(),
      floor: d.floor.trim(),
      status,
      photos,
      video: s.showVideo && videos.has(r.id),
      tour: !!s.tourUrl,
      agentId: showAgents ? d.agentId : "",
      ref: r.ref,
      updatedAt: r.updated_at,
    };
    if (status === "sold" || status === "rented") {
      if (new Date(r.updated_at).getTime() >= since) closed.push(card);
    } else active.push(card);
  }

  const agents: SiteAgent[] = [];
  if (showAgents) {
    const counts = new Map<string, number>();
    for (const c of active) if (c.agentId) counts.set(c.agentId, (counts.get(c.agentId) ?? 0) + 1);
    const found = await Promise.all(
      [...counts.keys()].map((id) =>
        a.auth.admin.getUserById(id).then(
          (r) => r.data.user,
          () => null,
        ),
      ),
    );
    for (const u of found) {
      if (!u) continue;
      const phone = personPhone(u.user_metadata);
      const name = personName(u.user_metadata) ?? "";
      if (!phone || !name) continue;
      agents.push({ key: u.id.slice(0, 8), id: u.id, name, phone, photo: hasPhoto(u.user_metadata), count: counts.get(u.id) ?? 0 });
    }
    agents.sort((x, y) => y.count - x.count || x.name.localeCompare(y.name, "bg"));
    // Cards keep the agent only when that agent is shown.
    const shown = new Set(agents.map((x) => x.id));
    for (const c of [...active, ...closed]) if (!shown.has(c.agentId)) c.agentId = "";
  }

  const cities = [...new Set(active.map((c) => c.city).filter(Boolean))];
  return {
    id: ag.id,
    slug: ag.site_slug,
    name: ag.name,
    phone: ag.phone,
    logo: ag.logo,
    brandColor: ag.brand_color || "#1e5aa8",
    accentColor: ag.accent_color || "",
    font: isBrandFont(ag.font) ? ag.font : "default",
    settings,
    active,
    closed: closed.slice(0, 6),
    agents,
    cities,
  };
}

/** The addresses of published agency pages that may be listed in Google, for the sitemap. */
export async function listSites(): Promise<string[]> {
  const a = getAdmin();
  if (!a) return [];
  const { data, error } = await a.from("agencies").select("site_slug, site").not("site_slug", "is", null).limit(2000);
  if (error) return [];
  return ((data ?? []) as { site_slug: string; site: unknown }[])
    .filter((r) => {
      const s = parseSiteSettings(r.site);
      return s.on && s.index;
    })
    .map((r) => r.site_slug);
}

export const sitePath = (slug: string) => `/a/${slug}`;
export const agentPath = (slug: string, key: string) => `/a/${slug}/${key}`;

/** The heading font's CSS for a public page. */
export function fontCss(font: BrandFont): { face: string; weight: number } {
  const f = BRAND_FONTS[font];
  return { face: `@font-face{font-family:"pp-head";src:url(/api/fonts/${f.file}) format("truetype");font-display:swap;}`, weight: f.bold ? 700 : 400 };
}
