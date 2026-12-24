import { promises as fs } from "fs";
import path from "path";
import { markdown } from "./blog";
import { PROPERTY_VIDEOS_CAP, PROPERTY_VIDEOS_DAYS, TRIAL_DAYS, TRIAL_PROPERTIES } from "./plans";

/**
 * The legal pages: content/legal/<slug>.md, with title, description and updated date in the header.
 * {{EMAIL}}, {{ADDRESS}} and the plan numbers are filled in from the settings, so they never go stale.
 * BUSINESS_ADDRESS is the postal address the pages must show; until it's set they say it is coming.
 */
export interface LegalDoc {
  title: string;
  description: string;
  updated: string;
  html: string;
}

const DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "content", "legal");

export const CONTACT = process.env.CONTACT_EMAIL?.trim() || process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "info@ogledom.bg";

export async function getLegal(slug: "usloviya" | "poveritelnost"): Promise<LegalDoc> {
  const raw = (await fs.readFile(path.join(DIR, `${slug}.md`), "utf8")).replace(/\r/g, "");
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(raw);
  const meta: Record<string, string> = {};
  if (m) for (const l of m[1].split("\n")) {
    const kv = /^(\w+):\s*(.*)$/.exec(l);
    if (kv) meta[kv[1]] = kv[2].trim();
  }
  const address = process.env.BUSINESS_ADDRESS?.trim() || "предстои да бъде добавен";
  const values: Record<string, string> = {
    EMAIL: `[${CONTACT}](mailto:${CONTACT})`,
    ADDRESS: address,
    TRIAL_DAYS: String(TRIAL_DAYS),
    TRIAL_PROPERTIES: String(TRIAL_PROPERTIES),
    CAP: String(PROPERTY_VIDEOS_CAP),
    CAP_DAYS: String(PROPERTY_VIDEOS_DAYS),
    RETENTION: String(Math.max(1, Number(process.env.PHOTO_RETENTION_DAYS ?? 90) || 90)),
  };
  const body = (m ? m[2] : raw).replace(/\{\{(\w+)\}\}/g, (all, k: string) => values[k] ?? all);
  return { title: meta.title ?? slug, description: meta.description ?? "", updated: meta.updated ?? "", html: markdown(body) };
}
