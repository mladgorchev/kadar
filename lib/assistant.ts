import Anthropic from "@anthropic-ai/sdk";
import type { Ctx } from "./auth";
import { BANNER_KINDS, type BannerKind } from "./banner";
import type { PropertyRecord, PropertyStatus } from "./properties";
import { accountsOf, allowed, MAX_SCHEDULE_DAYS, PLATFORM_NAME, publishOn, type Platform } from "./publish";
import { getStore } from "./store";

/**
 * „Кажете какво да направя“: the agent writes what they want for a property in their own words, and Claude turns it
 * into steps that use what Ogledom already does (a status, the video, banners, texts, publishing). Nothing runs here:
 * the steps go back to the page, the agent checks them and presses „Направи“, and the page runs each step with the
 * same calls its buttons use, so plan limits and every other rule stay as they are.
 *
 * The property's address never goes to the AI.
 */

export type TextChannel = "facebook" | "instagram" | "tiktok" | "portal";
export type Step =
  | { do: "status"; status: PropertyStatus; price?: number | null }
  | { do: "photos" }
  | { do: "video" }
  | { do: "banner"; kind: BannerKind; oldPrice?: number | null; newPrice?: number | null; date?: string | null; from?: string | null; to?: string | null }
  | { do: "text"; channel: TextChannel }
  | { do: "publish"; what: "video" | "banner"; platform: Platform; bannerKind?: BannerKind | null; at?: string | null }
  | { do: "cannot"; what: string };

/** A step and, when it can't run as things are (free plan, no connected page), why. */
export type PlannedStep = Step & { blocked?: string };

export interface Plan {
  reply: string;
  steps: PlannedStep[];
}

const STATUSES: PropertyStatus[] = ["active", "reduced", "reserved", "sold", "rented"];
const KINDS = BANNER_KINDS.map((k) => k.key);
const CHANNELS: TextChannel[] = ["facebook", "instagram", "tiktok", "portal"];
const PLATFORMS: Platform[] = ["facebook", "instagram", "tiktok"];
export const MAX_STEPS = 8;

const SYSTEM = `You are the assistant inside Ogledom, a tool Bulgarian real-estate agents use to advertise one property: a short video with voice-over, banners, post texts, and publishing to the agency's Facebook, Instagram and TikTok.

The agent writes, usually in Bulgarian, what they want done for the property shown to you. Call make_plan once with the steps, in the order they should run. Use only these steps:
- status: set the property's status (active = в продажба, reduced = намалена цена with the new price in "price", reserved, sold, rented). Only when the agent says so.
- photos: open the photos one by one, before and after, so the agent can improve their light, brightness, colours and sharpness and keep the ones they like (nothing is added or removed; the originals are kept). Use it for "fix/improve the photos", "brighter photos" and the like. Put it first when other steps use the photos; the next steps use whatever the agent kept.
- video: make a new video with the agency's branding (the voice-over text is written automatically when there is none). Only when the agent asks for a video, or to publish a video and none exists.
- banner: make a banner. kinds: new (нова оферта), exclusive (ексклузивно), reduced (намалена цена: newPrice, and oldPrice if given), openhouse (ден на отворените врати: date YYYY-MM-DD, from and to HH:MM), reserved, sold, rented. A banner that publish posts is made by publish itself: add a banner step only when the agent wants the file.
- text: write the post text for facebook, instagram, tiktok, or portal (imot.bg / alo.bg listing text). Publishing writes its own text: add text steps only when asked for texts.
- publish: post the video or a banner (with bannerKind) to facebook, instagram or tiktok (tiktok: video only). "at" is an ISO 8601 time with the Europe/Sofia offset for a scheduled post, at most ${MAX_SCHEDULE_DAYS} days ahead; omit it to post now. "Social media" or "everywhere" means every connected network that takes it.
- cannot: anything Ogledom can't do (for example changing the sky, removing or adding objects, virtual furniture, straightening photos, other properties, emails, ads with a budget). Say briefly what in "what", in Bulgarian.

Rules:
- Do only what the agent asked. Never add publishing they didn't ask for. If they ask for a banner without a type, pick the one that fits the status.
- Never invent prices, dates or facts. If something needed is missing (a price for "reduced", a date for "openhouse"), leave the step out and ask for it in "reply".
- "reply": one or two short sentences in Bulgarian to the agent, saying what you'll do, or asking what's missing. No markdown.`;

