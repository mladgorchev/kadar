import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getStore, localJobDir } from "@/lib/store";

export const runtime = "nodejs";

/** Stand-in for Supabase signed uploads when running locally without Supabase. */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string; name: string }> }) {
  const { id, name } = await ctx.params;
  const store = getStore();
  if (store.kind !== "local") return NextResponse.json({ error: "Not found" }, { status: 404 });
  const job = await store.getJob(id).catch(() => null);
  if (!job || job.status !== "uploading") return NextResponse.json({ error: "Not found" }, { status: 404 });
  const allowed = [...job.input.photos, ...(job.input.logo ? [job.input.logo] : [])];
  if (!allowed.includes(name)) return NextResponse.json({ error: "Unexpected file" }, { status: 400 });
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length > 15 * 1024 * 1024) return NextResponse.json({ error: "Too large" }, { status: 413 });
  const dir = path.join(localJobDir(id), "in");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), buf);
  return NextResponse.json({ ok: true });
}
