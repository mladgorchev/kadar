/**
 * Banners for a property's life: Нова оферта, Ексклузивно, Намалена цена, Ден на отворените врати, Резервиран,
 * Продаден, Отдаден. One still image in the agency's colours, font
 * and logo, drawn in the browser on a canvas (the preview is the file that is downloaded).
 *
 * Four layouts: "photo" (one photo over the whole image, a status block, text at the bottom), "collage" (a large
 * photo with a corner ribbon, a coloured band with the title, a row of facts and two more photos, a contact bar),
 * and "minimal" and "premium" (lib/banner-looks.ts), which match the video layouts of the same name.
 * Every corner is square and photos run to the edges: rounded boxes read as a template, not a brand.
 * Two sizes: "post" 1080×1350 (4:5, Facebook and Instagram feed) and "story" 1080×1920 (9:16, Stories, TikTok).
 */
import { formatPrice } from "./format";
import { drawMinimal, drawPremium, type Sheet } from "./banner-looks";
import type { VideoLayout } from "./style";

export type BannerKind = "new" | "exclusive" | "reduced" | "openhouse" | "reserved" | "sold" | "rented";
export type BannerLayout = "photo" | "collage" | "minimal" | "premium";
export type BannerFormat = "post" | "story";

/** In the order of a property's life. */
export const BANNER_KINDS: { key: BannerKind; label: string }[] = [
  { key: "new", label: "Нова оферта" },
  { key: "exclusive", label: "Ексклузивно" },
  { key: "reduced", label: "Намалена цена" },
  { key: "openhouse", label: "Ден на отворените врати" },
  { key: "reserved", label: "Резервиран" },
  { key: "sold", label: "Продаден" },
  { key: "rented", label: "Отдаден" },
];

/** What the banner shows on its pill: the price (with the old one crossed out for "reduced"), the date, or nothing (a tick). */
export function bannerPill(kind: BannerKind): "price" | "date" | null {
  if (kind === "new" || kind === "exclusive" || kind === "reduced") return "price";
  if (kind === "openhouse") return "date";
  return null;
}
export const BANNER_LAYOUTS: { key: BannerLayout; label: string }[] = [
  { key: "photo", label: "Голяма снимка" },
  { key: "collage", label: "Колаж" },
  { key: "minimal", label: "Минимален" },
  { key: "premium", label: "Премиум" },
];

/** The banner layout that goes with the agency's video layout (Марка → Изглед на видеото). */
export const bannerLayoutFor = (v: VideoLayout | undefined): BannerLayout => (v === "minimal" || v === "premium" ? v : "photo");
export const BANNER_FORMATS: { key: BannerFormat; label: string; w: number; h: number }[] = [
  { key: "post", label: "Публикация 4:5", w: 1080, h: 1350 },
  { key: "story", label: "Story 9:16", w: 1080, h: 1920 },
];

export interface BannerInput {
  kind: BannerKind;
  layout: BannerLayout;
  format: BannerFormat;
  title: string;
  type: string; // апартамент, къща… (for продаден / продадена / продадено)
  place: string; // "Лазур, Бургас"
  facts: string[]; // "92 м²", "3-стаен", "ет. 4"…
  oldPrice: number | null; // for "reduced"
  newPrice: number | null; // the price for "new", "exclusive" and "reduced"
  when: string; // for "openhouse": "Събота, 10 януари, 11:00–14:00"
  photos: HTMLImageElement[]; // cover first; up to 3 are used
  logo: HTMLImageElement | null;
  agencyName: string;
  phone: string;
  /** The agent's name when the agency shows the agent's contact (then `phone` is theirs). */
  agent?: string;
  brandColor: string;
  accentColor: string; // "" = a colour for the status
  headFont: string; // CSS family of the agency's heading font
  headWeight: number;
  bodyFont: string; // CSS family for the small text
  tag: string | null; // "Създадено с Огледом" on the free plan
}

// ---------- words ----------

