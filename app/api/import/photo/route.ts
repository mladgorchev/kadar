import { NextResponse } from "next/server";
import { requireCtx } from "@/lib/auth";
import { fetchWithRetry, isAllowedPhotoUrl } from "@/lib/listing-import";

export const runtime = "nodejs";

const MAX_BYTES = 4 * 1024 * 1024; // stays under Vercel's 4.5 MB response limit

/**
 * GET ?url=… → one listing photo, passed through so the browser can resize it and upload it
 * like a photo from the device. Only alo.bg listing photos are allowed.
 */
export async function GET(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const url = new URL(req.url).searchParams.get("url") ?? "";
  if (!isAllowedPhotoUrl(url)) return NextResponse.json({ error: "Този адрес не е разрешен." }, { status: 400 });

  const res = await fetchWithRetry(url).catch(() => null);
  if (!res || !res.ok) return NextResponse.json({ error: "Снимката не можа да бъде свалена." }, { status: 502 });
  const type = res.headers.get("content-type") ?? "";
  if (!/^image\/(jpeg|png|webp)/.test(type)) return NextResponse.json({ error: "Не е снимка." }, { status: 502 });
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) return NextResponse.json({ error: "Снимката е твърде голяма." }, { status: 413 });
  return new NextResponse(buf, { headers: { "content-type": type, "cache-control": "private, max-age=600" } });
}
