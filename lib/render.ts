import { existsSync, promises as fs } from "fs";
import path from "path";
import { factsLine, formatPrice, placeLine } from "./format";
import { FFMPEG, probeMedia, run } from "./proc";
import { buildAss, type Overlay } from "./subtitles";
import { BRAND_FONTS } from "./fonts";
import type { VideoLayout } from "./style";
import type { Agency, RenderRequest, VoiceResult } from "./types";

export const W = 1080;
export const H = 1920;
const FPS = 30;
const XFADE = 0.5; // crossfade between photos
const END_CARD = 3.2; // seconds
const MIN_END_CARD = 2.0; // shortened down to this to keep a slightly long video within 30 s
const VOICE_DELAY = 0.4; // voice starts after the first frame settles
const MAX_TOTAL = 30; // alo.bg accepts uploaded videos up to 30 s
const MIN_PER_PHOTO = 2.2;
/**
 * The 4:5 feed version (1080×1350) is cut from the 9:16 video: everything that matters sits between these lines
 * (price band from 200, subtitles end at 1360, end card down to the tag at about 1460), the rest is blurred photo.
 */
export const FEED = { w: 1080, h: 1350, y: 160 };

export { APP_NAME } from "./brand";
import { madeWith } from "./brand";

/** Bundled fonts (DejaVu plus the brand heading fonts in lib/fonts.ts, all with Cyrillic), so text looks the same locally and on Vercel. */
const FONTS_DIR = process.env.FONTS_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "fonts");

function ffColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  return m ? `0x${m[1]}` : "0x1e6fd9";
}

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0.3;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** Readable text colour on a background: dark on light colours, white otherwise. */
const textOn = (bg: string) => (luminance(bg) > 0.45 ? "#1c1c1c" : "#ffffff");

/** Contrast ratio between two colours (1..21). */
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** The agency's colours and fonts, with its per-part choices (style) and safe defaults for older jobs. */
function brandStyle(agency: Agency) {
  const brand = agency.brandColor;
  const accent = agency.accentColor && /^#[0-9a-f]{6}$/i.test(agency.accentColor) ? agency.accentColor : "";
  const font = BRAND_FONTS[agency.font ?? "default"] ?? BRAND_FONTS.default;
  const s = agency.style ?? {};
  const layout: VideoLayout = s.layout ?? "classic";
  const body = s.bodyFont ? BRAND_FONTS[s.bodyFont] ?? null : null;
  const priceBg = s.priceBg || brand;
  const band = s.factsBg || accent || ""; // "" = a dark see-through band
  // Premium: a near-black end card and background; its one colour is the brand's, if it shows on dark.
  const premiumAccent = [accent, brand].find((c) => c && luminance(c) > 0.12) ?? "#c9a96e";
  const endBg = layout === "premium" ? s.endBg || DARK : s.endBg || brand;
  // Words light up in a brand colour that stands out from white text; else a warm yellow.
  const highlight =
    s.subHighlight || (layout === "premium" ? premiumAccent : ([brand, accent].find((c) => c && luminance(c) > 0.2 && luminance(c) < 0.7) ?? "#ffd54a"));
  return {
    layout,
    premiumAccent,
    brand,
    accent,
    font,
    // Facts, place and "За оглед:": DejaVu Sans unless another font was picked (drawn regular, not bold).
    body: body ? { font: body.family, bold: body.bold, scale: body.scale, mid: body.mid } : { font: undefined, bold: false, scale: 1, mid: BRAND_FONTS.default.mid },
    priceBg,
    onPrice: s.priceText || textOn(priceBg),
    band,
    onBand: s.factsText || (band ? textOn(band) : "#ffffff"),
    endBg,
    onEnd: s.endText || textOn(endBg),
    // End card: "За оглед:" and a short rule in the second colour, when it shows on the end card's colour.
    endAccent: layout === "premium" ? (contrast(premiumAccent, endBg) >= 1.8 ? premiumAccent : "") : accent && contrast(accent, endBg) >= 1.8 ? accent : "",
    highlight,
  };
}

/** Premium's background. */
const DARK = "#121315";

/**
 * Where the photo sits in each layout. "full": the whole photo at the frame's width over a blurred copy (classic).
 * A window: the photo fills that rectangle, panning across it when the photo is much wider; the rest of the frame
 * is the blurred photo or a solid colour. All of it sits in the 4:5 feed cut (FEED, y 160–1510).
 */
type Geo = { kind: "full"; transition: string } | { kind: "window"; x: number; y: number; w: number; h: number; bg: "blur" | string; transition: string };
function geoFor(layout: VideoLayout): Geo {
  if (layout === "minimal") return { kind: "window", x: 0, y: 160, w: 1080, h: 1350, bg: "blur", transition: "slidedown" };
  if (layout === "premium") return { kind: "window", x: 60, y: 530, w: 960, h: 660, bg: DARK, transition: "fade" };
  return { kind: "full", transition: "smoothleft" };
}

