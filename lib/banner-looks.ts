/**
 * The Минимален and Премиум looks for banners and carousel slides, to match the video layouts of the same name
 * (lib/render.ts). Класически is the banner's "photo" and "collage" layouts and the carousel's own slides.
 *
 * Минимален: a light page, the photo across the top, a tab in the brand colour over its lower edge with the status,
 * then the title, facts, a short accent line and the price, and a footer with the logo and phone.
 * Премиум: the photo over the whole sheet fading into near-black, everything centred, the status in a thin outlined
 * box, spaced capitals in a warm accent colour. Corners are square everywhere and photos run to the edges.
 */
import { cover, type Ctx, fit, fitBlock, font, inkOn, logoCard, rr, shade, text } from "./banner";
import { formatPrice } from "./format";

export type Look = "minimal" | "premium";

/** What a minimal or premium sheet shows; empty fields are left out. */
export interface Sheet {
  label: string; // status in capitals ("ПРОДАДЕН"), or "" for none
  title: string;
  place: string;
  facts: string[];
  price: number | null;
  oldPrice: number | null; // crossed out beside the price
  date: string; // instead of the price (open house)
  kicker: string; // instead of the price when there's neither (sold, rented, reserved)
  call: string; // "За оглед", "Продавате имот? Обадете се"
  phone: string;
  agencyName: string;
  logo: HTMLImageElement | null;
  photo: HTMLImageElement | undefined;
  brandColor: string;
  accentColor: string;
  headFont: string;
  headWeight: number;
  bodyFont: string;
  tag: string | null;
  story: boolean; // 9:16: keep clear of the apps' buttons at the top and bottom
  hint: string; // "Още снимки": a swipe hint on a carousel cover
}

export const DARK = "#121315";
const INK = "#15201b";
const SOFT = "#5d6561";
const PAPER = "#f6f5f2";

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The warm accent of the premium look: the agency's colour if it shows on black, else a soft gold (as in the video). */
export const premiumAccent = (brand: string, accent: string) => [accent, brand].find((c) => c && luminance(c) > 0.12) ?? "#c9a96e";
/** A colour that reads on the light page: the brand colour, or ink when it's too pale. */
const onPaper = (c: string) => (c && luminance(c) < 0.45 ? c : INK);

/** Capitals with extra space between letters (canvas letterSpacing isn't in every browser). Uses ctx.font. */
export function spaced(ctx: Ctx, s: string, x: number, y: number, gap: number, color: string, align: "left" | "center" | "right" = "left") {
  const chars = [...s];
  const w = chars.reduce((a, c) => a + ctx.measureText(c).width, 0) + gap * Math.max(0, chars.length - 1);
  let cx = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  for (const c of chars) {
    ctx.fillText(c, cx, y);
    cx += ctx.measureText(c).width + gap;
  }
  return w;
}
const spacedWidth = (ctx: Ctx, s: string, gap: number) => [...s].reduce((a, c) => a + ctx.measureText(c).width, 0) + gap * Math.max(0, [...s].length - 1);

/** The old price crossed out. */
function struck(ctx: Ctx, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign) {
  text(ctx, s, x, y, color, align);
  const w = ctx.measureText(s).width;
  const x0 = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(3, size * 0.07);
  ctx.beginPath();
  ctx.moveTo(x0 - 4, y - size * 0.32);
  ctx.lineTo(x0 + w + 4, y - size * 0.32);
  ctx.stroke();
}

/** The logo drawn plainly (no card) inside h × maxW, or the agency's name; returns its width. */
function plainLogo(ctx: Ctx, s: Sheet, x: number, yMid: number, h: number, maxW: number, color: string, align: "left" | "center" = "left") {
  if (s.logo && s.logo.naturalWidth) {
    const iw = Math.min(maxW, (s.logo.naturalWidth / s.logo.naturalHeight) * h);
    const ih = (s.logo.naturalHeight / s.logo.naturalWidth) * iw;
    ctx.drawImage(s.logo, align === "center" ? x - iw / 2 : x, yMid - ih / 2, iw, ih);
    return iw;
  }
  if (!s.agencyName.trim()) return 0;
  fit(ctx, s.agencyName, 700, s.bodyFont, maxW, h * 0.5, 22);
  text(ctx, s.agencyName, x, yMid, color, align, "middle");
  return ctx.measureText(s.agencyName).width;
}

