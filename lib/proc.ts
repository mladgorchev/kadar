import { execFileSync, spawn } from "child_process";
import { existsSync } from "fs";
import ffmpegStatic from "ffmpeg-static";

/**
 * FFmpeg binary: FFMPEG_PATH, else the static build from the ffmpeg-static package
 * (works on Vercel, has libass for subtitles), else whatever is on PATH.
 */
export const FFMPEG: string =
  process.env.FFMPEG_PATH || (ffmpegStatic && existsSync(ffmpegStatic) ? ffmpegStatic : "ffmpeg");

export function which(bin: string): boolean {
  try {
    execFileSync("which", [bin], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** Run a command, reject with the tail of stderr on failure. */
export function run(cmd: string, args: string[], opts: { cwd?: string; allowFail?: boolean } = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd: opts.cwd });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => {
      err += d;
      if (err.length > 200_000) err = err.slice(-100_000);
    });
    p.on("error", reject);
    p.on("close", (code) => {
      if (code === 0) resolve(out);
      else if (opts.allowFail) resolve(err);
      else reject(new Error(`${cmd.split("/").pop()} exited ${code}: ${err.slice(-1500)}`));
    });
  });
}

/**
 * Duration and picture size from `ffmpeg -i` (no ffprobe needed, which keeps the
 * serverless bundle under Vercel's size limit). ffmpeg exits 1 here by design.
 */
export async function probeMedia(file: string): Promise<{ duration: number | null; width: number | null; height: number | null }> {
  const info = await run(FFMPEG, ["-hide_banner", "-i", file], { allowFail: true });
  const d = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(info);
  const duration = d ? +d[1] * 3600 + +d[2] * 60 + parseFloat(d[3]) : null;
  const v = /Stream #[^\n]*Video:[^\n]*?\b(\d{2,5})x(\d{2,5})\b/.exec(info);
  return { duration, width: v ? +v[1] : null, height: v ? +v[2] : null };
}

export async function probeDuration(file: string): Promise<number> {
  const { duration } = await probeMedia(file);
  if (duration == null || !Number.isFinite(duration)) throw new Error(`Could not read duration of ${file}`);
  return duration;
}