async function probeSize(file: string): Promise<{ w: number; h: number }> {
  const { width, height } = await probeMedia(file);
  if (!width || !height) throw new Error(`Could not read image size of ${path.basename(file)}`);
  return { w: width, h: height };
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

export interface Plan {
  perPhoto: number;
  slideshow: number;
  endCard: number;
  total: number;
  warnings: string[];
}

/** Work out timings: the slideshow lasts as long as the voice, photos share it evenly. */
export function plan(photoCount: number, voiceDuration: number): Plan {
  const warnings: string[] = [];
  const n = photoCount;
  let endCard = END_CARD;
  let tail = 0.6; // pause after the last word before the end card
  // A voice a little too long: shorten the pause and the end card before giving up on 30 s.
  const over = voiceDuration + VOICE_DELAY + tail + END_CARD - XFADE - MAX_TOTAL;
  if (over > 0) {
    tail = Math.max(0.3, tail - over);
    endCard = Math.max(MIN_END_CARD, MAX_TOTAL - (voiceDuration + VOICE_DELAY + tail) + XFADE);
  }
  let slideshow = Math.max(voiceDuration + VOICE_DELAY + tail, n * MIN_PER_PHOTO - (n - 1) * XFADE, 6);
  const maxSlideshow = MAX_TOTAL - endCard + XFADE;
  if (slideshow > maxSlideshow + 1e-6) {
    if (voiceDuration + VOICE_DELAY + tail > maxSlideshow + 1e-6) {
      warnings.push(
        `Гласът е ${voiceDuration.toFixed(1)} сек., затова видеото е над 30 сек. alo.bg приема качени видеа до 30 сек.: съкратете текста.`,
      );
    } else {
      slideshow = maxSlideshow;
      warnings.push("Много снимки за 30 сек.: всяка се показва кратко. По-добре 6–10 снимки.");
    }
  }
  // n clips of length d overlapping by XFADE: n*d - (n-1)*XFADE = slideshow
  const perPhoto = (slideshow + (n - 1) * XFADE) / n;
  const total = slideshow + endCard - XFADE;
  return { perPhoto, slideshow, endCard, total, warnings };
}

const MAX_ZOOM = 1.1;

/** Pan across a photo wider than its window (window aspect fw:fh), alternating direction, with a gentle zoom. */
const PAN_SHARE = 0.6;
function panMotion(i: number, frames: number, fw: number, fh: number): { x: string; y: string; w: string; h: string } {
  const p = `(on/${Math.max(1, frames - 1)})`;
  const dir = i % 2 === 0 ? p : `(1-${p})`;
  const z = `pow(1.05,${p})`;
  const h = `(H/${z})`;
  const w = `(${h}*${fw}/${fh})`;
  const spare = `(W-${w})`;
  return { w, h, x: `(${spare}*(${(1 - PAN_SHARE) / 2}+${PAN_SHARE}*${dir}))`, y: `((H-${h})/2)` };
}
// The photo is scaled to this much larger than the frame before the camera moves over it,
// so at full zoom it is still downscaled (sharp), never upscaled.
const OVERSCAN = 1.12;

/**
 * Camera move for photo i: alternate zoom in, pan, zoom out, pan back, so the video doesn't
 * feel repetitive. Returns the visible window in the overscanned photo as `perspective`
 * expressions (W, H = its size, on = frame number). Unlike zoompan, perspective samples at
 * fractional pixel positions, so slow moves glide instead of stepping a pixel at a time.
 * Zoom is exponential (z = 1.1^p) so it looks like a constant speed.
 */
function motion(i: number, frames: number): { x: string; y: string; w: string; h: string } {
  const p = `(on/${Math.max(1, frames - 1)})`;
  const zoomIn = `pow(${MAX_ZOOM},${p})`;
  const zoomOut = `pow(${MAX_ZOOM},1-${p})`;
  const win = (z: string) => ({ w: `(W/${z})`, h: `(H/${z})` });
  const centred = (z: string) => ({ ...win(z), x: `((W-W/${z})/2)`, y: `((H-H/${z})/2)` });
  switch (i % 4) {
    case 0:
      return centred(zoomIn);
    case 1:
      return { ...win(String(MAX_ZOOM)), x: `((W-W/${MAX_ZOOM})*${p})`, y: `((H-H/${MAX_ZOOM})/2)` };
    case 2:
      return centred(zoomOut);
    default:
      return { ...win(String(MAX_ZOOM)), x: `((W-W/${MAX_ZOOM})*(1-${p}))`, y: `((H-H/${MAX_ZOOM})/2)` };
  }
}

/**
 * Pad music for when no track is supplied: a slow I–vi–IV–V progression of soft sines.
 * Generated, so it is royalty-free. Drop real royalty-free tracks into public/music to replace it.
 */
function synthMusicFilter(duration: number): string {
  const chords = [
    [220.0, 277.18, 329.63],
    [185.0, 220.0, 277.18],
    [146.83, 185.0, 220.0],
    [164.81, 207.65, 246.94],
  ];
  const sel = (k: number) =>
    `if(eq(c,0),${chords[0][k]},if(eq(c,1),${chords[1][k]},if(eq(c,2),${chords[2][k]},${chords[3][k]})))`;
  // c is the chord index; aevalsrc has no variables, so inline it.
  const c = "floor(mod(t,16)/4)";
  const f = (k: number) => sel(k).replace(/\bc\b/g, c);
  const env = "(0.55+0.45*sin(PI*mod(t,4)/4))";
  const expr = `0.09*${env}*(sin(2*PI*(${f(0)})*t)+0.8*sin(2*PI*(${f(1)})*t)+0.7*sin(2*PI*(${f(2)})*t)+0.5*sin(PI*(${f(0)})*t))`;
  return `aevalsrc='${expr}':s=44100:d=${duration.toFixed(2)},lowpass=f=1800,aecho=0.8:0.7:120|240:0.25|0.15`;
}

async function pickMusic(): Promise<string | null> {
  if (process.env.MUSIC_PATH && existsSync(process.env.MUSIC_PATH)) return process.env.MUSIC_PATH;
  const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "music");
  try {
    const files = (await fs.readdir(dir)).filter((f) => /\.(mp3|m4a|aac|wav|ogg)$/i.test(f));
    if (!files.length) return null;
    return path.join(dir, files[Math.floor(Math.random() * files.length)]);
  } catch {
    return null;
  }
}