const TOOL: Anthropic.Beta.BetaTool = {
  name: "make_plan",
  description: "The steps to run for the agent's request, in order, and a short reply to the agent.",
  input_schema: {
    type: "object",
    properties: {
      reply: { type: "string" },
      steps: {
        type: "array",
        items: {
          type: "object",
          properties: {
            do: { type: "string", enum: ["status", "photos", "video", "banner", "text", "publish", "cannot"] },
            status: { type: "string", enum: STATUSES },
            price: { type: "number" },
            kind: { type: "string", enum: KINDS },
            oldPrice: { type: "number" },
            newPrice: { type: "number" },
            date: { type: "string" },
            from: { type: "string" },
            to: { type: "string" },
            channel: { type: "string", enum: CHANNELS },
            what: { type: "string", description: 'publish: "video" or "banner"; cannot: what can\'t be done' },
            platform: { type: "string", enum: PLATFORMS },
            bannerKind: { type: "string", enum: KINDS },
            at: { type: "string" },
          },
          required: ["do"],
        },
      },
    },
    required: ["reply", "steps"],
  },
};

/** The facts the AI sees: never the address. */
function facts(p: PropertyRecord, hasVideo: boolean, networks: Platform[], canPublish: boolean): string {
  const d = p.data;
  const now = new Date();
  const sofia = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Sofia", dateStyle: "full", timeStyle: "short" }).format(now);
  const offset = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Sofia", timeZoneName: "longOffset" }).format(now).split("GMT")[1] || "+00:00";
  return [
    `Now in Sofia: ${sofia} (UTC offset ${offset})`,
    `Property: ${[d.type, d.title].filter(Boolean).join(", ") || "—"}`,
    `Place: ${[d.neighbourhood, d.city].filter(Boolean).join(", ") || "—"}`,
    `Price: ${d.priceEur ? `${d.priceEur} EUR` : "not given"}${d.oldPrice ? ` (before the last cut: ${d.oldPrice} EUR)` : ""}`,
    `Status: ${d.status}`,
    `Photos: ${p.photos.length}`,
    `Has a finished video: ${hasVideo ? "yes" : "no"}`,
    `Publishing: ${canPublish ? (networks.length ? `connected: ${networks.join(", ")}` : "no network connected yet") : "not in the agency's plan"}`,
  ].join("\n");
}

const str = (v: unknown, max = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1e9 ? Math.round(v) : null);

/** Only well-formed steps get through, whatever the AI returned. */
export function cleanStep(o: Record<string, unknown>): Step | null {
  switch (o.do) {
    case "status":
      return STATUSES.includes(o.status as PropertyStatus) ? { do: "status", status: o.status as PropertyStatus, price: num(o.price) } : null;
    case "video":
      return { do: "video" };
    case "photos":
      return { do: "photos" };
    case "banner": {
      if (!KINDS.includes(o.kind as BannerKind)) return null;
      const date = str(o.date, 10);
      const time = (v: unknown) => (typeof v === "string" && /^\d{2}:\d{2}$/.test(v) ? v : null);
      return {
        do: "banner",
        kind: o.kind as BannerKind,
        oldPrice: num(o.oldPrice),
        newPrice: num(o.newPrice),
        date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
        from: time(o.from),
        to: time(o.to),
      };
    }
    case "text":
      return CHANNELS.includes(o.channel as TextChannel) ? { do: "text", channel: o.channel as TextChannel } : null;
    case "publish": {
      const what = o.what === "banner" ? "banner" : o.what === "video" ? "video" : null;
      if (!what || !PLATFORMS.includes(o.platform as Platform)) return null;
      const at = str(o.at, 40);
      const t = at ? Date.parse(at) : NaN;
      return {
        do: "publish",
        what,
        platform: o.platform as Platform,
        bannerKind: what === "banner" ? (KINDS.includes(o.bannerKind as BannerKind) ? (o.bannerKind as BannerKind) : "new") : null,
        at: Number.isFinite(t) ? new Date(t).toISOString() : null,
      };
    }
    case "cannot":
      return { do: "cannot", what: str(o.what) ?? "Това не можем да направим." };
  }
  return null;
}

