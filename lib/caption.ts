import Anthropic from "@anthropic-ai/sdk";
import { formatPrice, formatSize, placeLine, vuv } from "./format";
import { describe } from "./script";
import type { Agency, Lang, Property } from "./types";

/**
 * A ready-to-post caption for Facebook, Instagram and TikTok: a short text written by Claude
 * from the listing's facts, then the agency's contact line and hashtags, which are built here
 * so they never contain anything that isn't in the form.
 *
 * Also a longer text for the listing portals (imot.bg, alo.bg): a title and a plain, factual description.
 */

const SYSTEM_PROMPT = `You write social media captions for real estate listing videos in Bulgaria (Facebook, Instagram, TikTok).

Rules:
- 3 to 5 short lines, 35-60 words in total. Line breaks between lines, no blank lines.
- First line: a hook naming the property type and place, and the price if given.
- Then the most attractive facts, one idea per line. Use only facts given in the property details. Never invent features, views, distances, renovations or condition.
- At most 3 emojis in total, only at the start of a line, and only plain ones (🏡 📍 📐 ✨ 🔑).
- End with a short invitation to book a viewing (no phone number: it is added after your text).
- No hashtags, no quotation marks, no headings, no links.
- Output only the caption text.`;

/** Where a post goes: each gets its own length, tone and number of hashtags. */
export type Channel = "facebook" | "instagram" | "tiktok";
export const CHANNELS: Channel[] = ["facebook", "instagram", "tiktok"];

const CHANNEL_RULES: Record<Channel, string> = {
  facebook: `This caption is for a Facebook post. Override the length rule: 4 to 6 short lines, 45-80 words. A friendly, informative tone; the reader may share it with family.`,
  instagram: `This caption is for Instagram (a Reel or a carousel). The first line is a hook of at most 8 words, because only it shows before "more". Then 3 to 5 short lines, 35-60 words in total. Up to 4 emojis.`,
  tiktok: `This caption is for TikTok. Override the length rule: 1 or 2 short lines, at most 22 words in total, punchy, like a spoken hook. Name the type, the place and the price if given. At most 2 emojis. No invitation line.`,
};
/** How many hashtags each channel gets: few on Facebook, many on Instagram. */
const TAG_COUNT: Record<Channel, number> = { facebook: 4, instagram: 14, tiktok: 5 };

export async function generateCaption(
  p: Property,
  agency: Agency,
  lang: Lang,
  channel: Channel = "facebook",
): Promise<{ caption: string; source: "claude" | "template"; note?: string }> {
  const tail = contactLine(agency, lang) + "\n\n" + hashtags(p, agency, lang, channel).join(" ");
  const fallback = () => (channel === "tiktok" ? templateCaption(p, lang).split("\n")[0] : templateCaption(p, lang));
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return { caption: `${fallback()}\n\n${tail}`, source: "template", note: "Няма ключ за AI (ANTHROPIC_API_KEY): използван е шаблонен текст." };
  }
  const client = new Anthropic();
  const language = lang === "bg" ? "Bulgarian" : "English (for foreign buyers)";
  try {
    const response = await client.beta.messages.create({
      model: process.env.SCRIPT_MODEL || "claude-opus-5-5",
      max_tokens: 4000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: `${SYSTEM_PROMPT}\n\n${CHANNEL_RULES[channel]}`,
      messages: [{ role: "user", content: `Write the caption in ${language}.\n\nProperty details:\n${describe(p, agency)}` }],
    });
    if (response.stop_reason === "refusal") {
      return { caption: `${fallback()}\n\n${tail}`, source: "template", note: "AI не върна текст: използван е шаблонен текст." };
    }
    const text = response.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .replace(/#[\p{L}\p{N}_]+/gu, "") // hashtags are ours
      .replace(/\n{2,}/g, "\n")
      .trim();
    if (!text) throw new Error("empty response");
    return { caption: `${text}\n\n${tail}`, source: "claude" };
  } catch (err) {
    const msg = err instanceof Anthropic.APIError ? `API error ${err.status}` : String(err);
    return { caption: `${fallback()}\n\n${tail}`, source: "template", note: `AI не отговори (${msg}): използван е шаблонен текст.` };
  }
}

// ---------- text for the portals ----------