// ---------- Минимален ----------

export function drawMinimal(ctx: Ctx, s: Sheet, W: number, H: number) {
  const m = 72;
  const top = s.story ? 170 : 48;
  const bottom = s.story ? 230 : 0;
  const width = W - m * 2;
  const brandInk = onPaper(s.brandColor);
  const accent = s.accentColor || s.brandColor;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // Footer first: its top is where the text must stop.
  const hasFoot = !!(s.phone.trim() || s.logo || s.agencyName.trim());
  const footH = hasFoot ? 130 : 0;
  const tagH = s.tag ? 40 : 0;
  const footTop = H - bottom - footH - tagH;

  // Measure the text block, then give the photo what's left.
  const t = fitBlock(ctx, s.title, s.headWeight, s.headFont, width, 2, s.story ? 80 : 68, 42);
  const titleH = t.size * 1.12 * t.lines.length;
  const factsLine = s.facts.join("   ·   ");
  const priceText = s.price ? formatPrice(s.price) : "";
  const priceSize = priceText ? 88 : s.date ? 52 : s.kicker ? 40 : 0;
  const block = 70 + titleH + (s.place ? 52 : 0) + (factsLine ? 52 : 0) + 44 + priceSize + 10;
  const photoH = Math.max(s.story ? 820 : 560, Math.min(s.story ? 1180 : 820, footTop - 40 - block));
  cover(ctx, s.photo, 0, 0, W, photoH, 0, shade(s.brandColor, 0.6));

  // Logo on a white card over the photo, a swipe hint opposite.
  logoCard(ctx, { logo: s.logo, agencyName: s.agencyName, bodyFont: s.bodyFont }, 48, top, 84, 340);
  if (s.hint) {
    ctx.font = font(600, 28, s.bodyFont);
    const hw = ctx.measureText(`${s.hint}  →`).width + 40;
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    rr(ctx, W - 48 - hw, top + 14, hw, 56, 28);
    ctx.fill();
    text(ctx, `${s.hint}  →`, W - 48 - hw / 2, top + 43, INK, "center", "middle");
  }

  // The status on a tab in the brand colour across the photo's lower edge.
  if (s.label) {
    ctx.font = font(700, 32, s.bodyFont);
    const tw = spacedWidth(ctx, s.label, 7);
    const tabH = 92;
    ctx.fillStyle = s.brandColor;
    ctx.fillRect(0, photoH - tabH / 2, m + tw + 56, tabH);
    spaced(ctx, s.label, m, photoH + 12, 7, inkOn(s.brandColor));
  }

  // Title, place, facts, accent line, price.
  let y = photoH + 70;
  ctx.font = font(s.headWeight, t.size, s.headFont);
  t.lines.forEach((l) => {
    y += t.size * 1.0;
    text(ctx, l, m, y, INK);
    y += t.size * 0.12;
  });
  if (s.place) {
    y += 50;
    fit(ctx, s.place, 500, s.bodyFont, width, 34, 24);
    text(ctx, s.place, m, y, SOFT);
  }
  if (factsLine) {
    y += 52;
    fit(ctx, factsLine, 600, s.bodyFont, width, 32, 22);
    text(ctx, factsLine, m, y, INK);
  }
  y += 34;
  ctx.fillStyle = accent;
  ctx.fillRect(m, y, 120, 6);
  y += 10;
  if (priceText) {
    const ps = fit(ctx, priceText, s.headWeight, s.headFont, width * 0.62, 88, 48);
    y += ps;
    text(ctx, priceText, m, y, brandInk);
    if (s.oldPrice) {
      const pw = ctx.measureText(priceText).width;
      ctx.font = font(600, 42, s.bodyFont);
      struck(ctx, formatPrice(s.oldPrice), m + pw + 32, y - 6, 42, SOFT, "left");
    }
  } else if (s.date) {
    const ds = fit(ctx, s.date, s.headWeight, s.headFont, width, 52, 30);
    y += ds + 6;
    text(ctx, s.date, m, y, brandInk);
  } else if (s.kicker) {
    ctx.font = font(600, 40, s.bodyFont);
    y += 46;
    text(ctx, s.kicker, m, y, brandInk);
  }

  // Footer: a hairline, the logo or name on the left, the call and phone on the right.
  if (hasFoot) {
    ctx.fillStyle = "rgba(21,32,27,0.14)";
    ctx.fillRect(m, footTop, width, 2);
    const mid = footTop + footH / 2 + 4;
    const lw = s.phone.trim() ? width * 0.4 : width;
    plainLogo(ctx, s, m, mid, 70, lw, INK);
    if (s.phone.trim()) {
      ctx.font = font(500, 26, s.bodyFont);
      text(ctx, s.call, W - m, mid - 20, SOFT, "right");
      fit(ctx, s.phone, s.headWeight, s.headFont, width * 0.55, 50, 30);
      text(ctx, s.phone, W - m, mid + 34, brandInk, "right");
    }
  }
  if (s.tag) {
    ctx.font = font(500, 20, s.bodyFont);
    text(ctx, s.tag, W / 2, H - bottom - 22, "rgba(21,32,27,0.5)", "center", "middle");
  }
}

