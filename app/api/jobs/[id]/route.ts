import { NextResponse } from "next/server";
import { isStale } from "@/lib/jobs";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const store = getStore();
  const job = await store.getJob(id);
  if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (isStale(job)) {
    job.status = "error";
    job.error = "Видеото не се създаде навреме. Опитайте с по-малко снимки или по-кратък текст.";
    await store.updateJob(id, { status: job.status, error: job.error }).catch(() => {});
  }
  const urls = job.status === "done" ? await store.videoUrls(id) : null;
  return NextResponse.json({
    id,
    status: job.status,
    error: job.error,
    warnings: job.warnings ?? [],
    durationSec: job.duration_sec,
    voiceProvider: job.voice_provider,
    videoUrl: urls?.play ?? null,
    downloadUrl: urls?.download ?? null,
  });
}