/** Продаден / продадена / продадено (and резервиран…), by the property type's last word (имот, апартамент: masculine). */
export function statusWord(kind: BannerKind, type: string): string {
  if (kind === "reduced") return "НАМАЛЕНА ЦЕНА";
  if (kind === "new") return "НОВА ОФЕРТА";
  if (kind === "exclusive") return "ЕКСКЛУЗИВНО";
  if (kind === "openhouse") return "ОТВОРЕНИ ВРАТИ";
  const base = kind === "sold" ? "ПРОДАДЕН" : kind === "rented" ? "ОТДАДЕН" : "РЕЗЕРВИРАН";
  const last = type.trim().toLowerCase().split(/\s+/).pop() ?? "";
  if (/[ая]$/.test(last)) return `${base}А`;
  if (/[ое]$/.test(last)) return `${base}О`;
  return base;
}

/** The small line above the title and the contact call at the bottom. */
export function bannerLines(kind: BannerKind, agent?: string): { kicker: string; call: string; pillLabel: string } {
  const l = linesOf(kind);
  return agent?.trim() ? { ...l, call: callWith(l.call, agent) } : l;
}

/** „За оглед: Мария Иванова“, „Продавате имот? Обадете се на Мария Иванова“. */
export function callWith(call: string, agent: string): string {
  const name = agent.trim().slice(0, 28);
  return /Обадете се$/.test(call) ? `${call} на ${name}` : `${call}: ${name}`;
}

function linesOf(kind: BannerKind): { kicker: string; call: string; pillLabel: string } {
  switch (kind) {
    case "sold":
      return { kicker: "Благодарим за доверието!", call: "Продавате имот? Обадете се", pillLabel: "" };
    case "rented":
      return { kicker: "Благодарим за доверието!", call: "Отдавате имот? Обадете се", pillLabel: "" };
    case "reserved":
      return { kicker: "Имотът е резервиран", call: "Търсите подобен имот? Обадете се", pillLabel: "" };
    case "new":
      return { kicker: "Нова оферта", call: "За оглед", pillLabel: "Цена" };
    case "exclusive":
      return { kicker: "Само при нас", call: "За оглед", pillLabel: "Цена" };
    case "openhouse":
      return { kicker: "Ден на отворените врати", call: "Запишете се за оглед", pillLabel: "Кога" };
    default:
      return { kicker: "Нова цена", call: "За оглед", pillLabel: "Нова цена" };
  }
}

const DEFAULT_STATUS: Record<BannerKind, string> = {
  new: "#1f9d63",
  exclusive: "#7b3fc4",
  reduced: "#f07a32",
  openhouse: "#0f8b8d",
  reserved: "#c98a12",
  sold: "#d4372c",
  rented: "#2563c9",
};

/** The pill's text, or "" when there's nothing to show (then the kicker line is drawn instead). */
function pillText(b: BannerInput): string {
  const p = bannerPill(b.kind);
  if (p === "price") return b.newPrice ? formatPrice(b.newPrice) : "";
  if (p === "date") return b.when.trim();
  return "";
}

// ---------- colour ----------

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0x1e5aa8;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** White or near-black text, whichever reads better on `bg`. */
export const inkOn = (bg: string) => (lum(bg) > 0.42 ? "#15201b" : "#ffffff");
/** `hex` mixed with white (t>0) or black (t<0). */
export function shade(hex: string, t: number): string {
  const [r, g, b] = rgb(hex);
  const to = t > 0 ? 255 : 0;
  const k = Math.abs(t);
  const c = (v: number) => Math.round(v + (to - v) * k);
  return `rgb(${c(r)}, ${c(g)}, ${c(b)})`;
}

// ---------- drawing helpers ----------

export type Ctx = CanvasRenderingContext2D;