const END_NAME_Y = { logo: 900, noLogo: 720 };

/**
 * All fixed text and shapes: price and facts during the slideshow, agency details on the end card. They come in
 * one after another (about 0.12 s apart), each fading in while it rises or slides into place, and leave together
 * just before the end card. Timings measured from polished property Reels; see docs/ideas.md.
 */
function overlays(req: RenderRequest, pl: Plan, still = false): Overlay[] {
  const showFrom = 0.3;
  const showUntil = pl.slideshow - XFADE;
  const endFrom = pl.slideshow - XFADE;
  const endUntil = pl.total + 1;
  const price = formatPrice(req.property.priceEur);
  const nameY = req.logoPath ? END_NAME_Y.logo : END_NAME_Y.noLogo;
  const st = brandStyle(req.agency);
  const head = { font: st.font.family, bold: st.font.bold };
  const hs = (size: number) => Math.round(size * st.font.scale);
  const body = { font: st.body.font, bold: false };
  const bs = (size: number) => Math.round(size * st.body.scale);
  // Lines are placed by the middle of their letters (cy), so every font sits the same way.
  const top = (cy: number, size: number, mid: number) => cy - size * mid;
  const hy = (cy: number, size: number) => top(cy, size, st.font.mid);
  const by = (cy: number, size: number) => top(cy, size, st.body.mid);
  const place = placeLine(req.property);
  const facts = factsLine(req.property, req.lang);
  // One part of the opening: starts `k` steps after the first, leaves with the rest before the end card.
  const at = (k: number) => ({ start: showFrom + k * 0.12, end: showUntil, fadeIn: 350, fadeOut: 300 });
  const grow = still ? undefined : 1500;
  const o: Overlay[] = [];

  if (st.layout === "minimal") {
    // A brand-colour panel slides in from the left over the photo; the text sits on it, left-aligned.
    const panelH = place ? 262 : 210;
    const tx = 64;
    const onPanel = st.onPrice;
    o.push(
      { ...at(0), text: "", y: 240, x: 0, size: 0, slideX: -120, color: st.priceBg, opacity: 0.9, box: { w: 780, h: panelH } },
      { ...at(1), text: price || req.property.type, y: hy(304, hs(86)), x: tx, size: hs(86), ...head, color: onPanel, rise: 26 },
      { ...at(2), text: "", y: 360, x: tx, size: 0, color: st.accent && contrast(st.accent, st.priceBg) >= 1.8 ? st.accent : onPanel, box: { w: 150, h: 5, grow } },
      { ...at(3), text: facts, y: by(404, bs(42)), x: tx, size: bs(42), ...body, color: onPanel, rise: 22 },
      { ...at(4), text: place, y: by(456, bs(38)), x: tx, size: bs(38), ...body, opacity: 0.9, color: onPanel, rise: 22 },
    );
  } else if (st.layout === "premium") {
    // Spaced capitals, the price, a thin line that draws itself, then the facts: centred above the framed photo.
    const acc = st.premiumAccent;
    o.push(
      { ...at(0), text: (req.property.type || "").toUpperCase(), y: by(240, bs(32)), size: bs(32), ...body, color: acc, spacing: 6, rise: 18 },
      { ...at(1), text: price, y: hy(330, hs(100)), size: hs(100), ...head, color: "#ffffff", rise: 26 },
      { ...at(2), text: "", y: 402, x: (W - 160) / 2, size: 0, color: acc, box: { w: 160, h: 3, grow } },
      { ...at(3), text: facts, y: by(450, bs(40)), size: bs(40), ...body, color: "#ffffff", opacity: 0.9, rise: 20 },
      { ...at(4), text: place, y: by(500, bs(36)), size: bs(36), ...body, color: "#ffffff", opacity: 0.7, rise: 20 },
    );
  } else {
    // Classic: the price band, then the facts band, slide in from the left; the text rises into them line by line.
    const factsH = place ? 170 : 96;
    o.push(
      { ...at(0), text: "", y: 200, x: 0, size: 0, slideX: -W, color: st.priceBg, opacity: 0.92, box: { w: W, h: 170 } },
      { ...at(1), text: "", y: 370, x: 0, size: 0, slideX: -W, color: st.band || "#000000", opacity: st.band ? 0.94 : 0.55, box: { w: W, h: factsH } },
      { ...at(2), text: price || req.property.type, y: hy(280, hs(92)), size: hs(92), ...head, color: st.onPrice, rise: 26 },
      { ...at(3), text: "", y: 352, x: (W - 180) / 2, size: 0, color: st.accent && contrast(st.accent, st.priceBg) >= 1.8 ? st.accent : st.onPrice, opacity: st.accent ? 1 : 0.6, box: { w: 180, h: 6, grow } },
      { ...at(4), text: facts, y: by(413, bs(48)), size: bs(48), ...body, color: st.onBand, rise: 22 },
      { ...at(5), text: place, y: by(481, bs(44)), size: bs(44), ...body, opacity: 0.9, color: st.onBand, rise: 22 },
    );
  }

  // The end card: name, „За оглед:“ and the phone come in one after another.
  const end = (k: number) => ({ start: endFrom + 0.25 + k * 0.15, end: endUntil, fadeIn: 400 });
  o.push(
    { ...end(0), text: req.agency.name, y: hy(nameY + 34, hs(72)), size: hs(72), ...head, color: st.onEnd, rise: 24 },
    { ...end(1), text: `${req.lang === "bg" ? "За оглед:" : "Viewings:"}${req.agency.agent ? ` ${req.agency.agent.slice(0, 28)}` : ""}`, y: by(nameY + 164, bs(50)), size: bs(50), ...body, opacity: st.endAccent ? 1 : 0.85, color: st.endAccent || st.onEnd, rise: 20 },
    { ...end(2), text: req.agency.phone, y: hy(nameY + 255, hs(96)), size: hs(96), ...head, color: st.onEnd, rise: 24 },
  );
  if (st.endAccent) o.push({ ...end(0.5), text: "", y: nameY + 112, x: (W - 140) / 2, size: 0, color: st.endAccent, box: { w: 140, h: 6, grow } });
  if (req.showTag) {
    // Inside the 4:5 cut (FEED), and above the apps' buttons at the bottom of Reels and Stories.
    o.push({ ...end(3), text: madeWith(req.lang), y: 1420, size: 36, opacity: 0.75, color: st.onEnd });
  }
  return o;
}

