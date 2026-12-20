import Anthropic from "@anthropic-ai/sdk";
import { formatPrice, placeLine, spokenPriceBg, vuv } from "./format";
import type { Agency, Lang, Property } from "./types";

/** Longest script that still fits a 30-second video at a calm pace (about 2.1 words a second). */
const MAX_WORDS = 54;

const SYSTEM_PROMPT = `You write voiceover scripts for short real estate listing videos in Bulgaria.
The video is a slideshow of the real photos of one property, 20-30 seconds long, attached to a portal listing (imot.bg, alo.bg) or posted as a Reel/TikTok.

Rules:
- Write 40-52 words, never more than 52: about 19-25 seconds when read aloud at a calm pace. The finished video must stay under 30 seconds.
- Use only facts given in the property details. Never invent features, views, distances, renovations or condition. If a detail is missing, leave it out.
- Write every number as digits, never in words: area, rooms, floor, distances and years (e.g. "92 квадратни метра", "етаж 4 от 8"). The voice reads digits the way people say them; numbers spelled out in words sound stilted.
- Say the price once. In Bulgarian write it with the word for thousands or millions, e.g. "168 хиляди евро", "1 милион и 200 хиляди евро" (bare "168 000 евро" can be read in Russian). In English, "168,000 euros".
- Start with a hook that names the property type and place. End with a short call to action naming the agency and saying to call (do not read the phone number digit by digit; say "обадете се" / "call us").
- Plain spoken language, short sentences, no emojis, no hashtags, no headings, no quotation marks, no stage directions.
- Output only the script text.`;

export function describe(p: Property, agency: Agency): string {
  const lines = [
    `Title: ${p.title}`,
    `Type: ${p.type}`,
    `City: ${p.city}`,
    `Neighbourhood (квартал): ${p.neighbourhood}`,
    `Price: ${formatPrice(p.priceEur)}`,
    `Size: ${p.sizeM2 ? `${p.sizeM2} m²` : ""}`,
    `Rooms: ${p.rooms}`,
    `Floor: ${p.floor}`,
    `Construction type: ${p.construction}`,
    `Agent's description: ${p.description}`,
    `Agency name: ${agency.name}`,
  ];
  return lines.filter((l) => !l.endsWith(": ")).join("\n");
}

export async function generateScript(
  p: Property,
  agency: Agency,
  lang: Lang,
): Promise<{ script: string; source: "claude" | "template"; note?: string }> {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return { script: templateScript(p, agency, lang), source: "template", note: "Няма ключ за AI (ANTHROPIC_API_KEY): използван е шаблонен текст." };
  }

  const client = new Anthropic();
  const language = lang === "bg" ? "Bulgarian" : "English (for foreign buyers)";
  try {
    const messages: Anthropic.Beta.BetaMessageParam[] = [
      { role: "user", content: `Write the voiceover script in ${language}.\n\nProperty details:\n${describe(p, agency)}` },
    ];
    let text = "";
    // One retry if the script is too long for a 30-second video.
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await client.beta.messages.create({
        model: process.env.SCRIPT_MODEL || "claude-opus-5-5",
        max_tokens: 4000,
        output_config: { effort: "low" },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: SYSTEM_PROMPT,
        messages,
      });
      if (response.stop_reason === "refusal") {
        if (text) break; // keep the first, longer script
        return { script: templateScript(p, agency, lang), source: "template", note: "AI не върна текст: използван е шаблонен текст." };
      }
      const out = response.content
        .map((b) => (b.type === "text" ? b.text : ""))
        .join("")
        .trim();
      if (!out) break;
      text = out;
      const words = text.split(/\s+/).length;
      if (words <= MAX_WORDS) break;
      messages.push(
        { role: "assistant", content: response.content },
        { role: "user", content: `That is ${words} words, too long for a 30-second video. Rewrite it in at most ${MAX_WORDS - 4} words, keeping the same facts. Output only the script.` },
      );
    }
    if (!text) throw new Error("empty response");
    return { script: text, source: "claude" };
  } catch (err) {
    const msg = err instanceof Anthropic.APIError ? `API error ${err.status}` : String(err);
    return { script: templateScript(p, agency, lang), source: "template", note: `AI не отговори (${msg}): използван е шаблонен текст.` };
  }
}

/** Deterministic fallback so the app works without an LLM key. Uses only the given facts. */
export function templateScript(p: Property, agency: Agency, lang: Lang): string {
  const place = placeLine(p);
  const price = formatPrice(p.priceEur);
  const s: string[] = [];
  if (lang === "bg") {
    const type = (p.type || "имот").trim();
    s.push(`${cap(type)}${place ? ` ${vuv(place)} ${place}` : ""}.`);
    const facts: string[] = [];
    if (p.sizeM2) facts.push(`${p.sizeM2} квадратни метра`);
    if (p.rooms) facts.push(p.rooms);
    if (facts.length) s.push(`${cap(facts.join(", "))}.`);
    if (p.floor) s.push(`Етаж ${p.floor}.`);
    if (p.construction) s.push(`Строителство: ${p.construction}.`);
    if (p.description) s.push(firstSentences(p.description, 2));
    if (price) s.push(`Цена: ${spokenPriceBg(p.priceEur)}.`);
    s.push(`За оглед се обадете на ${agency.name || "нас"}.`);
  } else {
    const type = (p.type || "property").trim();
    s.push(`${cap(type)}${place ? ` in ${place}` : ""}.`);
    if (p.sizeM2) s.push(`${p.sizeM2} square metres${p.rooms ? `, ${p.rooms}` : ""}.`);
    if (p.floor) s.push(`Floor ${p.floor}.`);
    if (p.description) s.push(firstSentences(p.description, 2));
    if (price) s.push(`Price: ${price.replace("€", "euro")}.`);
    s.push(`To arrange a viewing, call ${agency.name || "us"}.`);
  }
  return s.join(" ").replace(/\s+/g, " ").trim();
}

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

function firstSentences(text: string, n: number): string {
  const parts = text.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]?/g) ?? [];
  let out = parts.slice(0, n).join(" ").trim();
  if (out && !/[.!?]$/.test(out)) out += ".";
  return out;
}