/** A box path. Corners are square on every banner and slide; `r` is kept so callers read as before. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.rect(x, y, w, h);
}

/** The photo cropped to fill the box (like CSS object-fit: cover), with rounded corners. */
export function cover(ctx: Ctx, img: HTMLImageElement | undefined, x: number, y: number, w: number, h: number, r: number, fallback: string) {
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.clip();
  if (img && img.naturalWidth) {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * s;
    const ih = img.naturalHeight * s;
    ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  } else {
    ctx.fillStyle = fallback;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

export const font = (weight: number, size: number, family: string) => `${weight} ${Math.round(size)}px ${family.includes(",") || family.startsWith('"') ? family : `"${family}"`}`;

/** The largest size from `max` down to `min` at which `text` fits in `width`. */
export function fit(ctx: Ctx, text: string, weight: number, family: string, width: number, max: number, min: number): number {
  let s = max;
  for (; s > min; s -= 2) {
    ctx.font = font(weight, s, family);
    if (ctx.measureText(text).width <= width) break;
  }
  ctx.font = font(weight, s, family);
  return s;
}

/** Words into at most `lines` lines of `width`; the last one ends in "…" if it doesn't all fit. Uses ctx.font. */
function wrap(ctx: Ctx, text: string, width: number, lines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width <= width || !cur) cur = t;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  if (out.length <= lines) return out;
  const kept = out.slice(0, lines);
  let last = `${kept[lines - 1]} ${out.slice(lines).join(" ")}`;
  while (last.length > 1 && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1).trimEnd();
  kept[lines - 1] = `${last}…`;
  return kept;
}

/** A title of up to `lines` lines, as large as fits between `max` and `min`. Returns its size and lines. */
export function fitBlock(ctx: Ctx, text: string, weight: number, family: string, width: number, lines: number, max: number, min: number) {
  for (let s = max; s >= min; s -= 2) {
    ctx.font = font(weight, s, family);
    const ls = wrap(ctx, text, width, 99);
    if (ls.length <= lines && ls.every((l) => ctx.measureText(l).width <= width)) return { size: s, lines: ls };
  }
  ctx.font = font(weight, min, family);
  return { size: min, lines: wrap(ctx, text, width, lines) };
}

export function text(ctx: Ctx, s: string, x: number, y: number, color: string, align: CanvasTextAlign = "left", baseline: CanvasTextBaseline = "alphabetic") {
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(s, x, y);
}

/** Old price crossed out. */
function struck(ctx: Ctx, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "left") {
  text(ctx, s, x, y, color, align);
  const w = ctx.measureText(s).width;
  const x0 = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(3, size * 0.08);
  ctx.beginPath();
  ctx.moveTo(x0 - 4, y - size * 0.32);
  ctx.lineTo(x0 + w + 4, y - size * 0.32);
  ctx.stroke();
}

/** The logo on a white rounded card, or the agency's name if there's no logo. Returns the card's width. */
export function logoCard(ctx: Ctx, b: Pick<BannerInput, "logo" | "agencyName" | "bodyFont">, x: number, y: number, h: number, maxW: number, alignRight = false): number {
  const pad = Math.round(h * 0.2);
  let w: number;
  if (b.logo && b.logo.naturalWidth) {
    const ih = h - pad * 2;
    const iw = Math.min(maxW - pad * 2, (b.logo.naturalWidth / b.logo.naturalHeight) * ih);
    const dh = (b.logo.naturalHeight / b.logo.naturalWidth) * iw;
    w = iw + pad * 2;
    const x0 = alignRight ? x - w : x;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.18)";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#fff";
    rr(ctx, x0, y, w, h, h * 0.28);
    ctx.fill();
    ctx.restore();
    ctx.drawImage(b.logo, x0 + pad, y + (h - dh) / 2, iw, dh);
    return w;
  }
  if (!b.agencyName.trim()) return 0;
  fit(ctx, b.agencyName, 700, b.bodyFont, maxW - pad * 2, h * 0.42, h * 0.26);
  w = ctx.measureText(b.agencyName).width + pad * 2;
  const x0 = alignRight ? x - w : x;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.18)";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#fff";
  rr(ctx, x0, y, w, h, h * 0.28);
  ctx.fill();
  ctx.restore();
  text(ctx, b.agencyName, x0 + pad, y + h / 2 + 1, "#15201b", "left", "middle");
  return w;
}

// ---------- layouts ----------