/**
 * Two still frames drawn exactly like the video: one during the slideshow (the layout's text and shapes, with a
 * subtitle line on the first photo) and the end card. For the brand page's preview; a second or two of CPU.
 * The slideshow frame is made by the video's own photo code, so the preview always matches the layout.
 * Without a photo, a neutral backdrop stands in for it. Outputs JPEGs at half size (540×960).
 */
export async function renderPreview(req: RenderRequest, workDir: string): Promise<{ show: string; end: string }> {
  const st = brandStyle(req.agency);
  const pl = plan(Math.max(1, req.photoPaths.length), 8);
  const all = overlays(req, pl, true);
  const cut = pl.slideshow - XFADE;
  // Show each part's text from 0 s; the frame is drawn at 1 s, after everything has come in.
  const at = 1.0;
  const retime = (o: Overlay) => ({ ...o, start: 0, end: 30 });
  const showText = all.filter((o) => o.start < cut).map(retime);
  const endText = all.filter((o) => o.start >= cut).map(retime);
  const sample = (req.lang === "bg" ? "Светъл апартамент с гледка" : "Bright flat with a view").split(" ");
  // The first words already lit up, as if being spoken.
  const words = sample.map((word, i) => ({ word, start: 0.2 + i * 0.25, end: 0.45 + i * 0.25 }));
  const assOpts = { offset: 0, highlight: st.highlight, width: W, height: H, marginV: 560 };
  await fs.writeFile(path.join(workDir, "show.ass"), buildAss(words, { ...assOpts, overlays: showText }), "utf8");
  await fs.writeFile(path.join(workDir, "end.ass"), buildAss([], { ...assOpts, overlays: endText }), "utf8");
  const subs = (f: string) => `subtitles=${f}:fontsdir='${FONTS_DIR}',scale=${W / 2}:${H / 2}`;
  const out = { show: path.join(workDir, "show.jpg"), end: path.join(workDir, "end.jpg") };

  // During the video: the first photo as a 1.2 s clip, the frame at 1 s.
  let photo = req.photoPaths[0];
  if (!photo) {
    photo = path.join(workDir, "backdrop.jpg");
    await run(FFMPEG, ["-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=0x6b6f6c:s=1600x1200:d=1", "-frames:v", "1", photo]);
  }
  const showArgs = ["-y", "-hide_banner", "-loglevel", "error"];
  const showFilters: string[] = [];
  const clip = await slideshow(showArgs, showFilters, [photo], Math.round(1.2 * FPS), 1.2, W, H, geoFor(st.layout));
  showFilters.push(`[${clip}]select='eq(n\,${Math.round(at * FPS)})',${subs("show.ass")}[v]`);
  showArgs.push("-filter_complex", showFilters.join(";"), "-map", "[v]", "-frames:v", "1", "-q:v", "3", out.show);

  // The end card
  const endArgs = ["-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", `color=c=${ffColor(st.endBg)}:s=${W}x${H}:d=1`];
  let endGraph = `[0:v]format=yuv420p`;
  if (req.logoPath) {
    endArgs.push("-i", req.logoPath);
    endGraph += `[base];[1:v]scale=640:420:force_original_aspect_ratio=decrease,format=rgba[logo];[base][logo]overlay=x=(W-w)/2:y=${END_NAME_Y.logo - 480},format=yuv420p`;
  }
  endGraph += `,setpts=PTS+${at}/TB,${subs("end.ass")}[v]`;
  endArgs.push("-filter_complex", endGraph, "-map", "[v]", "-frames:v", "1", "-q:v", "3", out.end);

  await Promise.all([run(FFMPEG, showArgs, { cwd: workDir }), run(FFMPEG, endArgs, { cwd: workDir })]);
  return out;
}

