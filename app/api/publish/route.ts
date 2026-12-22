import { NextResponse } from "next/server";
import { requireCtx } from "@/lib/auth";
import { accountsOf, allowed, connect, disconnect, PLATFORMS, publishOn, type Platform } from "@/lib/publish";
import { isId } from "@/lib/agencies";

export const runtime = "nodejs";

/** GET: whether publishing is available here, and the workspace's connected accounts. */
export async function GET(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  if (!publishOn()) return NextResponse.json({ on: false, allowed: false, accounts: [] });
  if (!allowed(ctx)) return NextResponse.json({ on: true, allowed: false, accounts: [] });
  try {
    return NextResponse.json({ on: true, allowed: true, accounts: await accountsOf(ctx) });
  } catch (e) {
    return NextResponse.json({ on: true, allowed: true, accounts: [], error: `Връзката с услугата за публикуване не успя: ${(e as Error).message}` });
  }
}

/** POST {platform, propertyId?}: the address to connect an account; the agent comes back to the property. */
export async function POST(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  if (!publishOn() || !allowed(ctx)) return NextResponse.json({ error: "Публикуването е в платените планове." }, { status: 403 });
  if (ctx.role === "member") return NextResponse.json({ error: "Профилите се свързват от собственика или администратор на екипа." }, { status: 403 });
  const body = await req.json().catch(() => null);
  const platform = body?.platform as Platform;
  if (!PLATFORMS.includes(platform)) return NextResponse.json({ error: "Invalid platform" }, { status: 400 });
  const origin = process.env.SITE_URL || new URL(req.url).origin;
  const back = new URL("/app", origin);
  if (typeof body.propertyId === "string" && isId(body.propertyId)) {
    back.searchParams.set("p", body.propertyId);
    back.searchParams.set("t", "promo");
    back.searchParams.set("c", platform);
  }
  try {
    return NextResponse.json({ url: await connect(ctx, platform, back.toString()) });
  } catch (e) {
    return NextResponse.json({ error: `Свързването не започна: ${(e as Error).message}` }, { status: 502 });
  }
}

/** DELETE ?account=id: disconnect an account (Zernio deletes its access; posts already made stay). */
export async function DELETE(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  if (!publishOn()) return NextResponse.json({ error: "Not available" }, { status: 404 });
  if (ctx.role === "member") return NextResponse.json({ error: "Профилите се изключват от собственика или администратор на екипа." }, { status: 403 });
  const id = new URL(req.url).searchParams.get("account") ?? "";
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) return NextResponse.json({ error: "Invalid account" }, { status: 400 });
  try {
    await disconnect(ctx, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