/** One photo over the whole image, a round badge, the text at the bottom on a dark fade. */
function drawPhoto(ctx: Ctx, b: BannerInput, W: number, H: number) {
  const status = b.accentColor || DEFAULT_STATUS[b.kind];
  const story = b.format === "story";
  const m = 64;
  cover(ctx, b.photos[0], 0, 0, W, H, 0, shade(b.brandColor, -0.3));

  // Fades so white text reads on any photo.
  let g = ctx.createLinearGradient(0, 0, 0, 320);
  g.addColorStop(0, "rgba(0,0,0,0.38)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 320);
  const fadeTop = H * (story ? 0.42 : 0.3);
  g = ctx.createLinearGradient(0, fadeTop, 0, H);
  g.addColorStop(0, "rgba(8,14,11,0)");
  g.addColorStop(0.45, "rgba(8,14,11,0.62)");
  g.addColorStop(1, "rgba(8,14,11,0.9)");
  ctx.fillStyle = g;
  ctx.fillRect(0, fadeTop, W, H - fadeTop);

  // Stories: Instagram and TikTok cover the top and bottom with their own buttons.
  const top = story ? 170 : m;
  logoCard(ctx, b, m, top, 96, 380);

  // The status on a flat block at the top right, with a thin inner outline.
  {
    const word = statusWord(b.kind, b.type);
    const size = fit(ctx, word, b.headWeight, b.headFont, 470, 60, 30);
    const bw = ctx.measureText(word).width + 84;
    const bh = size + 72;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.25)";
    ctx.shadowBlur = 24;
    ctx.fillStyle = status;
    ctx.fillRect(W - m - bw, top, bw, bh);
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.lineWidth = 2;
    ctx.strokeRect(W - m - bw + 12, top + 12, bw - 24, bh - 24);
    ctx.font = font(b.headWeight, size, b.headFont);
    text(ctx, word, W - m - bw / 2, top + bh / 2 + 2, inkOn(status), "center", "middle");
  }

  // Bottom up: contact bar, then prices, title, place and facts.
  const { kicker, call } = bannerLines(b.kind, b.agent);
  const hasBar = !!(b.phone.trim() || b.agencyName.trim());
  const barH = hasBar ? 150 : 0;
  const barY = H - barH - (story ? 230 : hasBar ? 0 : 40);
  ctx.fillStyle = b.brandColor;
  if (!hasBar) {
    if (b.tag) {
      ctx.font = font(500, 20, b.bodyFont);
      text(ctx, b.tag, W - m, H - (story ? 230 : 30), "rgba(255,255,255,0.7)", "right");
    }
  } else if (story) {
    // The bar runs to the bottom edge; its text stays above the apps' buttons.
    ctx.fillRect(0, barY, W, H - barY);
  } else ctx.fillRect(0, barY, W, H - barY);
  const barInk = inkOn(b.brandColor);
  const sub = barInk === "#ffffff" ? "rgba(255,255,255,0.78)" : "rgba(21,32,27,0.7)";
  if (b.phone.trim()) {
    ctx.font = font(500, 30, b.bodyFont);
    text(ctx, call, m, barY + 58, sub);
    fit(ctx, b.phone, b.headWeight, b.headFont, W * 0.55, 54, 34);
    text(ctx, b.phone, m, barY + 114, barInk);
  }
  if (b.agencyName.trim()) {
    fit(ctx, b.agencyName, 700, b.bodyFont, W * 0.36, 32, 22);
    text(ctx, b.agencyName, W - m, barY + (b.tag ? 70 : 84), barInk, "right");
  }
  if (b.tag && hasBar) {
    ctx.font = font(500, 20, b.bodyFont);
    text(ctx, b.tag, W - m, barY + 112, sub, "right");
  }

  let y = barY - 56;
  const width = W - m * 2;
  if (b.facts.length) {
    ctx.font = font(600, 32, b.bodyFont);
    let x = m;
    for (const f of b.facts) {
      const w = ctx.measureText(f).width + 40;
      if (x + w > W - m) break;
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      rr(ctx, x, y - 50, w, 60, 30);
      ctx.fill();
      text(ctx, f, x + 20, y - 20 + 1, "#fff", "left", "middle");
      x += w + 12;
    }
    y -= 90;
  }
  if (b.place) {
    fit(ctx, b.place, 500, b.bodyFont, width, 38, 26);
    text(ctx, b.place, m, y, "rgba(255,255,255,0.86)");
    y -= 62;
  }
  const t = fitBlock(ctx, b.title, b.headWeight, b.headFont, width, 2, story ? 92 : 84, 50);
  for (let i = t.lines.length - 1; i >= 0; i--) {
    ctx.font = font(b.headWeight, t.size, b.headFont);
    text(ctx, t.lines[i], m, y, "#fff");
    y -= t.size * 1.14;
  }
  y -= 14;
  const pill = pillText(b);
  if (pill) {
    // The price (or the date) on a pill in the status colour; a lower price has the old one crossed out beside it.
    const isDate = bannerPill(b.kind) === "date";
    const ps = fit(ctx, pill, b.headWeight, b.headFont, isDate ? width - 56 : width * 0.6, isDate ? 56 : 76, isDate ? 30 : 44);
    const pw = ctx.measureText(pill).width + 56;
    const ph = ps * 1.45;
    ctx.fillStyle = status;
    rr(ctx, m, y - ph, pw, ph, ph / 2);
    ctx.fill();
    text(ctx, pill, m + 28, y - ph / 2 + 2, inkOn(status), "left", "middle");
    if (b.kind === "reduced" && b.oldPrice) {
      ctx.font = font(600, 44, b.bodyFont);
      struck(ctx, formatPrice(b.oldPrice), m + pw + 28, y - ph / 2 + 16, 44, "rgba(255,255,255,0.8)");
    }
  } else {
    // The thank-you line after a short bar in the status colour.
    ctx.fillStyle = status;
    rr(ctx, m, y - 26, 44, 10, 5);
    ctx.fill();
    ctx.font = font(600, 36, b.bodyFont);
    text(ctx, kicker, m + 62, y - 7, "#fff", "left", "middle");
  }
}