/** Why a step can't run now; empty when it can. */
function blockFor(s: Step, ctx: { canPublish: boolean; on: boolean; networks: Platform[]; photos: number }): string {
  if ((s.do === "video" || s.do === "banner" || s.do === "photos") && !ctx.photos) return "Първо добавете снимки.";
  if (s.do !== "publish") return "";
  if (s.what === "banner" && !ctx.photos) return "Първо добавете снимки.";
  if (!ctx.on) return "Публикуването още не е включено.";
  if (!ctx.canPublish) return "Публикуването е в платените планове.";
  if (s.platform === "tiktok" && s.what !== "video") return "В TikTok се публикува само видео.";
  if (!ctx.networks.includes(s.platform)) return `Свържете ${PLATFORM_NAME[s.platform]} в „Социални мрежи“.`;
  if (s.at) {
    const t = Date.parse(s.at);
    if (t < Date.now() + 60e3) return "Часът за публикуване вече е минал.";
    if (t > Date.now() + MAX_SCHEDULE_DAYS * 864e5) return `Може да се насрочи до ${MAX_SCHEDULE_DAYS} дни напред.`;
  }
  return "";
}

export async function makePlan(ctx: Ctx, prop: PropertyRecord, message: string): Promise<Plan> {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) throw new Error("Няма ключ за AI (ANTHROPIC_API_KEY).");
  const hasVideo = (await getStore().listByProperty(prop.id, 20)).some((j) => j.status === "done");
  const on = publishOn();
  const canPublish = on && allowed(ctx);
  const networks = canPublish ? [...new Set((await accountsOf(ctx).catch(() => [])).map((a) => a.platform as Platform))] : [];

  const client = new Anthropic();
  const response = await client.beta.messages.create({
    model: process.env.SCRIPT_MODEL || "claude-opus-5-5",
    max_tokens: 4000,
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    // The model can't be forced to use the tool ("tool" choice isn't supported): it's asked to, and a plain answer
    // without it is shown as a reply with no steps.
    tools: [TOOL],
    tool_choice: { type: "auto" },
    messages: [{ role: "user", content: `${facts(prop, hasVideo, networks, canPublish)}\n\nThe agent's request:\n${message}\n\nAnswer by calling make_plan.` }],
  }).catch((e) => {
    console.error("assistant:", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
    throw new Error("Помощникът не отговори. Опитайте отново след малко.");
  });
  if (response.stop_reason === "refusal") throw new Error("Не можем да помогнем с това.");
  const use = response.content.find((b) => b.type === "tool_use");
  if (!use || use.type !== "tool_use") {
    const text = response.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    if (!text) throw new Error("Помощникът не върна стъпки. Опитайте отново.");
    return { reply: text.slice(0, 600), steps: [] };
  }
  const input = use.input as { reply?: unknown; steps?: unknown };
  const raw = Array.isArray(input.steps) ? input.steps : [];
  const steps: PlannedStep[] = [];
  for (const r of raw.slice(0, MAX_STEPS)) {
    const s = cleanStep((r ?? {}) as Record<string, unknown>);
    if (!s) continue;
    const blocked = blockFor(s, { canPublish, on, networks, photos: prop.photos.length });
    steps.push(blocked ? { ...s, blocked } : s);
  }
  return { reply: str(input.reply, 600) ?? "", steps };
}

// ---------- Начало: which property a request is about ----------