/**
 * Photo clips with a slow camera move, joined into one slideshow of size w×h by the layout's transition. In
 * "full" (classic) the whole photo sits at the frame's width over a blurred copy; in a window it fills that
 * rectangle (panning across a much wider photo) over a blurred copy or a solid colour.
 * Adds the photo inputs to `args`; returns the slideshow's label.
 */
async function slideshow(
  args: string[],
  filters: string[],
  photos: string[],
  frames: number,
  perPhoto: number,
  W: number,
  H: number,
  geo: Geo = { kind: "full", transition: "fade" },
): Promise<string> {
  const loop = `loop=loop=${frames - 1}:size=1:start=0,settb=AVTB,setpts=N/${FPS}/TB`;
  for (let i = 0; i < photos.length; i++) {
    args.push("-i", photos[i]);
    const { w, h } = await probeSize(photos[i]);
    let fw = W;
    let fh = Math.min(H, even((W * h) / w)); // full: the photo at the frame's width; a tall photo is cropped
    let srcW = even(fw * OVERSCAN);
    let srcH = even(fh * OVERSCAN);
    let m = motion(i, frames);
    let at = "x=0:y=(H-h)/2";
    if (geo.kind === "window") {
      fw = geo.w;
      fh = geo.h;
      at = `x=${geo.x}:y=${geo.y}`;
      if (w / h > (fw / fh) * 1.15) {
        // Much wider than the window: keep the whole width and pan across it.
        srcH = even(fh * OVERSCAN);
        srcW = even((srcH * w) / h);
        m = panMotion(i, frames, fw, fh);
      } else {
        srcW = even(fw * OVERSCAN);
        srcH = even(fh * OVERSCAN);
      }
    }
    const back =
      geo.kind === "window" && geo.bg !== "blur"
        ? `scale=${W}:${H},drawbox=x=0:y=0:w=iw:h=ih:color=${ffColor(geo.bg)}:t=fill`
        : `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=40:2,eq=brightness=-0.12:saturation=0.8`;
    filters.push(
      `[${i}:v]format=yuv420p,split[a${i}][b${i}]`,
      `[a${i}]${back},${loop}[bg${i}]`,
      `[b${i}]scale=${srcW}:${srcH}:force_original_aspect_ratio=increase:flags=lanczos,crop=${srcW}:${srcH},${loop},` +
        `perspective=eval=frame:interpolation=cubic:sense=source:` +
        `x0='${m.x}':y0='${m.y}':x1='${m.x}+${m.w}':y1='${m.y}':x2='${m.x}':y2='${m.y}+${m.h}':x3='${m.x}+${m.w}':y3='${m.y}+${m.h}',` +
        `scale=${fw}:${fh}:flags=bicubic[fg${i}]`,
      `[bg${i}][fg${i}]overlay=${at}:shortest=1,fps=${FPS},settb=AVTB,format=yuv420p,setsar=1[p${i}]`,
    );
  }

  // ---- Join the photos: a 0.5 s transition with movement (or a crossfade) ----
  let last = "p0";
  for (let i = 1; i < photos.length; i++) {
    const offset = i * (perPhoto - XFADE);
    const out = `x${i}`;
    filters.push(`[${last}][p${i}]xfade=transition=${geo.transition}:duration=${XFADE}:offset=${offset.toFixed(3)}[${out}]`);
    last = out;
  }
  return last;
}

