import { existsSync, promises as fs } from "fs";
import path from "path";

/**
 * Blog posts: one Markdown file per post in content/blog/<slug>.md, with a small header:
 *   ---
 *   title: …
 *   description: …   (one or two sentences, for Google and the list)
 *   date: 2026-12-14
 *   cta_title: …     (optional: the closing box's heading and line, when the post leads to a tool of its own)
 *   cta_text: …
 *   ---
 * The body supports ## and ### headings, paragraphs, - and 1. lists, > quotes, **bold**, *italic*, [links](…)
 * and images on a line of their own: ![caption](/blog/img/name.webp) (the caption is also the alt text).
 * Posts are read when the site is built.
 */
export interface Post {
  slug: string;
  title: string;
  description: string;
  date: string;
  html: string;
  minutes: number;
  /** The post's drawing, public/blog/art/<slug>.svg, when there is one. */
  art: string | null;
  words: number;
  /** The closing box, when the post has its own (cta_title, cta_text in the header). */
  cta: { title: string; text: string } | null;
}

const DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "content", "blog");

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inline(s: string): string {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, text: string, href: string) => {
      const safe = /^(https?:\/\/|\/|#|mailto:)/.test(href) ? href : "#";
      const ext = /^https?:\/\//.test(safe) ? ' target="_blank" rel="noopener"' : "";
      return `<a href="${safe}"${ext}>${text}</a>`;
    });
}

/** Markdown (the small subset above) to HTML. */
export function markdown(md: string): string {
  const out: string[] = [];
  const lines = md.replace(/\r/g, "").split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = /^(#{2,3})\s+(.*)$/.exec(line);
    if (h) {
      const tag = h[1].length === 2 ? "h2" : "h3";
      const id = h[2].toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
      out.push(`<${tag} id="${esc(id)}">${inline(h[2])}</${tag}>`);
      i++;
      continue;
    }
    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const items: string[] = [];
      while (i < lines.length && (ordered ? /^\s*\d+\.\s+/ : /^\s*[-*]\s+/).test(lines[i])) {
        items.push(`<li>${inline(lines[i].replace(ordered ? /^\s*\d+\.\s+/ : /^\s*[-*]\s+/, ""))}</li>`);
        i++;
      }
      out.push(`<${ordered ? "ol" : "ul"}>${items.join("")}</${ordered ? "ol" : "ul"}>`);
      continue;
    }
    const img = /^!\[([^\]]*)\]\((\/[^)\s]+)\)\s*$/.exec(line);
    if (img) {
      const alt = esc(img[1]);
      out.push(`<figure><img src="${esc(img[2])}" alt="${alt}" loading="lazy" decoding="async" />${alt ? `<figcaption>${alt}</figcaption>` : ""}</figure>`);
      i++;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const q: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ""));
      out.push(`<blockquote><p>${inline(q.join(" "))}</p></blockquote>`);
      continue;
    }
    const p: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{2,3}\s|>\s?|\s*[-*]\s+|\s*\d+\.\s+|!\[)/.test(lines[i])) p.push(lines[i++]);
    out.push(`<p>${inline(p.join(" "))}</p>`);
  }
  return out.join("\n");
}

function parse(slug: string, raw: string): Post {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(raw.replace(/\r/g, ""));
  const meta: Record<string, string> = {};
  if (m) for (const l of m[1].split("\n")) {
    const kv = /^(\w+):\s*(.*)$/.exec(l);
    if (kv) meta[kv[1]] = kv[2].trim();
  }
  const body = m ? m[2] : raw;
  const words = body.split(/\s+/).filter(Boolean).length;
  return {
    slug,
    title: meta.title || slug,
    description: meta.description || "",
    date: meta.date || "",
    html: markdown(body),
    minutes: Math.max(1, Math.round(words / 200)),
    art: existsSync(path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "blog", "art", `${slug}.svg`)) ? `/blog/art/${slug}.svg` : null,
    words,
    cta: meta.cta_title ? { title: meta.cta_title, text: meta.cta_text || "" } : null,
  };
}

/** Out on the site: dated today or earlier (Bulgarian time). Later dates are scheduled. */
export const isOut = (p: Post) => !!p.date && p.date <= new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Sofia" });

/** The posts that are out, newest first; with `scheduled`, the coming ones too. */
export async function getPosts(scheduled = false): Promise<Post[]> {
  const files = await fs.readdir(DIR).catch(() => [] as string[]);
  const posts = await Promise.all(
    files.filter((f) => /^[a-z0-9-]+\.md$/.test(f)).map(async (f) => parse(f.replace(/\.md$/, ""), await fs.readFile(path.join(DIR, f), "utf8"))),
  );
  return posts.filter((p) => p.date && (scheduled || isOut(p))).sort((a, b) => b.date.localeCompare(a.date) || b.slug.localeCompare(a.slug));
}

export async function getPost(slug: string): Promise<Post | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  const raw = await fs.readFile(path.join(DIR, `${slug}.md`), "utf8").catch(() => null);
  if (!raw) return null;
  const post = parse(slug, raw);
  // A link to a post that isn't out yet shows as plain text until that post's day.
  const coming = new Set((await getPosts(true)).filter((p) => !isOut(p)).map((p) => p.slug));
  if (coming.size) post.html = post.html.replace(/<a href="\/blog\/([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/a>/g, (all, s: string, text: string) => (coming.has(s) ? text : all));
  return post;
}

export const dateBg = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("bg-BG", { day: "numeric", month: "long", year: "numeric" });