export type Route =
  | { action: "new"; url: string; rest: string }
  | { action: "open"; propertyId: string; rest: string }
  | { action: "reply"; reply: string };

const ROUTE_SYSTEM = `You are the assistant on the home page of Ogledom, where a Bulgarian real-estate agency makes videos, banners and posts for its properties. The agent's request is about one of the agency's properties, listed below (id | number | property | place | price | status).

Call pick_property once:
- propertyId: the property the request is about, when the number, title, type, place or price point to exactly one of them. If several fit, or none, leave it out.
- rest: the request without the words that only name the property, in the agent's words (for example "направи банер нова оферта и го пусни във Facebook"). Empty if nothing is left to do but open it.
- reply: when no single property fits, one short sentence in Bulgarian asking which property they mean, or saying that a new one is added by pasting the listing's link here. No markdown.`;

const ROUTE_TOOL: Anthropic.Beta.BetaTool = {
  name: "pick_property",
  description: "The property the request is about, what is left of the request, or a question back.",
  input_schema: {
    type: "object",
    properties: { propertyId: { type: "string" }, rest: { type: "string" }, reply: { type: "string" } },
    required: ["rest"],
  },
};

/** A link in the request makes a new property; otherwise Claude picks the property from the workspace's list. */
export async function routeRequest(ctx: Ctx, list: PropertyRecord[], message: string): Promise<Route> {
  const url = /https?:\/\/[^\s]+/i.exec(message)?.[0]?.replace(/[),.;!?»“"]+$/, "");
  if (url) return { action: "new", url, rest: message.replace(url, " ").replace(/\s+/g, " ").trim() };
  if (!list.length) return { action: "reply", reply: "Още нямате имоти. Поставете тук линк към обява (например от alo.bg) и ще създадем имота." };
  // The agency's own number („№ МИ-1003“) needs no AI.
  const byRef = list.filter((p) => p.ref && new RegExp(`(^|[^\\p{L}\\p{N}])${p.ref.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "iu").test(message));
  if (byRef.length === 1) {
    const rest = message.replace(new RegExp(`(№\\s*)?${byRef[0].ref!.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}`, "iu"), " ").replace(/(^|\s)(за|на)\s*$/iu, "").replace(/\s+/g, " ").trim();
    return { action: "open", propertyId: byRef[0].id, rest };
  }
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) throw new Error("Няма ключ за AI (ANTHROPIC_API_KEY).");
  const rows = [...list]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 150)
    .map((p) => {
      const d = p.data;
      return [p.id, p.ref ?? "", [d.type, d.title].filter(Boolean).join(", "), [d.neighbourhood, d.city].filter(Boolean).join(", "), d.priceEur ? `${d.priceEur} EUR` : "", d.status].join(" | ");
    });
  const client = new Anthropic();
  const response = await client.beta.messages
    .create({
      model: process.env.SCRIPT_MODEL || "claude-opus-5-5",
      max_tokens: 2000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: ROUTE_SYSTEM,
      tools: [ROUTE_TOOL],
      tool_choice: { type: "auto" },
      messages: [{ role: "user", content: `Properties:\n${rows.join("\n")}\n\nThe agent's request:\n${message}\n\nAnswer by calling pick_property.` }],
    })
    .catch((e) => {
      console.error("assistant route:", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
      throw new Error("Помощникът не отговори. Опитайте отново след малко.");
    });
  const use = response.content.find((b) => b.type === "tool_use");
  if (!use || use.type !== "tool_use") {
    const text = response.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    return { action: "reply", reply: text.slice(0, 400) || "За кой имот става дума?" };
  }
  const o = use.input as { propertyId?: unknown; rest?: unknown; reply?: unknown };
  const hit = typeof o.propertyId === "string" ? list.find((p) => p.id === o.propertyId) : undefined;
  if (hit) return { action: "open", propertyId: hit.id, rest: str(o.rest, 600) ?? "" };
  return { action: "reply", reply: str(o.reply, 400) ?? "За кой имот става дума? Напишете номера или квартала." };
}