export async function renderVideo(req: RenderRequest, voice: VoiceResult, workDir: string, outFile: string): Promise<{ duration: number; warnings: string[] }> {
  const photos = req.photoPaths;
  if (!photos.length) throw new Error("No photos");
  const pl = plan(photos.length, voice.duration);
  const frames = Math.round(pl.perPhoto * FPS);
  const st = brandStyle(req.agency);
  const highlight = st.highlight;

  const place = placeLine(req.property);
  const marginV = 560;
  await fs.writeFile(
    path.join(workDir, "subs.ass"),
    buildAss(voice.words, { offset: VOICE_DELAY, highlight, width: W, height: H, marginV, overlays: overlays(req, pl) }),
    "utf8",
  );

  const args: string[] = ["-y", "-hide_banner", "-loglevel", "error"];
  const filters: string[] = [];
  const last = await slideshow(args, filters, photos, frames, pl.perPhoto, W, H, geoFor(st.layout));
  // The bands, panels and lines are drawn with the text, in subs.ass, so they can move.
  filters.push(`[${last}]null[show]`);

  // ---- Branded end card ----
  const endIdx = photos.length;
  args.push("-f", "lavfi", "-t", pl.endCard.toFixed(2), "-i", `color=c=${ffColor(st.endBg)}:s=${W}x${H}:r=${FPS}`);
  let endChain = `[${endIdx}:v]format=yuv420p`;
  let nextInput = endIdx + 1;
  if (req.logoPath) {
    args.push("-i", req.logoPath);
    const logoIdx = nextInput++;
    filters.push(
      `[${logoIdx}:v]scale=640:420:force_original_aspect_ratio=decrease,format=rgba,` +
        `loop=loop=${Math.round(pl.endCard * FPS)}:size=1:start=0,settb=AVTB,setpts=N/${FPS}/TB[logo]`,
    );
  }
  endChain += `,fps=${FPS},settb=AVTB,setsar=1`;
  // The short rule between the agency name and "За оглед:" is in subs.ass, drawn as it comes in.
  if (req.logoPath) {
    filters.push(`${endChain}[endbase]`, `[endbase][logo]overlay=x=(W-w)/2:y=${END_NAME_Y.logo - 480}:shortest=1,format=yuv420p[end]`);
  } else {
    filters.push(`${endChain},format=yuv420p[end]`);
  }

  // ---- Slideshow → end card, then burn in subtitles ----
  filters.push(
    `[show][end]xfade=transition=fade:duration=${XFADE}:offset=${(pl.slideshow - XFADE).toFixed(3)}[joined]`,
    `[joined]subtitles=subs.ass:fontsdir='${FONTS_DIR}'[vout]`,
  );

  // ---- Audio: voiceover over quiet music, music comes up on the end card ----
  const total = pl.total;
  const voiceEnd = VOICE_DELAY + voice.duration;
  const music = await pickMusic();
  let musicLabel: string;
  if (music) {
    args.push("-stream_loop", "-1", "-i", music);
    musicLabel = `[${nextInput++}:a]`;
  } else {
    filters.push(`${synthMusicFilter(total + 1)}[synth]`);
    musicLabel = "[synth]";
  }
  const bed = voice.audioPath ? 0.12 : 0.35;
  filters.push(
    `${musicLabel}atrim=0:${total.toFixed(2)},asetpts=N/SR/TB,aformat=sample_rates=44100:channel_layouts=stereo,` +
      `volume='if(lt(t,${voiceEnd.toFixed(2)}),${bed},0.35)':eval=frame,` +
      `afade=t=in:d=0.6,afade=t=out:st=${Math.max(0, total - 1.5).toFixed(2)}:d=1.5[music]`,
  );
  if (voice.audioPath) {
    args.push("-i", voice.audioPath);
    const vIdx = nextInput++;
    const delayMs = Math.round(VOICE_DELAY * 1000);
    filters.push(
      `[${vIdx}:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=${delayMs}|${delayMs},volume=1.0[voice]`,
      `[voice][music]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.95[aout]`,
    );
  } else {
    filters.push(`[music]anull[aout]`);
  }

  const graphFile = path.join(workDir, "graph.txt");
  await fs.writeFile(graphFile, filters.join(";\n"), "utf8");
  args.push(
    "-filter_complex_script", "graph.txt",
    "-map", "[vout]", "-map", "[aout]",
    "-t", total.toFixed(2),
    "-r", String(FPS),
    "-c:v", "libx264", "-preset", process.env.X264_PRESET || "veryfast", "-crf", "21", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "160k",
    "-movflags", "+faststart",
    outFile,
  );
  await run(FFMPEG, args, { cwd: workDir });
  return { duration: total, warnings: pl.warnings };
}