// ---------- Премиум ----------

/** The photo over the whole sheet, darkening into near-black below, everything centred, spaced capitals. */
export function drawPremium(ctx: Ctx, s: Sheet, W: number, H: number) {
  const gold = premiumAccent(s.brandColor, s.accentColor);
  const top = s.story ? 170 : 64;
  const bottom = s.story ? 230 : 44;
  const cx = W / 2;
  const width = W - 160;

  // Footer and text measured first: the text sits as low as it can, the dark fade starts just above it.
  const hasFoot = !!s.phone.trim();
  const footH = hasFoot ? 120 : 0;
  const tagH = s.tag ? 36 : 0;
  const footTop = H - bottom - footH - tagH;
  const t = fitBlock(ctx, s.title, s.headWeight, s.headFont, width, 2, s.story ? 74 : 64, 40);
  const titleH = t.size * 1.14 * t.lines.length;
  const factsLine = s.facts.join("  ·  ").toUpperCase();
  const priceText = s.price ? formatPrice(s.price) : "";
  const priceH = priceText ? 100 + (s.oldPrice ? 48 : 0) : s.date ? 60 : s.kicker ? 46 : 0;
  const block = (s.label ? 110 : 0) + titleH + (s.place ? 58 : 0) + 46 + priceH + (factsLine ? 58 : 0);
  let y = Math.max(H * 0.36, footTop - 40 - block);

  cover(ctx, s.photo, 0, 0, W, H, 0, "#2a2c30");
  let g = ctx.createLinearGradient(0, 0, 0, top + 150);
  g.addColorStop(0, "rgba(18,19,21,0.45)");
  g.addColorStop(1, "rgba(18,19,21,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, top + 150);
  const fade = Math.max(0, y - 240);
  g = ctx.createLinearGradient(0, fade, 0, y + 60);
  g.addColorStop(0, "rgba(18,19,21,0)");
  g.addColorStop(1, "rgba(18,19,21,0.94)");
  ctx.fillStyle = g;
  ctx.fillRect(0, fade, W, y + 60 - fade);
  ctx.fillStyle = "rgba(18,19,21,0.94)";
  ctx.fillRect(0, y + 60, W, H - y - 60);

  // Header: the logo on a small white card (logos are made for light backgrounds), or the name in spaced capitals.
  if (s.logo && s.logo.naturalWidth) {
    ctx.save();
    ctx.globalAlpha = 0;
    const lw = logoCard(ctx, { logo: s.logo, agencyName: s.agencyName, bodyFont: s.bodyFont }, 0, 0, 76, 320);
    ctx.restore();
    logoCard(ctx, { logo: s.logo, agencyName: s.agencyName, bodyFont: s.bodyFont }, cx - lw / 2, top, 76, 320);
  } else if (s.agencyName.trim()) {
    ctx.font = font(600, 26, s.bodyFont);
    spaced(ctx, s.agencyName.toUpperCase(), cx, top + 40, 8, "#fff", "center");
  }
  if (s.hint) {
    ctx.font = font(600, 22, s.bodyFont);
    spaced(ctx, `${s.hint.toUpperCase()}  →`, W - 56, y - 30, 4, "#fff", "right");
  }

  // The status in a thin outlined box, then title, place, a short line, price, facts.
  if (s.label) {
    ctx.font = font(600, 28, s.bodyFont);
    const lw = spacedWidth(ctx, s.label, 10);
    ctx.strokeStyle = gold;
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - lw / 2 - 30, y, lw + 60, 64);
    spaced(ctx, s.label, cx, y + 42, 10, gold, "center");
    y += 110 - t.size * 0.2;
  }
  ctx.font = font(s.headWeight, t.size, s.headFont);
  t.lines.forEach((l) => {
    y += t.size * 1.14;
    text(ctx, l, cx, y, "#fff", "center");
  });
  if (s.place) {
    y += 56;
    fit(ctx, s.place, 500, s.bodyFont, width, 32, 22);
    text(ctx, s.place, cx, y, "#c3c6c9", "center");
  }
  y += 30;
  ctx.fillStyle = gold;
  ctx.fillRect(cx - 80, y, 160, 3);
  y += 16;
  if (priceText) {
    if (s.oldPrice) {
      y += 42;
      ctx.font = font(500, 36, s.bodyFont);
      struck(ctx, formatPrice(s.oldPrice), cx, y, 36, "#8d9195", "center");
    }
    const ps = fit(ctx, priceText, s.headWeight, s.headFont, width, 92, 50);
    y += ps + 4;
    text(ctx, priceText, cx, y, "#fff", "center");
  } else if (s.date) {
    const ds = fit(ctx, s.date, s.headWeight, s.headFont, width, 50, 28);
    y += ds + 8;
    text(ctx, s.date, cx, y, "#fff", "center");
  } else if (s.kicker) {
    ctx.font = font(500, 36, s.bodyFont);
    y += 44;
    text(ctx, s.kicker, cx, y, "#e6e7e8", "center");
  }
  if (factsLine) {
    y += 54;
    ctx.font = font(600, 26, s.bodyFont);
    let gap = 5;
    while (gap > 0 && spacedWidth(ctx, factsLine, gap) > width) gap--;
    if (spacedWidth(ctx, factsLine, gap) > width) fit(ctx, factsLine, 600, s.bodyFont, width, 26, 18);
    spaced(ctx, factsLine, cx, y, gap, "#a9adb0", "center");
  }

  // Footer: the call in spaced capitals and the phone.
  if (hasFoot) {
    ctx.font = font(600, 22, s.bodyFont);
    spaced(ctx, s.call.toUpperCase(), cx, footTop + 40, 7, gold, "center");
    fit(ctx, s.phone, s.headWeight, s.headFont, width, 52, 30);
    text(ctx, s.phone, cx, footTop + 100, "#fff", "center");
  }
  if (s.tag) {
    ctx.font = font(500, 20, s.bodyFont);
    text(ctx, s.tag, cx, H - bottom - 14, "rgba(255,255,255,0.45)", "center", "middle");
  }
}