/** A large photo with a ribbon, a coloured card with the title, facts and two more photos, a contact bar. */
function drawCollage(ctx: Ctx, b: BannerInput, W: number, H: number) {
  const status = b.accentColor || DEFAULT_STATUS[b.kind];
  const story = b.format === "story";
  const m = 0; // edge to edge: the parts are split by thin lines of the background
  const gap = 8;
  const r = 0;
  ctx.fillStyle = shade(b.brandColor, 0.9);
  ctx.fillRect(0, 0, W, H);

  // Tiles under the card: the facts and up to two more photos (three without facts), none if there's nothing.
  const extra = b.photos.slice(1, b.facts.length ? 3 : 4);
  const tiles: ("facts" | HTMLImageElement)[] = [...(b.facts.length ? (["facts"] as const) : []), ...extra];
  // Heights: card, tiles, bar; the photo takes what's left. Stories keep clear of the apps' buttons.
  const top = 0;
  const bottom = story ? 210 : 0;
  const cardH = story ? 360 : 300;
  const tileH = tiles.length ? (story ? 330 : 240) : 0;
  const hasBar = !!(b.phone.trim() || b.agencyName.trim());
  const barH = hasBar ? 120 : 0;
  const tagH = b.tag ? 34 : 0;
  const photoH = H - top - bottom - cardH - (tileH ? tileH + gap : 0) - (hasBar ? barH + gap : 0) - gap - tagH;
  const innerW = W - m * 2;

  // Main photo with the ribbon across its top-left corner.
  cover(ctx, b.photos[0], m, top, innerW, photoH, r, shade(b.brandColor, -0.25));
  ctx.save();
  rr(ctx, m, top, innerW, photoH, r);
  ctx.clip();
  const d = 300; // distance of the ribbon's middle from the corner, along the diagonal
  ctx.translate(m + d / Math.SQRT2, top + d / Math.SQRT2);
  ctx.rotate(-Math.PI / 4);
  const band = 96;
  ctx.shadowColor = "rgba(0,0,0,0.3)";
  ctx.shadowBlur = 20;
  ctx.fillStyle = status;
  ctx.fillRect(-d * 1.6, -band / 2, d * 3.2, band);
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 3;
  ctx.strokeRect(-d * 1.6, -band / 2 + 10, d * 3.2, band - 20);
  const word = statusWord(b.kind, b.type);
  fit(ctx, word, b.headWeight, b.headFont, d * 1.45, 60, 28);
  text(ctx, word, 0, 3, inkOn(status), "center", "middle");
  ctx.restore();
  logoCard(ctx, b, W - m - 28, story ? 170 : top + 28, 88, 340, true);

  // Coloured card: kicker, title, place; for a lower price, the prices on the right, else a tick.
  let y = top + photoH + gap;
  ctx.fillStyle = b.brandColor;
  rr(ctx, m, y, innerW, cardH, r);
  ctx.fill();
  const ink = inkOn(b.brandColor);
  const soft = ink === "#ffffff" ? "rgba(255,255,255,0.78)" : "rgba(21,32,27,0.68)";
  const pad = 48;
  const pill = pillText(b);
  const isDate = bannerPill(b.kind) === "date";
  const reduced = !!pill && !isDate; // the price on the right instead of the tick
  const datePill = !!pill && isDate; // the date on a pill at the top of the card, no tick
  // With a price, measure it first: the title gets the rest of the width.
  const pillMax = innerW * 0.34;
  let priceW = 0;
  if (reduced) {
    fit(ctx, pill, b.headWeight, b.headFont, pillMax, 74, 40);
    priceW = ctx.measureText(pill).width + 48;
  }
  const textW = reduced ? innerW - pad * 2 - priceW - 36 : datePill ? innerW - pad * 2 : innerW - pad * 2 - 170;
  const { kicker, call, pillLabel } = bannerLines(b.kind, b.agent);
  let titleTop = y + 100;
  if (datePill) {
    const ds = fit(ctx, pill, b.headWeight, b.headFont, textW - 48, 46, 28);
    const dw = ctx.measureText(pill).width + 48;
    const dh = ds * 1.45;
    ctx.fillStyle = status;
    rr(ctx, m + pad, y + 36, dw, dh, dh / 2);
    ctx.fill();
    text(ctx, pill, m + pad + 24, y + 36 + dh / 2 + 2, inkOn(status), "left", "middle");
    titleTop = y + 36 + dh + 4;
  } else if (reduced) titleTop = y + 60;
  else {
    ctx.font = font(600, 30, b.bodyFont);
    text(ctx, kicker, m + pad, y + 70, soft);
  }
  // The title as large as fits above the place line, inside the card.
  const placeRoom = b.place ? 54 : 0;
  let t = fitBlock(ctx, b.title, b.headWeight, b.headFont, textW, 2, story ? 76 : 66, 36);
  for (let max = t.size; max > 36; max -= 2) {
    t = fitBlock(ctx, b.title, b.headWeight, b.headFont, textW, 2, max, 36);
    if (titleTop + t.size * 0.95 + (t.lines.length - 1) * t.size * 1.08 + placeRoom <= y + cardH - 36) break;
  }
  ctx.font = font(b.headWeight, t.size, b.headFont);
  t.lines.forEach((l, i) => text(ctx, l, m + pad, titleTop + t.size * 0.95 + i * t.size * 1.08, ink));
  if (b.place) {
    fit(ctx, b.place, 500, b.bodyFont, textW, 34, 24);
    text(ctx, b.place, m + pad, Math.min(y + cardH - 36, titleTop + t.size * 0.95 + (t.lines.length - 1) * t.size * 1.08 + placeRoom), soft);
  }
  if (!pill) {
    const R = 62;
    const cx = m + innerW - pad - R;
    const cy = y + cardH / 2;
    ctx.fillStyle = status;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    ctx.strokeStyle = inkOn(status);
    ctx.lineWidth = 12;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(cx - R * 0.42, cy + R * 0.02);
    ctx.lineTo(cx - R * 0.1, cy + R * 0.34);
    ctx.lineTo(cx + R * 0.44, cy - R * 0.3);
    ctx.stroke();
  }
  if (reduced) {
    const rx = m + innerW - pad;
    ctx.font = font(600, 28, b.bodyFont);
    text(ctx, pillLabel, rx, y + cardH / 2 - 62, soft, "right");
    const ps = fit(ctx, pill, b.headWeight, b.headFont, pillMax, 74, 40);
    const pw = ctx.measureText(pill).width + 48;
    const ph = ps * 1.4;
    ctx.fillStyle = status;
    rr(ctx, rx - pw, y + cardH / 2 - 40, pw, ph, ph / 2);
    ctx.fill();
    text(ctx, pill, rx - pw / 2, y + cardH / 2 - 40 + ph / 2 + 2, inkOn(status), "center", "middle");
    if (b.kind === "reduced" && b.oldPrice) {
      ctx.font = font(600, 36, b.bodyFont);
      struck(ctx, formatPrice(b.oldPrice), rx - 8, y + cardH / 2 - 40 + ph + 52, 36, soft, "right");
    }
  }

  // Row: facts and more photos.
  y += cardH + gap;
  const tileW = tiles.length ? (innerW - gap * (tiles.length - 1)) / tiles.length : 0;
  tiles.forEach((tile, i) => {
    const x = m + i * (tileW + gap);
    if (tile === "facts") {
      ctx.fillStyle = "#fff";
      rr(ctx, x, y, tileW, tileH, r);
      ctx.fill();
      const lines = b.facts.slice(0, 4);
      const lh = Math.min(64, (tileH - 60) / lines.length);
      lines.forEach((f, j) => {
        fit(ctx, f, 700, b.bodyFont, tileW - 64, Math.min(40, lh * 0.7), 22);
        text(ctx, f, x + 32, y + 30 + lh * (j + 0.5) + 4, "#15201b", "left", "middle");
      });
      ctx.fillStyle = status;
      rr(ctx, x + 32, y + tileH - 26, 56, 8, 4);
      ctx.fill();
    } else {
      cover(ctx, tile, x, y, tileW, tileH, r, shade(b.brandColor, 0.6));
    }
  });

  // Contact bar.
  if (tileH) y += tileH + gap;
  ctx.fillStyle = status;
  if (hasBar) {
    // In a story the bar runs to the bottom edge; its text stays above the apps' buttons.
    ctx.fillRect(m, y, innerW, story ? H - y : barH);
  } else y -= gap;
  const sInk = inkOn(status);
  if (b.phone.trim()) {
    ctx.font = font(600, 30, b.bodyFont);
    const callW = ctx.measureText(call).width;
    text(ctx, call, m + 40, y + barH / 2 + 2, sInk, "left", "middle");
    fit(ctx, b.phone, b.headWeight, b.headFont, innerW - callW - 120, 54, 30);
    text(ctx, b.phone, m + innerW - 40, y + barH / 2 + 3, sInk, "right", "middle");
  } else if (b.agencyName.trim()) {
    fit(ctx, b.agencyName, b.headWeight, b.headFont, innerW - 80, 50, 28);
    text(ctx, b.agencyName, W / 2, y + barH / 2 + 3, sInk, "center", "middle");
  }
  if (b.tag) {
    ctx.font = font(500, 20, b.bodyFont);
    text(ctx, b.tag, W / 2, y + barH + gap + tagH / 2, "rgba(21,32,27,0.55)", "center", "middle");
  }
}