/** The 4:5 copy for the Facebook and Instagram feed, cut from the finished 9:16 video; the sound is copied as is. */
export async function cropToFeed(inFile: string, outFile: string): Promise<void> {
  await run(FFMPEG, [
    "-y", "-hide_banner", "-loglevel", "error",
    "-i", inFile,
    "-vf", `crop=${FEED.w}:${FEED.h}:0:${FEED.y}`,
    "-c:v", "libx264", "-preset", process.env.X264_PRESET || "veryfast", "-crf", "21", "-pix_fmt", "yuv420p",
    "-c:a", "copy",
    "-movflags", "+faststart",
    outFile,
  ]);
}

/** Square size for the listing sites' copy: alo.bg shows uploaded video at up to 1080×1080. */
export const LISTING = { w: 1080, h: 1080 };

/**
 * The copy for listing sites (alo.bg, imot.bg): the same photos, camera moves and voice, but no
 * phone, name, price band, subtitles or end card. alo.bg's terms forbid contact details in a
 * listing's video (7.14) and added labels or graphic elements (7.13). Square, up to 30 s.
 */
export async function renderListingVideo(photos: string[], voice: VoiceResult, workDir: string, outFile: string): Promise<void> {
  if (!photos.length) throw new Error("No photos");
  const pl = plan(photos.length, voice.duration);
  const frames = Math.round(pl.perPhoto * FPS);
  const total = Math.min(MAX_TOTAL, pl.slideshow);
  const args: string[] = ["-y", "-hide_banner", "-loglevel", "error"];
  const filters: string[] = [];
  const last = await slideshow(args, filters, photos, frames, pl.perPhoto, LISTING.w, LISTING.h);
  filters.push(`[${last}]fade=t=out:st=${Math.max(0, total - 0.8).toFixed(2)}:d=0.8[vout]`);

  let nextInput = photos.length;
  const voiceEnd = VOICE_DELAY + voice.duration;
  const music = await pickMusic();
  let musicLabel: string;
  if (music) {
    args.push("-stream_loop", "-1", "-i", music);
    musicLabel = `[${nextInput++}:a]`;
  } else {
    filters.push(`${synthMusicFilter(total + 1)}[synth]`);
    musicLabel = "[synth]";
  }
  const bed = voice.audioPath ? 0.12 : 0.35;
  filters.push(
    `${musicLabel}atrim=0:${total.toFixed(2)},asetpts=N/SR/TB,aformat=sample_rates=44100:channel_layouts=stereo,` +
      `volume='if(lt(t,${voiceEnd.toFixed(2)}),${bed},0.3)':eval=frame,` +
      `afade=t=in:d=0.6,afade=t=out:st=${Math.max(0, total - 1.2).toFixed(2)}:d=1.2[music]`,
  );
  if (voice.audioPath) {
    args.push("-i", voice.audioPath);
    const vIdx = nextInput++;
    const delayMs = Math.round(VOICE_DELAY * 1000);
    filters.push(
      `[${vIdx}:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=${delayMs}|${delayMs},volume=1.0[voice]`,
      `[voice][music]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.95[aout]`,
    );
  } else {
    filters.push(`[music]anull[aout]`);
  }
  await fs.writeFile(path.join(workDir, "graph-listing.txt"), filters.join(";\n"), "utf8");
  args.push(
    "-filter_complex_script", "graph-listing.txt",
    "-map", "[vout]", "-map", "[aout]",
    "-t", total.toFixed(2),
    "-r", String(FPS),
    "-c:v", "libx264", "-preset", process.env.X264_PRESET || "veryfast", "-crf", "22", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "128k",
    "-movflags", "+faststart",
    outFile,
  );
  await run(FFMPEG, args, { cwd: workDir });
}