// ---------- carousel slides in these looks ----------

/** A photo slide: minimal, the photo with a light strip and the logo; premium, the photo framed on black. */
export function drawLookPhoto(ctx: Ctx, look: Look, s: Sheet, W: number, H: number, n: string) {
  if (look === "minimal") {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, W, H);
    const strip = 130;
    cover(ctx, s.photo, 0, 0, W, H - strip, 0, shade(s.brandColor, 0.6));
    ctx.fillStyle = s.accentColor || s.brandColor;
    ctx.fillRect(72, H - strip, 120, 6);
    plainLogo(ctx, s, 72, H - strip / 2 + 4, 64, 420, INK);
    ctx.font = font(600, 28, s.bodyFont);
    text(ctx, n, W - 72, H - strip / 2 + 4, SOFT, "right", "middle");
    return;
  }
  const gold = premiumAccent(s.brandColor, s.accentColor);
  cover(ctx, s.photo, 0, 0, W, H, 0, "#2a2c30");
  const g = ctx.createLinearGradient(0, H - 300, 0, H);
  g.addColorStop(0, "rgba(18,19,21,0)");
  g.addColorStop(1, "rgba(18,19,21,0.85)");
  ctx.fillStyle = g;
  ctx.fillRect(0, H - 300, W, 300);
  ctx.fillStyle = gold;
  ctx.fillRect(W / 2 - 60, H - 128, 120, 3);
  ctx.font = font(600, 24, s.bodyFont);
  const name = s.agencyName.trim().toUpperCase();
  if (name) spaced(ctx, name, W / 2, H - 76, 8, "#fff", "center");
  ctx.font = font(500, 22, s.bodyFont);
  text(ctx, n, W - 56, H - 76, "rgba(255,255,255,0.7)", "right");
}