/** Draws the banner on `canvas` (sized here). Fonts and images must already be loaded. */
export function drawBanner(canvas: HTMLCanvasElement, b: BannerInput) {
  const f = BANNER_FORMATS.find((x) => x.key === b.format) ?? BANNER_FORMATS[0];
  canvas.width = f.w;
  canvas.height = f.h;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, f.w, f.h);
  if (b.layout === "collage") drawCollage(ctx, b, f.w, f.h);
  else if (b.layout === "minimal") drawMinimal(ctx, sheetOf(b), f.w, f.h);
  else if (b.layout === "premium") drawPremium(ctx, sheetOf(b), f.w, f.h);
  else drawPhoto(ctx, b, f.w, f.h);
}

/** A banner's input for the minimal and premium looks. */
function sheetOf(b: BannerInput): Sheet {
  const { kicker, call } = bannerLines(b.kind, b.agent);
  const pill = bannerPill(b.kind);
  return {
    label: statusWord(b.kind, b.type),
    title: b.title,
    place: b.place,
    facts: b.facts,
    price: pill === "price" ? b.newPrice : null,
    oldPrice: b.kind === "reduced" ? b.oldPrice : null,
    date: pill === "date" ? b.when.trim() : "",
    kicker,
    call,
    phone: b.phone,
    agencyName: b.agencyName,
    logo: b.logo,
    photo: b.photos[0],
    brandColor: b.brandColor,
    accentColor: b.accentColor,
    headFont: b.headFont,
    headWeight: b.headWeight,
    bodyFont: b.bodyFont,
    tag: b.tag,
    story: b.format === "story",
    hint: "",
  };
}

