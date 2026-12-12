import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { localPropertyDir, PHOTO_NAME } from "@/lib/properties";

export const runtime = "nodejs";

/** Stand-in for Supabase Storage for property photos when running locally without Supabase. */
type Params = { params: Promise<{ id: string; name: string }> };
const local = () => getStore().kind === "local";

export async function PUT(req: Request, { params }: Params) {
  const { id, name } = await params;
  if (!local() || !PHOTO_NAME.test(name)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length > 15 * 1024 * 1024) return NextResponse.json({ error: "Too large" }, { status: 413 });
  const dir = localPropertyDir(id);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), buf);
  return NextResponse.json({ ok: true });
}

export async function GET(_req: Request, { params }: Params) {
  const { id, name } = await params;
  if (!local() || !PHOTO_NAME.test(name)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const buf = await fs.readFile(path.join(localPropertyDir(id), name)).catch(() => null);
  if (!buf) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const type = name.endsWith(".png") ? "image/png" : name.endsWith(".webp") ? "image/webp" : "image/jpeg";
  return new NextResponse(new Uint8Array(buf), { headers: { "content-type": type, "cache-control": "private, max-age=3600" } });
}