const PORTAL_PROMPT = `You write property listing texts for Bulgarian real estate portals (imot.bg, alo.bg).

Output format:
- First line: a title of at most 60 characters: the property type, the neighbourhood or city, and one key fact (size or rooms). No price, no exclamation marks.
- Then a blank line, then the description.

Description rules:
- 3 or 4 short paragraphs, 110-200 words in total, separated by blank lines.
- Use only facts given in the property details. Never invent features, views, distances, condition, furnishing, renovation, parking, documents or legal status. If the agent's description is given, keep all its facts and rewrite it clearly; do not add to it.
- Open with the type, place and size. Then the layout and rooms, then the building (floor, construction, year) and anything else given, then the price.
- Plain, factual, professional tone. No emojis, no hashtags, no capital-letter words, no exclamation marks, no links, no phone numbers (contact details are added after your text).
- End with one short sentence inviting the reader to arrange a viewing.
- Write numbers as digits (this text is read, not spoken).
- Output only the title and the description.`;

export async function generatePortalText(
  p: Property,
  agency: Agency,
  lang: Lang,
): Promise<{ caption: string; source: "claude" | "template"; note?: string }> {
  const tail = portalContact(agency, lang);
  const fallback = (note: string) => ({ caption: [templatePortal(p, lang, !tail), tail].filter(Boolean).join("\n\n"), source: "template" as const, note });
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) return fallback("Няма ключ за AI (ANTHROPIC_API_KEY): използван е шаблонен текст.");
  const client = new Anthropic();
  const language = lang === "bg" ? "Bulgarian" : "English (for foreign buyers)";
  try {
    const response = await client.beta.messages.create({
      model: process.env.SCRIPT_MODEL || "claude-opus-5-5",
      max_tokens: 4000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: PORTAL_PROMPT,
      messages: [{ role: "user", content: `Write the listing text in ${language}.\n\nProperty details:\n${describe(p, agency)}` }],
    });
    if (response.stop_reason === "refusal") return fallback("AI не върна текст: използван е шаблонен текст.");
    const text = response.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .replace(/#[\p{L}\p{N}_]+/gu, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (!text) throw new Error("empty response");
    return { caption: [text, tail].filter(Boolean).join("\n\n"), source: "claude" };
  } catch (err) {
    const msg = err instanceof Anthropic.APIError ? `API error ${err.status}` : String(err);
    return fallback(`AI не отговори (${msg}): използван е шаблонен текст.`);
  }
}

function portalContact(a: Agency, lang: Lang): string {
  const who = a.name.trim();
  const phone = a.phone.trim();
  if (!who && !phone) return "";
  if (lang === "bg") return `За оглед и повече информация: ${[phone, who].filter(Boolean).join(", ")}.`;
  return `For viewings and more information: ${[phone, who].filter(Boolean).join(", ")}.`;
}

/** A plain listing text from the form alone, when the AI isn't available. */
export function templatePortal(p: Property, lang: Lang, invite = true): string {
  const place = placeLine(p);
  const price = formatPrice(p.priceEur);
  const size = formatSize(p.sizeM2);
  const bg = lang === "bg";
  const type = cap((p.type || (bg ? "имот" : "property")).trim());
  const title = [type, place ? (bg ? `${vuv(place)} ${place}` : `in ${place}`) : "", size ? `, ${bg ? size : size.replace("м²", "m²")}` : ""].filter(Boolean).join(" ").replace(" ,", ",");
  const facts = [
    bg ? size : size.replace("м²", "m²"),
    p.rooms.trim(),
    p.floor.trim() && (bg ? `етаж ${p.floor.trim()}` : `floor ${p.floor.trim()}`),
    p.construction.trim() && (bg ? `строителство: ${p.construction.trim()}` : `construction: ${p.construction.trim()}`),
  ].filter(Boolean);
  const body = [
    p.description.trim(),
    facts.length ? cap(facts.join(", ")) + "." : "",
    price && (bg ? `Цена: ${price}.` : `Price: ${price}.`),
    invite ? (bg ? "Свържете се с нас, за да уговорим оглед." : "Contact us to arrange a viewing.") : "",
  ].filter(Boolean);
  return [title, ...body].join("\n\n");
}