/** The last slide: who to call. */
export function drawLookContact(ctx: Ctx, look: Look, s: Sheet, W: number, H: number, like: string) {
  const dark = look === "premium";
  const gold = premiumAccent(s.brandColor, s.accentColor);
  const ink = dark ? "#fff" : INK;
  const soft = dark ? "#b9bcbf" : SOFT;
  const line = dark ? gold : s.accentColor || s.brandColor;
  const cx = W / 2;
  ctx.fillStyle = dark ? DARK : PAPER;
  ctx.fillRect(0, 0, W, H);
  let y = 170;
  if (s.logo || s.agencyName.trim()) {
    ctx.save();
    ctx.globalAlpha = 0;
    const lw = logoCard(ctx, { logo: s.logo, agencyName: s.agencyName, bodyFont: s.bodyFont }, 0, 0, 120, 560);
    ctx.restore();
    if (dark || !s.logo) logoCard(ctx, { logo: s.logo, agencyName: s.agencyName, bodyFont: s.bodyFont }, cx - lw / 2, y, 120, 560);
    else plainLogo(ctx, s, cx, y + 60, 120, 560, INK, "center");
    y += 120 + 140;
  } else y += 100;
  ctx.font = font(600, 30, s.bodyFont);
  if (dark) spaced(ctx, like.toUpperCase(), cx, y, 9, gold, "center");
  else text(ctx, like, cx, y, soft, "center");
  y += 20;
  const t = fitBlock(ctx, s.title, s.headWeight, s.headFont, W - 160, 2, 76, 44);
  ctx.font = font(s.headWeight, t.size, s.headFont);
  t.lines.forEach((l) => {
    y += t.size * 1.14;
    text(ctx, l, cx, y, ink, "center");
  });
  if (s.place) {
    y += 64;
    fit(ctx, s.place, 500, s.bodyFont, W - 160, 36, 24);
    text(ctx, s.place, cx, y, soft, "center");
  }
  y += 50;
  ctx.fillStyle = line;
  ctx.fillRect(cx - 80, y, 160, dark ? 3 : 6);
  if (s.price) {
    const pr = formatPrice(s.price);
    const ps = fit(ctx, pr, s.headWeight, s.headFont, W - 200, 88, 48);
    y += ps + 40;
    text(ctx, pr, cx, y, dark ? "#fff" : onPaper(s.brandColor), "center");
  }
  const contact = s.phone.trim() || s.agencyName.trim();
  const footY = H - (s.tag ? 150 : 120);
  if (contact) {
    ctx.font = font(600, 26, s.bodyFont);
    spaced(ctx, s.call.toUpperCase(), cx, footY - 100, 7, dark ? gold : soft, "center");
    fit(ctx, contact, s.headWeight, s.headFont, W - 160, 92, 44);
    text(ctx, contact, cx, footY, dark ? "#fff" : onPaper(s.brandColor), "center");
  }
  if (s.tag) {
    ctx.font = font(500, 22, s.bodyFont);
    text(ctx, s.tag, cx, H - 50, dark ? "rgba(255,255,255,0.45)" : "rgba(21,32,27,0.5)", "center", "middle");
  }
}
