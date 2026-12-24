/**
 * A carousel post for a property: 1080×1350 slides (4:5, Facebook and Instagram feed) drawn in the browser on a
 * canvas, like the banners. A cover (the first photo, price, title, facts), the next photos with the agency's
 * logo, and a contact slide in the brand colour. Instagram and Facebook take up to 10 images in one post.
 * With the agency's Минимален or Премиум video layout, the slides are drawn in that look (lib/banner-looks.ts).
 */
import { cover, type Ctx, fit, fitBlock, font, inkOn, logoCard, rr, shade, text } from "./banner";
import { formatPrice } from "./format";
import { drawLookContact, drawLookPhoto, drawMinimal, drawPremium, type Sheet } from "./banner-looks";

export const SLIDE_W = 1080;
export const SLIDE_H = 1350;
/** Cover + photos + contact slide, at most this many in all. */
export const MAX_SLIDES = 10;

export interface CarouselInput {
  title: string;
  place: string;
  facts: string[];
  price: number | null;
  photos: HTMLImageElement[]; // cover first
  logo: HTMLImageElement | null;
  agencyName: string;
  phone: string;
  /** The agent's name when the agency shows the agent's contact (then `phone` is theirs). */
  agent?: string;
  brandColor: string;
  accentColor: string;
  headFont: string;
  headWeight: number;
  bodyFont: string;
  tag: string | null;
  lang: "bg" | "en";
  look?: "classic" | "minimal" | "premium";
}

export type Slide = { kind: "cover" } | { kind: "photo"; index: number } | { kind: "contact" };

/** The slides for these photos, `count` photos in all (the cover counts as the first). */
export function slidesFor(photoCount: number, count = photoCount): Slide[] {
  const n = Math.max(1, Math.min(count, photoCount, MAX_SLIDES - 1));
  const out: Slide[] = [{ kind: "cover" }];
  for (let i = 1; i < n; i++) out.push({ kind: "photo", index: i });
  out.push({ kind: "contact" });
  return out;
}

const W = SLIDE_W;
const H = SLIDE_H;
const M = 64;

const accent = (c: CarouselInput) => c.accentColor || c.brandColor;

function words(c: CarouselInput) {
  const agent = c.agent?.trim().slice(0, 28);
  return c.lang === "bg"
    ? { more: "Още снимки", viewing: "За оглед", like: "Харесва ли Ви?", call: agent ? `За оглед: ${agent}` : "Обадете се за оглед" }
    : { more: "More photos", viewing: "Viewings", like: "Like it?", call: agent ? `Viewings: ${agent}` : "Call to book a viewing" };
}

/** A small "→" swipe hint at the bottom right of the cover. */
function swipeHint(ctx: Ctx, c: CarouselInput, label: string) {
  ctx.font = font(600, 30, c.bodyFont);
  const w = ctx.measureText(label).width;
  const x = W - M;
  const y = H - 70;
  text(ctx, label, x - 56, y, "rgba(255,255,255,0.92)", "right", "middle");
  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x - 40, y);
  ctx.lineTo(x - 4, y);
  ctx.moveTo(x - 18, y - 14);
  ctx.lineTo(x - 4, y);
  ctx.lineTo(x - 18, y + 14);
  ctx.stroke();
  return w;
}

