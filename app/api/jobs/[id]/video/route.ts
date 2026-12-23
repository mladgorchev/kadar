import { promises as fs } from "fs";
import path from "path";
import { getStore, localJobDir } from "@/lib/store";

export const runtime = "nodejs";

/** Local mode only (Supabase serves videos via signed URLs). Range support: Safari/iOS needs it. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (getStore().kind !== "local") return new Response("Not found", { status: 404 });
  const format = new URL(req.url).searchParams.get("format");
  const feed = format === "feed";
  const listing = format === "listing";
  let buf: Buffer;
  try {
    buf = await fs.readFile(
      feed ? path.join(localJobDir(id), "video-4x5.mp4") : listing ? path.join(localJobDir(id), "video-obyava.mp4") : path.join(localJobDir(id), "video.mp4"),
    );
  } catch {
    return new Response("Not found", { status: 404 });
  }
  const size = buf.length;
  const download = new URL(req.url).searchParams.has("download");
  const base: Record<string, string> = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
  };
  if (download) base["Content-Disposition"] = `attachment; filename="video-${id.slice(0, 8)}${feed ? "-4x5" : listing ? "-obyava" : ""}.mp4"`;

  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (m && (m[1] || m[2]) && !download) {
    let start = m[1] ? parseInt(m[1], 10) : size - parseInt(m[2], 10);
    let end = m[1] && m[2] ? parseInt(m[2], 10) : size - 1;
    start = Math.max(0, start);
    end = Math.min(size - 1, end);
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    return new Response(new Uint8Array(buf.subarray(start, end + 1)), {
      status: 206,
      headers: { ...base, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new Response(new Uint8Array(buf), { headers: { ...base, "Content-Length": String(size) } });
}
