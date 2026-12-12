import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { FREE_VIDEOS, requireCtx } from "@/lib/auth";
import { getAgencies, isId } from "@/lib/agencies";
import { getProperties, type PropertyRecord } from "@/lib/properties";
import { getStore, propertyKey } from "@/lib/store";
import { parseAgency, parseLang, parseProperty, parseVoice } from "@/lib/validate";

export const runtime = "nodejs";

const MAX_PHOTOS = 15;
const MAX_BYTES = 15 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/**
 * Create a job and hand back one signed upload URL per photo (+ logo).
 * Body: { data: {property, agency, script, lang, voice}, photos: [{type, size}], logo?: {type, size}, agencyId? }
 * Or from a saved property: { propertyId, data: {agency, script, lang, voice}, logo? }: its details and photos are
 * used (the photos are copied inside Storage, nothing is uploaded again) and only the logo is uploaded.
 */
export async function POST(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const body = await req.json().catch(() => null);
  if (!body?.data) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const script = typeof body.data.script === "string" ? body.data.script.replace(/\s+/g, " ").trim().slice(0, 1200) : "";
  if (!script) return NextResponse.json({ error: "Текстът е празен." }, { status: 400 });

  let prop: PropertyRecord | null = null;
  if (isId(body.propertyId)) {
    prop = await getProperties().get(ctx.workspaceId, body.propertyId).catch(() => null);
    if (!prop) return NextResponse.json({ error: "Имотът не е намерен." }, { status: 404 });
    if (!prop.photos.length) return NextResponse.json({ error: "Добавете поне една снимка на имота." }, { status: 400 });
    if (prop.photos.length > MAX_PHOTOS) return NextResponse.json({ error: `За видеото: най-много ${MAX_PHOTOS} снимки. Махнете някои от имота.` }, { status: 400 });
  }

  const photos: { type: string; size: number }[] = prop ? [] : Array.isArray(body.photos) ? body.photos : [];
  if (!prop && !photos.length) return NextResponse.json({ error: "Добавете поне една снимка." }, { status: 400 });
  if (photos.length > MAX_PHOTOS) return NextResponse.json({ error: `Най-много ${MAX_PHOTOS} снимки.` }, { status: 400 });
  for (const [i, p] of photos.entries()) {
    if (!EXT[p?.type] || !(p.size > 0) || p.size > MAX_BYTES) {
      return NextResponse.json({ error: `Снимка ${i + 1} трябва да е JPEG, PNG или WebP под 15 MB.` }, { status: 400 });
    }
  }
  const files = photos.map((p, i) => ({ name: `photo_${String(i).padStart(2, "0")}.${EXT[p.type]}`, contentType: p.type }));
  let logo: string | null = null;
  if (body.logo && EXT[body.logo.type] && body.logo.size > 0 && body.logo.size <= 5 * 1024 * 1024) {
    logo = `logo.${EXT[body.logo.type]}`;
    files.push({ name: logo, contentType: body.logo.type });
  }

  // A saved agency this video belongs to (optional), checked so a stale id doesn't break the insert.
  let agencyId: string | undefined = prop?.agencyId ?? undefined;
  if (!agencyId && isId(body.agencyId)) {
    try {
      agencyId = (await getAgencies().get(ctx.workspaceId, body.agencyId))?.id;
    } catch {
      agencyId = undefined; // agencies table not set up yet: still make the video
    }
  }

  const store = getStore();
  const property = prop ? parseProperty(prop.data) : parseProperty(body.data.property);

  // Free plan: a few different properties. More videos of a property already made are free.
  if (ctx.plan === "free") {
    const made = await store.propertyKeys(ctx.workspaceId);
    const key = prop ? `p:${prop.id}` : propertyKey(property);
    if (!made.has(key) && made.size >= FREE_VIDEOS) {
      return NextResponse.json({ error: `Използвахте безплатните ${FREE_VIDEOS} имота. Свържете се с нас за пакет или абонамент.`, code: "limit" }, { status: 402 });
    }
  }

  const id = randomUUID();
  await store.createJob(id, {
    property,
    agency: parseAgency(body.data.agency),
    script,
    lang: parseLang(body.data.lang),
    voice: parseVoice(body.data.voice),
    photos: prop ? prop.photos.map((n, i) => `photo_${String(i).padStart(2, "0")}.${n.split(".").pop()}`) : files.filter((f) => f.name.startsWith("photo_")).map((f) => f.name),
    logo,
    // Free videos always carry the tag; otherwise SHOW_TAG decides. Never set from the client.
    showTag: ctx.plan === "free" || process.env.SHOW_TAG !== "false",
    agencyId,
    workspaceId: ctx.userId ? ctx.workspaceId : undefined,
    propertyId: prop?.id,
  });
  if (prop) {
    const props = getProperties();
    try {
      await props.copyToJob(prop.id, prop.photos, id);
    } catch (e) {
      await store.updateJob(id, { status: "error", error: (e as Error).message }).catch(() => {});
      return NextResponse.json({ error: (e as Error).message }, { status: 500 });
    }
    await props.touch(prop.id).catch(() => {});
  }
  const uploads = await store.uploadTargets(id, files);
  return NextResponse.json({ id, uploads });
}
