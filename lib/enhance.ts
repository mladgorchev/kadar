/**
 * „Подобри снимките“: light, colour and sharpness fixed in the browser, with nothing added or taken out of the
 * photo. What it does, each step held back so a good photo stays almost as it was:
 *  1. levels: the darkest and brightest 0.4 % become black and white (dull, hazy photos get their contrast back);
 *  2. white balance: most of the way towards neutral grey (yellow indoor light, blue shade);
 *  3. brightness: dark photos get their mid-tones lifted (gamma), bright ones are left alone;
 *  4. a little more colour, and a light sharpening.
 * Straightening, a new sky or removing objects are not done here.
 */

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** The 0.4 % and 99.6 % points of a 256-bin histogram. */
function ends(h: Uint32Array, total: number): [number, number] {
  const cut = total * 0.004;
  let lo = 0;
  for (let a = 0; lo < 255 && a + h[lo] <= cut; lo++) a += h[lo];
  let hi = 255;
  for (let a = 0; hi > 0 && a + h[hi] <= cut; hi--) a += h[hi];
  return [lo, Math.max(hi, lo + 1)];
}

/** The per-channel look-up tables for a photo's pixels (RGBA). */
export function enhanceTables(px: Uint8ClampedArray): [Uint8Array, Uint8Array, Uint8Array] {
  const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  const step = Math.max(1, Math.floor(px.length / 4 / 250000)) * 4; // ~250k pixels are plenty to measure
  let n = 0;
  for (let i = 0; i < px.length; i += step) {
    hist[0][px[i]]++;
    hist[1][px[i + 1]]++;
    hist[2][px[i + 2]]++;
    n++;
  }
  const lohi = hist.map((h) => ends(h, n));
  // Levels: the same stretch on all channels for the shared ends (keeps colour), each channel's own for balance.
  const lo = Math.min(...lohi.map((x) => x[0]));
  const hi = Math.max(...lohi.map((x) => x[1]));
  const maxStretch = 1.35;
  const span = Math.max(hi - lo, 255 / maxStretch);
  const base = Math.min(lo, 40);
  // Mean of each channel after the stretch, for white balance and brightness.
  const means = hist.map((h) => {
    let s = 0;
    for (let v = 0; v < 256; v++) s += h[v] * clamp(((v - base) / span) * 255);
    return s / n;
  });
  const grey = (means[0] + means[1] + means[2]) / 3;
  // White balance: two thirds of the way to grey, at most ±16 %.
  const gain = means.map((m) => Math.min(1.16, Math.max(0.86, 1 + ((grey / Math.max(m, 1)) - 1) * 0.65)));
  // Brightness: lift dark photos towards a mean of ~118; never darken.
  const luma = 0.299 * means[0] * gain[0] + 0.587 * means[1] * gain[1] + 0.114 * means[2] * gain[2];
  const target = 118;
  const gamma = luma < target ? Math.max(0.72, Math.log(target / 255) / Math.log(Math.max(luma, 20) / 255)) : 1;
  return [0, 1, 2].map((c) => {
    const t = new Uint8Array(256);
    for (let v = 0; v < 256; v++) {
      let x = (((v - base) / span) * 255 * gain[c]) / 255;
      x = Math.pow(Math.min(1, Math.max(0, x)), gamma);
      // A gentle S-curve for a bit of depth (0 and 1 stay where they are).
      x -= 0.03 * Math.sin(2 * Math.PI * x);
      t[v] = clamp(Math.round(x * 255));
    }
    return t;
  }) as [Uint8Array, Uint8Array, Uint8Array];
}

/** Apply the tables, a little more saturation and a light sharpening to the image data, in place. */
export function enhancePixels(img: ImageData): void {
  const { data: px, width: w, height: h } = img;
  const [tr, tg, tb] = enhanceTables(px);
  const sat = 1.08;
  for (let i = 0; i < px.length; i += 4) {
    const r = tr[px[i]];
    const g = tg[px[i + 1]];
    const b = tb[px[i + 2]];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    px[i] = clamp(l + (r - l) * sat);
    px[i + 1] = clamp(l + (g - l) * sat);
    px[i + 2] = clamp(l + (b - l) * sat);
  }
  // Sharpen: unsharp mask on the brightness, amount 0.35, from a 3×3 box blur.
  const lum = new Float32Array(w * h);
  for (let p = 0, i = 0; p < lum.length; p++, i += 4) lum[p] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  const amount = 0.35;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const blur = (lum[p - w - 1] + lum[p - w] + lum[p - w + 1] + lum[p - 1] + lum[p] + lum[p + 1] + lum[p + w - 1] + lum[p + w] + lum[p + w + 1]) / 9;
      const d = (lum[p] - blur) * amount;
      if (d > -1 && d < 1) continue;
      const i = p * 4;
      px[i] = clamp(px[i] + d);
      px[i + 1] = clamp(px[i + 1] + d);
      px[i + 2] = clamp(px[i + 2] + d);
    }
  }
}

/** A photo (by URL) improved, as a JPEG. */
export async function enhancePhoto(url: string): Promise<Blob> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Снимката не можа да се зареди.");
  const bmp = await createImageBitmap(await res.blob());
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  enhancePixels(img);
  ctx.putImageData(img, 0, 0);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("Снимката не можа да се запази."))), "image/jpeg", 0.9));
}
