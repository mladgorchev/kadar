import { spawn } from "child_process";
import { FFMPEG } from "./proc";

/**
 * Photo fingerprints, so the plan can tell "more videos of the same property" (free) from "another property's
 * photos put into an old property" (counts as a new property). A difference hash (dHash): the photo is shrunk to
 * 9×8 grey pixels and each bit says whether a pixel is brighter than its right neighbour. The same photo
 * resized, re-compressed or re-imported gives (almost) the same 64 bits; a different photo doesn't.
 */

/** 16 hex characters, or null if the image can't be read. */
export function photoHash(bytes: Buffer): Promise<string | null> {
  return new Promise((resolve) => {
    const p = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-frames:v", "1", "-vf", "scale=9:8:flags=area,format=gray", "-f", "rawvideo", "pipe:1"]);
    const out: Buffer[] = [];
    p.stdout.on("data", (d: Buffer) => out.push(d));
    p.stderr.resume();
    p.on("error", () => resolve(null));
    p.stdin.on("error", () => {}); // ffmpeg may stop reading early
    p.on("close", (code) => {
      const px = Buffer.concat(out);
      if (code !== 0 || px.length < 72) return resolve(null);
      let bits = 0n;
      let ones = 0;
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const b = px[y * 9 + x] > px[y * 9 + x + 1];
          bits = (bits << 1n) | (b ? 1n : 0n);
          if (b) ones++;
        }
      // A plain wall or sky has almost no edges: such a fingerprint says nothing about the property.
      resolve(ones <= 3 || ones >= 61 ? null : bits.toString(16).padStart(16, "0"));
    });
    p.stdin.end(bytes);
  });
}

/** Number of different bits. */
export function distance(a: string, b: string): number {
  let v = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (v) {
    n += Number(v & 1n);
    v >>= 1n;
  }
  return n;
}

/** Two fingerprints this close are the same photo. */
export const SAME_PHOTO = 10;

/** Share (0–1) of `photos` that also appear in `anchor`. */
export function sharedShare(photos: string[], anchor: string[]): number {
  if (!photos.length) return 1;
  const hit = photos.filter((h) => anchor.some((a) => distance(h, a) <= SAME_PHOTO)).length;
  return hit / photos.length;
}

/** A video is still the same property when at least half of its photos were in the property's first video. */
export const SAME_PROPERTY_SHARE = 0.5;
