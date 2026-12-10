import { NextResponse } from "next/server";
import { getJob } from "@/lib/jobs";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const job = getJob(id);
  if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { videoPath, ...pub } = job;
  return NextResponse.json({ ...pub, videoUrl: videoPath ? `/api/jobs/${id}/video` : null });
}
