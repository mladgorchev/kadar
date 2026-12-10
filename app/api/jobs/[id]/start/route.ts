import { after, NextResponse } from "next/server";
import { denyWithoutAccess } from "@/lib/access";
import { processJob } from "@/lib/jobs";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
// The render runs after the response, inside this function's time budget.
// 300 s is the most Vercel's Hobby plan allows; a typical render takes 30–60 s on 1 vCPU.
export const maxDuration = 300;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = denyWithoutAccess(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const store = getStore();
  const job = await store.getJob(id);
  if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (job.status !== "uploading") return NextResponse.json({ error: "Already started" }, { status: 409 });

  const have = new Set(await store.listFiles(id));
  const missing = job.input.photos.filter((n) => !have.has(n));
  if (missing.length) return NextResponse.json({ error: `Снимките не са качени докрай (${missing.length} липсват). Опитайте отново.` }, { status: 400 });

  await store.updateJob(id, { status: "queued" });
  after(() => processJob(id));
  return NextResponse.json({ id, status: "queued" });
}
