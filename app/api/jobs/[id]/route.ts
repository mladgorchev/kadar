import { NextResponse } from "next/server";
import { isStale } from "@/lib/jobs";
import { requireCtx } from "@/lib/auth";
import { getStore, ownsJob } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const store = getStore();
  const job = await store.getJob(id);
  if (!job || !ownsJob(ctx, job)) return NextResponse.json({ error: "Not found" }, { status: 404 });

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
    feedUrl: urls?.feed ?? null,
    listingUrl: urls?.listing ?? null,
  });
}
