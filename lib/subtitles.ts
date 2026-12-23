import type { WordTiming } from "./types";

/** "#1e6fd9" -> ASS colour "&H00D96F1E" (AABBGGRR). */
export function assColor(hex: string, alpha = 0): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const h = m ? m[1] : "ffffff";
  const r = h.slice(0, 2);
  const g = h.slice(2, 4);
  const b = h.slice(4, 6);
  const a = alpha.toString(16).padStart(2, "0");
  return `&H${a}${b}${g}${r}`.toUpperCase();
}

function ts(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const cs = Math.round((s - Math.floor(s)) * 100);
  const ss = Math.floor(s % 60);
  return `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}.${String(Math.min(cs, 99)).padStart(2, "0")}`;
}

function assText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/{/g, "(").replace(/}/g, ")");
}

/** Group words into short on-screen phrases: at most ~4 words / 26 chars, break after punctuation. */
export function groupWords(words: WordTiming[], maxWords = 4, maxChars = 26): WordTiming[][] {
  const cues: WordTiming[][] = [];
  let cur: WordTiming[] = [];
  let chars = 0;
  for (const w of words) {
    const next = chars + (cur.length ? 1 : 0) + w.word.length;
    if (cur.length && (cur.length >= maxWords || next > maxChars)) {
      // Don't leave a short word ("в", "на", "и") hanging at the end of a line.
      const tail = cur[cur.length - 1];
      const carry = cur.length > 1 && tail.word.length <= 2 && !/[.,!?;:]$/.test(tail.word) ? cur.pop()! : null;
      cues.push(cur);
      cur = carry ? [carry] : [];
      chars = carry ? carry.word.length : 0;
    }
    cur.push(w);
    chars += (cur.length > 1 ? 1 : 0) + w.word.length;
    if (/[.!?;:]$/.test(w.word) || (/,$/.test(w.word) && cur.length >= 2)) {
      cues.push(cur);
      cur = [];
      chars = 0;
    }
  }
  if (cur.length) cues.push(cur);
  return cues;
}

/** A line of fixed on-screen text (price, facts, end card), drawn by libass like the subtitles. */
export interface Overlay {
  start: number;
  end: number;
  text: string;
  y: number; // top of the text, in pixels
  size: number;
  bold?: boolean;
  opacity?: number; // 0..1
  font?: string; // font family; default DejaVu Sans
  color?: string; // #rrggbb; default white
  /** Left edge in pixels; without it the line is centred. */
  x?: number;
  /** Rises this many pixels into place while it fades in (0.35 s). */
  rise?: number;
  /** Slides in from this many pixels to the left (negative) or right while it fades in. */
  slideX?: number;
  /** Fade-in and fade-out in milliseconds (default 400 and 0). */
  fadeIn?: number;
  fadeOut?: number;
  /** Extra space between letters, in pixels (for spaced capitals). */
  spacing?: number;
  /**
   * A filled rectangle instead of text, w×h from (x, y). `grow`: it widens from its left edge over this many
   * milliseconds (a line that draws itself). Drawn under the text (layer 1).
   */
  box?: { w: number; h: number; grow?: number };
}

const alphaHex = (opacity: number | undefined) =>
  Math.round((1 - (opacity ?? 1)) * 255)
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();

function overlayLine(o: Overlay, width: number): string {
  const x = o.x ?? Math.round(width / 2);
  const y = Math.round(o.y);
  const inMs = o.fadeIn ?? 400;
  const move = o.rise || o.slideX ? `\\move(${x + (o.slideX ?? 0)},${y + (o.rise ?? 0)},${x},${y},0,${Math.max(inMs, 350)})` : `\\pos(${x},${y})`;
  const color = o.color ? `\\1c${assColor(o.color).replace(/^&H00/, "&H")}&` : "";
  const fade = `\\fad(${inMs},${o.fadeOut ?? 0})`;
  if (o.box) {
    const grow = o.box.grow ? `\\fscx0\\t(0,${o.box.grow},0.5,\\fscx100)` : "";
    const tags = `{\\an7${move}\\p1\\bord0\\shad0${color}\\1a&H${alphaHex(o.opacity)}&${fade}${grow}}`;
    return `Dialogue: 1,${ts(o.start)},${ts(o.end)},Overlay,,0,0,0,,${tags}m 0 0 l ${o.box.w} 0 ${o.box.w} ${o.box.h} 0 ${o.box.h}{\\p0}`;
  }
  const font = o.font ? `\\fn${o.font.replace(/[\\{}]/g, "")}` : "";
  const sp = o.spacing ? `\\fsp${o.spacing}` : "";
  const tags = `{${o.x !== undefined ? "\\an7" : "\\an8"}${move}${font}\\fs${o.size}\\b${o.bold ? 1 : 0}${sp}${color}\\1a&H${alphaHex(o.opacity)}&${fade}}`;
  return `Dialogue: 2,${ts(o.start)},${ts(o.end)},Overlay,,0,0,0,,${tags}${assText(o.text)}`;
}
/**
 * Karaoke-style ASS subtitles: each phrase appears when its first word is spoken,
 * and words fill with the highlight colour as they are said. Fixed overlay text goes in the same file.
 */
export function buildAss(
  words: WordTiming[],
  opts: { offset: number; highlight: string; width: number; height: number; marginV: number; overlays?: Overlay[] },
): string {
  const cues = groupWords(words);
  const lines: string[] = [];
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    const start = cue[0].start + opts.offset;
    const nextStart = i + 1 < cues.length ? cues[i + 1][0].start + opts.offset : Infinity;
    const end = Math.min(cue[cue.length - 1].end + opts.offset + 0.35, nextStart);
    let text = "";
    let t = cue[0].start;
    for (let j = 0; j < cue.length; j++) {
      const w = cue[j];
      const wEnd = j + 1 < cue.length ? cue[j + 1].start : w.end;
      // \k = centiseconds before this word fills; include any gap before it.
      const k = Math.max(1, Math.round((wEnd - t) * 100));
      text += `{\\kf${k}}${assText(w.word)}${j + 1 < cue.length ? " " : ""}`;
      t = wEnd;
    }
    lines.push(`Dialogue: 0,${ts(start)},${ts(end)},Sub,,0,0,0,,${text}`);
  }

  // PrimaryColour = after fill (highlight), SecondaryColour = before fill (white).
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${opts.width}
PlayResY: ${opts.height}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Overlay,DejaVu Sans,60,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,8,0,0,0,1
Style: Sub,DejaVu Sans,70,${assColor(opts.highlight)},&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,6,2,2,90,90,${opts.marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${[...(opts.overlays ?? []).filter((o) => o.box || o.text.trim()).map((o) => overlayLine(o, opts.width)), ...lines].join("\n")}
`;
}
