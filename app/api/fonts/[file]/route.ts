import { promises as fs } from "fs";
import path from "path";

export const runtime = "nodejs";

const FONTS_DIR = process.env.FONTS_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "fonts");

/** The bundled video fonts, so the brand page can show each font as it looks. Only .ttf files from fonts/. */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!/^[A-Za-z0-9-]+\.ttf$/.test(file)) return new Response("Not found", { status: 404 });
  try {
    const data = await fs.readFile(path.join(FONTS_DIR, file));
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": "font/ttf", "Cache-Control": "public, max-age=31536000, immutable" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