function drawCover(ctx: Ctx, c: CarouselInput) {
  cover(ctx, c.photos[0], 0, 0, W, H, 0, shade(c.brandColor, -0.3));
  let g = ctx.createLinearGradient(0, 0, 0, 300);
  g.addColorStop(0, "rgba(0,0,0,0.38)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 300);
  const fadeTop = H * 0.38;
  g = ctx.createLinearGradient(0, fadeTop, 0, H);
  g.addColorStop(0, "rgba(8,14,11,0)");
  g.addColorStop(0.5, "rgba(8,14,11,0.66)");
  g.addColorStop(1, "rgba(8,14,11,0.92)");
  ctx.fillStyle = g;
  ctx.fillRect(0, fadeTop, W, H - fadeTop);
  logoCard(ctx, c, M, M, 96, 380);

  const { more } = words(c);
  if (c.photos.length > 1) swipeHint(ctx, c, more);
  // Bottom up: facts, place, title, price.
  let y = H - 150;
  const width = W - M * 2;
  if (c.facts.length) {
    ctx.font = font(600, 32, c.bodyFont);
    let x = M;
    for (const f of c.facts) {
      const w = ctx.measureText(f).width + 40;
      if (x + w > W - M) break;
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      rr(ctx, x, y - 50, w, 60, 30);
      ctx.fill();
      text(ctx, f, x + 20, y - 20 + 1, "#fff", "left", "middle");
      x += w + 12;
    }
    y -= 90;
  }
  if (c.place) {
    fit(ctx, c.place, 500, c.bodyFont, width, 38, 26);
    text(ctx, c.place, M, y, "rgba(255,255,255,0.86)");
    y -= 62;
  }
  const t = fitBlock(ctx, c.title, c.headWeight, c.headFont, width, 2, 88, 50);
  for (let i = t.lines.length - 1; i >= 0; i--) {
    ctx.font = font(c.headWeight, t.size, c.headFont);
    text(ctx, t.lines[i], M, y, "#fff");
    y -= t.size * 1.14;
  }
  y -= 14;
  if (c.price) {
    const pr = formatPrice(c.price);
    const col = accent(c);
    const ps = fit(ctx, pr, c.headWeight, c.headFont, width * 0.6, 76, 44);
    const pw = ctx.measureText(pr).width + 56;
    const ph = ps * 1.45;
    ctx.fillStyle = col;
    rr(ctx, M, y - ph, pw, ph, ph / 2);
    ctx.fill();
    text(ctx, pr, M + 28, y - ph / 2 + 2, inkOn(col), "left", "middle");
  }
}

function drawPhotoSlide(ctx: Ctx, c: CarouselInput, index: number) {
  cover(ctx, c.photos[index], 0, 0, W, H, 0, shade(c.brandColor, -0.3));
  const g = ctx.createLinearGradient(0, H - 220, 0, H);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = g;
  ctx.fillRect(0, H - 220, W, 220);
  logoCard(ctx, c, M, H - M - 80, 80, 320);
}

function drawContact(ctx: Ctx, c: CarouselInput) {
  const bg = c.brandColor;
  const ink = inkOn(bg);
  const soft = ink === "#ffffff" ? "rgba(255,255,255,0.78)" : "rgba(21,32,27,0.68)";
  // On the brand colour, the price pill is in the second colour, or a light tint when there's none.
  const col = c.accentColor || "";
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const w = words(c);
  let y = 150;
  if (c.logo || c.agencyName.trim()) {
    // Centred logo card: measure it off-screen first.
    ctx.save();
    ctx.globalAlpha = 0;
    const lw = logoCard(ctx, c, 0, 0, 130, 620);
    ctx.restore();
    logoCard(ctx, c, (W - lw) / 2, y, 130, 620);
    y += 130 + 120;
  } else y += 80;

  ctx.font = font(600, 40, c.bodyFont);
  text(ctx, w.like, W / 2, y, soft, "center");
  y += 40;
  const t = fitBlock(ctx, c.title, c.headWeight, c.headFont, W - M * 2, 2, 80, 48);
  ctx.font = font(c.headWeight, t.size, c.headFont);
  t.lines.forEach((l) => {
    y += t.size * 1.12;
    text(ctx, l, W / 2, y, ink, "center");
  });
  if (c.place) {
    y += 76;
    fit(ctx, c.place, 500, c.bodyFont, W - M * 2, 40, 26);
    text(ctx, c.place, W / 2, y, soft, "center");
  }
  if (c.price) {
    y += 110;
    const pr = formatPrice(c.price);
    const ps = fit(ctx, pr, c.headWeight, c.headFont, W * 0.6, 80, 48);
    const pw = ctx.measureText(pr).width + 64;
    const ph = ps * 1.45;
    ctx.fillStyle = col || (ink === "#ffffff" ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.08)");
    rr(ctx, (W - pw) / 2, y - ph / 2 - 10, pw, ph, ph / 2);
    ctx.fill();
    text(ctx, pr, W / 2, y - 10 + 2, col ? inkOn(col) : ink, "center", "middle");
  }

  // The call to action on a white card at the bottom.
  const cardH = 250;
  const cardY = H - cardH - (c.tag ? 110 : 80);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.18)";
  ctx.shadowBlur = 30;
  ctx.fillStyle = "#fff";
  rr(ctx, M, cardY, W - M * 2, cardH, 36);
  ctx.fill();
  ctx.restore();
  ctx.font = font(600, 36, c.bodyFont);
  text(ctx, c.phone.trim() ? w.call : w.viewing, W / 2, cardY + 78, "#4a524e", "center");
  const contact = c.phone.trim() || c.agencyName.trim();
  if (contact) {
    fit(ctx, contact, c.headWeight, c.headFont, W - M * 2 - 80, 96, 48);
    text(ctx, contact, W / 2, cardY + 180, "#15201b", "center");
  }
  ctx.fillStyle = col || bg;
  rr(ctx, W / 2 - 50, cardY + cardH - 26, 100, 8, 4);
  ctx.fill();
  if (c.tag) {
    ctx.font = font(500, 22, c.bodyFont);
    text(ctx, c.tag, W / 2, H - 50, soft, "center", "middle");
  }
}

/** Draws one slide on `canvas` (sized here). Fonts and images must already be loaded. */
export function drawSlide(canvas: HTMLCanvasElement, c: CarouselInput, s: Slide) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, W, H);
  const look = c.look && c.look !== "classic" ? c.look : null;
  if (look) {
    const w = words(c);
    const sheet: Sheet = {
      label: "",
      title: c.title,
      place: c.place,
      facts: c.facts,
      price: c.price,
      oldPrice: null,
      date: "",
      kicker: "",
      call: c.phone.trim() ? w.call : w.viewing,
      phone: c.phone,
      agencyName: c.agencyName,
      logo: c.logo,
      photo: c.photos[s.kind === "photo" ? s.index : 0],
      brandColor: c.brandColor,
      accentColor: c.accentColor,
      headFont: c.headFont,
      headWeight: c.headWeight,
      bodyFont: c.bodyFont,
      tag: c.tag,
      story: false,
      hint: c.photos.length > 1 ? w.more : "",
    };
    if (s.kind === "cover") (look === "minimal" ? drawMinimal : drawPremium)(ctx, { ...sheet, tag: null }, W, H);
    else if (s.kind === "photo") drawLookPhoto(ctx, look, sheet, W, H, String(s.index + 1).padStart(2, "0"));
    else drawLookContact(ctx, look, sheet, W, H, w.like);
    return;
  }
  if (s.kind === "cover") drawCover(ctx, c);
  else if (s.kind === "photo") drawPhotoSlide(ctx, c, s.index);
  else drawContact(ctx, c);
}
