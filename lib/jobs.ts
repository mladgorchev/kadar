import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { renderVideo } from "./render";
import { synthesize } from "./tts";
import type { Job, RenderRequest } from "./types";

/**
 * In-memory job queue, one render at a time (renders take ~20–60 s and use all CPU).
 * Good enough for the prototype on a single server; swap for a real queue (e.g. a worker
 * reading from Postgres/Redis) when there is more than one machine.
 */
const DATA_DIR = process.env.DATA_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "jobs");

type Store = { jobs: Map<string, Job>; queue: { job: Job; req: RenderRequest }[]; running: boolean };
const g = globalThis as unknown as { __videoJobs?: Store };
const store: Store = (g.__videoJobs ??= { jobs: new Map(), queue: [], running: false });

export function jobDir(id: string): string {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("bad job id");
  return path.join(DATA_DIR, id);
}

export async function createJobDir(): Promise<{ id: string; dir: string }> {
  const id = randomUUID();
  const dir = jobDir(id);
  await fs.mkdir(dir, { recursive: true });
  return { id, dir };
}

export function enqueue(id: string, req: RenderRequest): Job {
  const job: Job = { id, status: "queued", createdAt: Date.now(), warnings: [] };
  store.jobs.set(id, job);
  store.queue.push({ job, req });
  void pump();
  return job;
}

export function getJob(id: string): (Job & { position?: number }) | undefined {
  const job = store.jobs.get(id);
  if (!job) return undefined;
  const pos = store.queue.findIndex((q) => q.job.id === id);
  return pos >= 0 ? { ...job, position: pos + 1 } : job;
}

async function pump() {
  if (store.running) return;
  store.running = true;
  try {
    while (store.queue.length) {
      const { job, req } = store.queue.shift()!;
      const dir = jobDir(job.id);
      try {
        job.status = "voice";
        const voice = await synthesize(req.script, req.lang, dir);
        job.voiceProvider = voice.provider;
        if (voice.provider === "silent") job.warnings.push("Няма настроен глас (TTS): видеото е с музика и субтитри, без глас.");
        else if (!voice.exactTimings) job.warnings.push("Времето на субтитрите е приблизително за този доставчик на глас.");
        job.status = "rendering";
        const out = path.join(dir, "video.mp4");
        const res = await renderVideo(req, voice, dir, out);
        job.videoPath = out;
        job.durationSec = res.duration;
        job.warnings.push(...res.warnings);
        job.status = "done";
      } catch (err) {
        job.status = "error";
        job.error = err instanceof Error ? err.message : String(err);
        console.error(`[job ${job.id}]`, err);
      }
    }
  } finally {
    store.running = false;
  }
  cleanupOld().catch(() => {});
}

/** Delete job folders older than a day so the disk doesn't fill up. */
async function cleanupOld() {
  const cutoff = Date.now() - 24 * 3600 * 1000;
  let names: string[] = [];
  try {
    names = await fs.readdir(DATA_DIR);
  } catch {
    return;
  }
  for (const n of names) {
    const p = path.join(DATA_DIR, n);
    const st = await fs.stat(p).catch(() => null);
    if (st && st.mtimeMs < cutoff) {
      await fs.rm(p, { recursive: true, force: true });
      store.jobs.delete(n);
    }
  }
}
