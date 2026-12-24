import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { cropToFeed, prependIntro, renderListingVideo, renderVideo } from "./render";
import { FEED_FILE, LISTING_FILE, getStore, type JobRow } from "./store";
import { probeMedia } from "./proc";
import { synthesize } from "./tts";

/** A render that hasn't finished after this long was cut off (Vercel stops functions at maxDuration). */
export const STALE_AFTER_MS = 6 * 60 * 1000;

/** Download inputs, record the voice, render, upload the MP4. Runs inside one function call. */
export async function processJob(id: string): Promise<void> {
  const store = getStore();
  const job = await store.getJob(id);
  if (!job) return;
  const work = await fs.mkdtemp(path.join(os.tmpdir(), `ogledom-${id.slice(0, 8)}-`));
  const warnings: string[] = [];
  try {
    const { input } = job;
    const photoPaths: string[] = [];
    for (const name of input.photos) {
      const dest = path.join(work, name);
      await store.download(id, name, dest);
      photoPaths.push(dest);
    }
    let logoPath: string | null = null;
    if (input.logo) {
      logoPath = path.join(work, input.logo);
      await store.download(id, input.logo, logoPath).catch(() => {
        logoPath = null;
        warnings.push("Логото не беше намерено и е пропуснато.");
      });
    }

    await store.updateJob(id, { status: "voice" });
    const voice = await synthesize(input.script, input.lang, work, input.voice ?? "female");
    if (voice.note) warnings.push(voice.note);
    if (voice.provider === "silent") warnings.push("Няма настроен глас (TTS): видеото е с музика и субтитри, без глас.");
    else if (!voice.exactTimings) warnings.push("Времето на субтитрите е приблизително за този доставчик на глас.");

    await store.updateJob(id, { status: "rendering", voice_provider: voice.provider });
    let out = path.join(work, "video.mp4");
    const res = await renderVideo(
      { property: input.property, agency: input.agency, script: input.script, lang: input.lang, photoPaths, logoPath, showTag: input.showTag },
      voice,
      work,
      out,
    );
    warnings.push(...res.warnings);
    // „Видео интро“: the agent's own recording first. If it can't be used, the video is still done without it.
    if (input.intro) {
      try {
        const rec = path.join(work, input.intro.file);
        await store.download(id, input.intro.file, rec);
        const joined = path.join(work, "video-intro.mp4");
        await prependIntro(rec, out, work, joined, { name: input.intro.name, agency: input.intro.agency, brandColor: input.agency.brandColor });
        out = joined;
      } catch (e) {
        console.error(`[job ${id}] intro`, e);
        warnings.push("Интрото не можа да се използва и видеото е без него. Запишете го отново в Профил.");
      }
    }
    await store.uploadVideo(id, out);
    // The 4:5 feed copy: a few seconds more. If it fails, the 9:16 video is still done.
    try {
      const feed = path.join(work, FEED_FILE);
      await cropToFeed(out, feed);
      await store.uploadVideo(id, feed, FEED_FILE);
    } catch (e) {
      console.error(`[job ${id}] 4:5 copy`, e);
    }
    // The copy for listing sites (no contacts or labels). If it fails, the other videos are still done.
    try {
      const listing = path.join(work, LISTING_FILE);
      await renderListingVideo(photoPaths, voice, work, listing);
      await store.uploadVideo(id, listing, LISTING_FILE);
    } catch (e) {
      console.error(`[job ${id}] listing copy`, e);
    }
    const duration = out === path.join(work, "video.mp4") ? res.duration : ((await probeMedia(out)).duration ?? res.duration);
    await store.updateJob(id, { status: "done", duration_sec: duration, warnings });
    await store.removeInputs(id, [...input.photos, ...(input.logo ? [input.logo] : []), ...(input.intro ? [input.intro.file] : [])]).catch(() => {});
  } catch (err) {
    console.error(`[job ${id}]`, err);
    const msg = err instanceof Error ? err.message : String(err);
    await store.updateJob(id, { status: "error", error: msg.slice(0, 2000), warnings }).catch(() => {});
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {});
  }
}

export function isStale(job: JobRow): boolean {
  return ["queued", "voice", "rendering"].includes(job.status) && Date.now() - Date.parse(job.updated_at) > STALE_AFTER_MS;
}
