import { promises as fs } from "fs";
import { getJob } from "@/lib/jobs";

export const runtime = "nodejs";

/** Serves the MP4, with Range support (Safari/iOS won't play a <video> without it). */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const job = getJob(id);
  if (!job?.videoPath) return new Response("Not found", { status: 404 });
  const buf = await fs.readFile(job.videoPath);
  const size = buf.length;
  const download = new URL(req.url).searchParams.has("download");
  const base: Record<string, string> = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
  };
  if (download) base["Content-Disposition"] = `attachment; filename="video-${id.slice(0, 8)}.mp4"`;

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
