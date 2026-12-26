import { NextResponse } from "next/server";
import { requireCtx } from "@/lib/auth";
import { PHOTO_MAX, photoPath } from "@/lib/people";
import { getAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

const bucket = () => process.env.SUPABASE_BUCKET || "kadar";

/**
 * Профил → Снимка. POST: the photo as a JPEG body (resized in the browser), DELETE: remove it. The photo shows on
 * the agency page, the agent's page and the property pages where the person is the agent.
 */
export async function POST(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const a = getAdmin();
  const uid = ctx.userId;
  if (!a || !uid) return NextResponse.json({ error: "Снимките работят с акаунт." }, { status: 400 });
  const buf = Buffer.from(await req.arrayBuffer());
  const jpeg = buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (!jpeg) return NextResponse.json({ error: "Снимката трябва да е JPEG." }, { status: 400 });
  if (buf.length > PHOTO_MAX) return NextResponse.json({ error: "Снимката е твърде голяма." }, { status: 413 });
  const { error } = await a.storage.from(bucket()).upload(photoPath(uid), buf, { contentType: "image/jpeg", upsert: true });
  if (error) return NextResponse.json({ error: "Снимката не беше качена. Опитайте отново." }, { status: 500 });
  const version = Date.now().toString(36);
  const { data: u } = await a.auth.admin.getUserById(uid);
  await a.auth.admin.updateUserById(uid, { user_metadata: { ...(u.user?.user_metadata ?? {}), photo: version } });
  return NextResponse.json({ photo: version });
}

export async function DELETE(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const a = getAdmin();
  const uid = ctx.userId;
  if (!a || !uid) return NextResponse.json({ ok: true });
  await a.storage.from(bucket()).remove([photoPath(uid)]);
  const { data: u } = await a.auth.admin.getUserById(uid);
  const { photo: _p, ...rest } = (u.user?.user_metadata ?? {}) as Record<string, unknown>; // eslint-disable-line @typescript-eslint/no-unused-vars
  await a.auth.admin.updateUserById(uid, { user_metadata: rest });
  return NextResponse.json({ ok: true });
}
