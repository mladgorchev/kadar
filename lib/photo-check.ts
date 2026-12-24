/**
 * „Проверка на снимките“: which photos are dark or blurry, and which would make the best cover. Measured in the
 * browser on a small copy of each photo, so it costs nothing and nothing leaves the device.
 *  - brightness: the average light of the photo (0–255), and how much of it is near black;
 *  - sharpness: how strong the fine edges are (the variance of a Laplacian filter), on a 320-pixel-wide copy, so
 *    a photo's size doesn't change the result;
 *  - the cover: wide, well lit and sharp wins; a cover is only suggested when another photo is clearly better.
 */

export interface PhotoCheck {
  /** Average light, 0–255. */
  light: number;
  /** Share of near-black pixels, 0–1. */
  shadows: number;
  /** Edge strength; under BLURRY the photo looks soft on a phone. */
  sharp: number;
  /** Wider than tall. */
  wide: boolean;
  dark: boolean;
  blurry: boolean;
  /** 0–1, higher is a better cover. */
  score: number;
}

export const DARK = 92;
export const BLURRY = 70;
const SIZE = 320;

/** Measure one photo from its pixels (RGBA, `w`×`h`, already scaled to about SIZE wide). */
export function measure(px: Uint8ClampedArray, w: number, h: number, wide: boolean): PhotoCheck {
  const n = w * h;
  const g = new Float32Array(n);
  let sum = 0;
  let black = 0;
  for (let i = 0, j = 0; j < n; i += 4, j++) {
    const y = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    g[j] = y;
    sum += y;
    if (y < 35) black++;
  }
  const light = sum / n;
  // Laplacian: 4·centre − the four neighbours. Its variance is high where there are crisp edges.
  let s1 = 0;
  let s2 = 0;
  let m = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const k = y * w + x;
      const v = 4 * g[k] - g[k - 1] - g[k + 1] - g[k - w] - g[k + w];
      s1 += v;
      s2 += v * v;
      m++;
    }
  }
  const mean = m ? s1 / m : 0;
  const sharp = m ? s2 / m - mean * mean : 0;
  const shadows = black / n;
  const dark = light < DARK || (light < DARK + 18 && shadows > 0.35);
  const blurry = sharp < BLURRY;
  const lightScore = Math.max(0, 1 - Math.abs(light - 135) / 110);
  const sharpScore = Math.min(1, sharp / 400);
  const score = 0.4 * lightScore + 0.4 * sharpScore + (wide ? 0.2 : 0);
  return { light: Math.round(light), shadows, sharp: Math.round(sharp), wide, dark, blurry, score };
}

const cache = new Map<string, Promise<PhotoCheck | null>>();

/** Check a photo by its URL (cached by `key`, the photo's file name). Null when it can't be read. */
export function checkPhoto(key: string, url: string): Promise<PhotoCheck | null> {
  const hit = cache.get(key);
  if (hit) return hit;
  const p = new Promise<PhotoCheck | null>((resolve) => {
    const img = new Image();
    if (!url.startsWith("data:") && !url.startsWith("blob:")) img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const scale = Math.min(1, SIZE / Math.max(1, img.naturalWidth));
        const w = Math.max(8, Math.round(img.naturalWidth * scale));
        const h = Math.max(8, Math.round(img.naturalHeight * scale));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0, w, h);
        resolve(measure(ctx.getImageData(0, 0, w, h).data, w, h, img.naturalWidth > img.naturalHeight * 1.05));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
  cache.set(key, p);
  p.then((r) => r === null && cache.delete(key));
  return p;
}

/** The photo to suggest as the cover, or -1 when the current cover is fine. */
export function bestCover(checks: (PhotoCheck | null)[]): number {
  const cur = checks[0];
  if (!cur) return -1;
  let best = 0;
  checks.forEach((c, i) => {
    if (c && !c.dark && !c.blurry && c.score > (checks[best]?.score ?? 0)) best = i;
  });
  const curBad = cur.dark || cur.blurry || !cur.wide;
  return best > 0 && (curBad || checks[best]!.score > cur.score + 0.2) ? best : -1;
}