/** An image for a canvas (CORS-enabled, so the canvas can be saved), or null if it doesn't load. */
export function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** File name for the download, e.g. "prodaden-tristaen-lazur.jpg". */
export function bannerFileName(kind: BannerKind, title: string): string {
  const map: Record<string, string> = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sht", ъ: "a", ь: "y", ю: "yu", я: "ya" };
  const slug = title
    .toLowerCase()
    .split("")
    .map((c) => map[c] ?? c)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const k = { new: "nova-oferta", exclusive: "ekskluzivno", reduced: "namalena-cena", openhouse: "otvoreni-vrati", reserved: "rezerviran", sold: "prodaden", rented: "otdaden" }[kind];
  return `${k}${slug ? `-${slug}` : ""}.jpg`;
}

/** A ready text for the post. */
export function bannerCaption(kind: BannerKind, b: { title: string; place: string; facts: string[]; oldPrice: number | null; newPrice: number | null; when?: string; phone: string; agencyName: string; agent?: string }): string {
  const what = [b.title, b.place].filter(Boolean).join(", ");
  const facts = b.facts.join(" · ");
  // With the agent's contact: „За оглед: Мария Иванова, 0888 123 456“.
  const phone = b.phone.trim() && b.agent?.trim() ? `${b.agent.trim()}, ${b.phone.trim()}` : b.phone.trim();
  const tags = ["#имоти", b.place.split(",").pop()?.trim() ? `#имоти${b.place.split(",").pop()!.trim().replace(/\s+/g, "")}` : ""].filter(Boolean).join(" ");
  const price = b.newPrice ? `Цена: ${formatPrice(b.newPrice)}.` : "";
  if (kind === "new") return [`Нова оферта! ${what}.`, facts, price, phone ? `За оглед: ${phone}` : "", tags].filter(Boolean).join("\n");
  if (kind === "exclusive") return [`Ексклузивно при нас! ${what}.`, facts, price, phone ? `За оглед: ${phone}` : "", tags].filter(Boolean).join("\n");
  if (kind === "openhouse")
    return [`Ден на отворените врати! ${what}.`, b.when?.trim() ? `Кога: ${b.when.trim()}.` : "", "Заповядайте да разгледате имота.", phone ? `Запишете се за оглед: ${phone}` : "", tags].filter(Boolean).join("\n");
  if (kind === "reserved") return [`Резервиран! ${what}.`, phone ? `Търсите подобен имот? Обадете ни се: ${phone}` : "", tags].filter(Boolean).join("\n");
  if (kind === "reduced") {
    const prices = b.oldPrice && b.newPrice ? `Нова цена: ${formatPrice(b.newPrice)} (беше ${formatPrice(b.oldPrice)}).` : b.newPrice ? `Нова цена: ${formatPrice(b.newPrice)}.` : "Нова, по-ниска цена.";
    return [`Намалена цена! ${what}.`, prices, facts, phone ? `За оглед: ${phone}` : "", tags].filter(Boolean).join("\n");
  }
  const done = kind === "sold" ? "Продаден" : "Отдаден";
  const ask = kind === "sold" ? "Мислите да продавате? Обадете ни се за безплатна оценка" : "Имате имот за отдаване под наем? Обадете ни се";
  return [`${done}! ${what}.`, "Благодарим на клиентите си за доверието.", phone ? `${ask}: ${phone}` : "", tags].filter(Boolean).join("\n");
}