/** Longest intro the agent can put before their videos. */
export const INTRO_MAX_SEC = 10;

/**
 * „Видео интро“: the agent's own short recording before the property video. The recording is cut to the 9:16 frame,
 * its sound evened out, and a name plate (name, agency, in the brand colour) shown along the bottom; then it fades
 * into the property video. Recordings without sound get silence. The listing sites' copy never gets it.
 */
export async function prependIntro(
  introFile: string,
  mainFile: string,
  workDir: string,
  outFile: string,
  plate: { name: string; agency: string; brandColor: string },
): Promise<void> {
  // 1. The intro alone, as 1080×1920 at 30 fps with stereo sound, at most INTRO_MAX_SEC long.
  const info = await run(FFMPEG, ["-hide_banner", "-i", introFile], { allowFail: true });
  const hasAudio = /Stream #[^\n]*Audio:/.test(info);
  const norm = path.join(workDir, "intro-norm.mp4");
  const a: string[] = ["-y", "-hide_banner", "-loglevel", "error", "-i", introFile];
  if (!hasAudio) a.push("-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo");
  a.push(
    "-t", String(INTRO_MAX_SEC),
    "-vf", `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=${FPS},setsar=1,format=yuv420p`,
    "-af", "aformat=sample_rates=44100:channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11",
    "-map", "0:v:0", "-map", hasAudio ? "0:a:0" : "1:a:0",
    "-shortest",
    "-c:v", "libx264", "-preset", process.env.X264_PRESET || "veryfast", "-crf", "21",
    "-c:a", "aac", "-b:a", "160k",
    norm,
  );
  await run(FFMPEG, a, { cwd: workDir });
  const d = Math.min(INTRO_MAX_SEC, (await probeMedia(norm)).duration ?? INTRO_MAX_SEC);

  // 2. The name plate, drawn with libass like the rest of the text.
  const plateY = H - 660; // inside the 4:5 feed crop too
  const plates: Overlay[] = [];
  // Without a name in Профил the agency's name is the main line.
  const main = plate.name.trim() || plate.agency.trim();
  const sub = plate.name.trim() ? plate.agency.trim() : "";
  if (main) {
    plates.push(
      { start: 0.35, end: d - 0.2, text: "", x: 50, y: plateY - 26, size: 0, color: "#000000", opacity: 0.42, box: { w: 780, h: sub ? 202 : 148 }, fadeIn: 300 },
      { start: 0.4, end: d - 0.2, text: "", x: 70, y: plateY, size: 0, color: plate.brandColor, opacity: 0.94, box: { w: 12, h: sub ? 150 : 96 }, fadeIn: 300 },
      { start: 0.45, end: d - 0.2, text: main.slice(0, 40), x: 104, y: plateY - 6, size: 64, bold: true, slideX: -30, fadeIn: 350 },
    );
    if (sub) plates.push({ start: 0.6, end: d - 0.2, text: sub.slice(0, 40), x: 106, y: plateY + 80, size: 44, opacity: 0.92, slideX: -30, fadeIn: 350 });
  }
  await fs.writeFile(path.join(workDir, "intro.ass"), buildAss([], { offset: 0, highlight: "#ffffff", width: W, height: H, marginV: 0, overlays: plates }), "utf8");

  // 3. Intro → property video, with a short crossfade of picture and sound.
  const fade = 0.35;
  await run(
    FFMPEG,
    [
      "-y", "-hide_banner", "-loglevel", "error",
      "-i", norm, "-i", mainFile,
      "-filter_complex",
      `[0:v]subtitles=intro.ass:fontsdir='${FONTS_DIR}',settb=AVTB[iv];[1:v]fps=${FPS},setsar=1,format=yuv420p,settb=AVTB[mv];` +
        `[iv][mv]xfade=transition=fade:duration=${fade}:offset=${(d - fade).toFixed(3)}[v];` +
        `[0:a]aformat=sample_rates=44100:channel_layouts=stereo[ia];[1:a]aformat=sample_rates=44100:channel_layouts=stereo[ma];` +
        `[ia][ma]acrossfade=d=${fade}[a]`,
      "-map", "[v]", "-map", "[a]",
      "-r", String(FPS),
      "-c:v", "libx264", "-preset", process.env.X264_PRESET || "veryfast", "-crf", "21", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "160k",
      "-movflags", "+faststart",
      outFile,
    ],
    { cwd: workDir },
  );
}
