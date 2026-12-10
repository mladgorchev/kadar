import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { createJobDir, enqueue } from "@/lib/jobs";
import { parseAgency, parseLang, parseProperty } from "@/lib/validate";

export const runtime = "nodejs";

const MAX_PHOTOS = 15;
const MAX_BYTES = 15 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });
  }
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(String(form.get("data") ?? "{}"));
  } catch {
    return NextResponse.json({ error: "Invalid data field" }, { status: 400 });
  }

  const script = typeof data.script === "string" ? data.script.replace(/\s+/g, " ").trim().slice(0, 1200) : "";
  if (!script) return NextResponse.json({ error: "The script is empty" }, { status: 400 });

  const photos = form.getAll("photos").filter((f): f is File => f instanceof File);
  if (!photos.length) return NextResponse.json({ error: "Add at least one photo" }, { status: 400 });
  if (photos.length > MAX_PHOTOS) return NextResponse.json({ error: `At most ${MAX_PHOTOS} photos` }, { status: 400 });

  const { id, dir } = await createJobDir();
  const photoPaths: string[] = [];
  for (let i = 0; i < photos.length; i++) {
    const f = photos[i];
    const ext = EXT[f.type];
    if (!ext || f.size > MAX_BYTES) {
      await fs.rm(dir, { recursive: true, force: true });
      return NextResponse.json({ error: `Photo ${i + 1} must be a JPEG, PNG or WebP under 15 MB` }, { status: 400 });
    }
    const p = path.join(dir, `photo_${String(i).padStart(2, "0")}.${ext}`);
    await fs.writeFile(p, Buffer.from(await f.arrayBuffer()));
    photoPaths.push(p);
  }

  let logoPath: string | null = null;
  const logo = form.get("logo");
  if (logo instanceof File && logo.size > 0) {
    const ext = EXT[logo.type];
    if (ext && logo.size <= 5 * 1024 * 1024) {
      logoPath = path.join(dir, `logo.${ext}`);
      await fs.writeFile(logoPath, Buffer.from(await logo.arrayBuffer()));
    }
  }

  const job = enqueue(id, {
    property: parseProperty(data.property),
    agency: parseAgency(data.agency),
    script,
    lang: parseLang(data.lang),
    photoPaths,
    logoPath,
    // Free videos carry the tag; a paid plan would turn it off server-side, not from the client.
    showTag: process.env.SHOW_TAG !== "false",
  });
  return NextResponse.json({ id: job.id });
}
