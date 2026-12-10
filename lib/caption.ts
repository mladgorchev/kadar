import Anthropic from "@anthropic-ai/sdk";
import { formatPrice, formatSize, placeLine, vuv } from "./format";
import { describe } from "./script";
import type { Agency, Lang, Property } from "./types";

/**
 * A ready-to-post caption for Facebook, Instagram and TikTok: a short text written by Claude
 * from the listing's facts, then the agency's contact line and hashtags, which are built here
 * so they never contain anything that isn't in the form.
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

export async function generateCaption(
  p: Property,
  agency: Agency,
  lang: Lang,
): Promise<{ caption: string; source: "claude" | "template"; note?: string }> {
  const tail = contactLine(agency, lang) + "\n\n" + hashtags(p, agency, lang).join(" ");
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return { caption: `${templateCaption(p, lang)}\n\n${tail}`, source: "template", note: "Няма ключ за AI (ANTHROPIC_API_KEY): използван е шаблонен текст." };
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
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: `Write the caption in ${language}.\n\nProperty details:\n${describe(p, agency)}` }],
    });
    if (response.stop_reason === "refusal") {
      return { caption: `${templateCaption(p, lang)}\n\n${tail}`, source: "template", note: "AI не върна текст: използван е шаблонен текст." };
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
    return { caption: `${templateCaption(p, lang)}\n\n${tail}`, source: "template", note: `AI не отговори (${msg}): използван е шаблонен текст.` };
  }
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

export function hashtags(p: Property, a: Agency, lang: Lang): string[] {
  const city = p.city.trim().replace(/^(гр\.|с\.)\s*/, "");
  const hoods = p.neighbourhood.split("/").map((s) => s.trim()).filter(Boolean);
  const type = p.type.trim().toLowerCase();
  const kind = /апартамент|мезонет|студио/.test(type) ? "апартамент" : /къща|вила/.test(type) ? "къща" : "";
  const out =
    lang === "bg"
      ? ["#имоти", "#недвижимиимоти", city && tag(city), city && tag(`имоти ${city}`), ...hoods.map(tag), type && tag(type.replace(/\s+/g, "")), kind && `#${kind}`, a.name && tag(a.name)]
      : ["#realestate", "#propertyforsale", "#bulgariarealestate", city && tag(latin(city)), ...hoods.map((h) => tag(latin(h))), kind && (kind === "къща" ? "#house" : "#apartment"), a.name && tag(latin(a.name))];
  return [...new Set(out.filter((t): t is string => !!t && t.length > 2))].slice(0, 10);
}

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