function contactLine(a: Agency, lang: Lang): string {
  const who = a.name.trim();
  const phone = a.phone.trim();
  if (lang === "bg") return phone ? `📞 За оглед: ${phone}${who ? ` / ${who}` : ""}` : who ? `📞 За оглед: ${who}` : "📞 Свържете се с нас за оглед.";
  return phone ? `📞 Viewings: ${phone}${who ? ` / ${who}` : ""}` : who ? `📞 Viewings: ${who}` : "📞 Contact us to arrange a viewing.";
}

export function templateCaption(p: Property, lang: Lang): string {
  const place = placeLine(p);
  const price = formatPrice(p.priceEur);
  const size = formatSize(p.sizeM2);
  const lines: string[] = [];
  if (lang === "bg") {
    const type = cap((p.type || "имот").trim());
    lines.push(`🏡 ${type}${place ? ` ${vuv(place)} ${place}` : ""}${price ? `: ${price}` : ""}`);
    const facts = [size, p.rooms.trim(), p.floor.trim() ? `етаж ${p.floor.trim()}` : "", p.construction.trim()].filter(Boolean);
    if (facts.length) lines.push(`📐 ${facts.join(" / ")}`);
    lines.push("Разгледайте видеото и ни пишете за оглед.");
  } else {
    const type = cap((p.type || "property").trim());
    lines.push(`🏡 ${type}${place ? ` in ${place}` : ""}${price ? `: ${price}` : ""}`);
    const facts = [size.replace("м²", "m²"), p.rooms.trim(), p.floor.trim() ? `floor ${p.floor.trim()}` : "", p.construction.trim()].filter(Boolean);
    if (facts.length) lines.push(`📐 ${facts.join(" / ")}`);
    lines.push("Watch the video and message us to book a viewing.");
  }
  return lines.join("\n");
}

// ---------- hashtags ----------

const LAT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p",
  р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sht", ъ: "a", ь: "y", ю: "yu", я: "ya",
};
const latin = (s: string) =>
  [...s].map((ch) => {
    const l = LAT[ch.toLowerCase()];
    if (l === undefined) return ch;
    return ch === ch.toLowerCase() ? l : l[0].toUpperCase() + l.slice(1);
  }).join("");

/** "Каменица 2" -> "#Каменица2"; drops punctuation; empty when nothing is left. */
function tag(s: string): string {
  const words = s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!words.length) return "";
  return "#" + words.map((w, i) => (i === 0 ? w : w[0].toUpperCase() + w.slice(1))).join("");
}

export function hashtags(p: Property, a: Agency, lang: Lang, channel: Channel = "facebook"): string[] {
  const city = p.city.trim().replace(/^(гр\.|с\.)\s*/, "");
  const hoods = p.neighbourhood.split("/").map((s) => s.trim()).filter(Boolean);
  const type = p.type.trim().toLowerCase();
  const kind = /апартамент|мезонет|студио/.test(type) ? "апартамент" : /къща|вила/.test(type) ? "къща" : "";
  const out =
    lang === "bg"
      ? channel === "tiktok"
        ? [city && tag(`имоти ${city}`), "#имоти", ...hoods.map(tag), kind && `#${kind}`, "#имотиБългария"]
        : [
            "#имоти",
            "#недвижимиимоти",
            city && tag(city),
            city && tag(`имоти ${city}`),
            ...hoods.map(tag),
            type && tag(type.replace(/\s+/g, "")),
            kind && `#${kind}`,
            a.name && tag(a.name),
            // Instagram: more general tags, still only true of any listing.
            ...(channel === "instagram" ? ["#имотиБългария", "#брокер", "#оглед", "#нов дом", "#жилище", city && tag(`${kind || "имот"} ${city}`)] : []),
          ]
      : [
          "#realestate",
          "#propertyforsale",
          "#bulgariarealestate",
          city && tag(latin(city)),
          ...hoods.map((h) => tag(latin(h))),
          kind && (kind === "къща" ? "#house" : "#apartment"),
          a.name && tag(latin(a.name)),
          ...(channel === "instagram" ? ["#bulgaria", "#realtor", "#househunting", "#newhome", "#property"] : []),
        ];
  return [...new Set(out.filter((t): t is string => !!t && t.length > 2).map((t) => t.replace(/\s+/g, "")))].slice(0, TAG_COUNT[channel]);
}

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
