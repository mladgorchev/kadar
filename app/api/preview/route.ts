import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { showTagFor } from "@/lib/plans";
import { requireCtx } from "@/lib/auth";
import { getAgencies, isId } from "@/lib/agencies";
import { getProperties, localPropertyDir, type PropertyRecord } from "@/lib/properties";
import { renderPreview } from "@/lib/render";
import { parseAgency, parseLang, parseProperty } from "@/lib/validate";
import type { Property } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 30;

const SAMPLE: Property = {
  title: "",
  type: "тристаен апартамент",
  city: "Бургас",
  neighbourhood: "Лазур",
  priceEur: 168000,
  sizeM2: 92,
  rooms: "3-стаен",
  floor: "4 от 8",
  construction: "тухла",
  description: "",
};
const CACHE = path.join(os.tmpdir(), "ogledom-preview-photos");

/** A property's cover on disk (kept in /tmp between previews, so it is downloaded once). */
async function coverFile(p: PropertyRecord): Promise<string | null> {
  const name = p.photos[0];
  if (!name) return null;
  const props = getProperties();
  if (props.kind === "local") return path.join(localPropertyDir(p.id), name);
  const file = path.join(CACHE, `${p.id}_${name}`);
  try {
    await fs.access(file);
    return file;
  } catch {}
  const url = (await props.photoUrls(p.id, [name]))[name];
  if (!url) return null;
  const res = await fetch(url);
  if (!res.ok) return null;
  await fs.mkdir(CACHE, { recursive: true });
  await fs.writeFile(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

/**
 * POST {agency, logo?, propertyId?, property?, lang}: two still frames of the video as it will be drawn,
 * one during the slideshow and the end card, as data URLs. With a property, its cover and details are used;
 * without one, the workspace's latest property with photos, else sample details on a plain backdrop.
 */
export async function POST(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const agency = parseAgency(body.agency);
  if (!agency.name) agency.name = "Име на агенцията";
  if (!agency.phone) agency.phone = "0888 123 456";

  const props = getProperties();
  let prop: PropertyRecord | null = null;
  if (isId(body.propertyId)) prop = await props.get(ctx.workspaceId, body.propertyId).catch(() => null);
  if (!prop) prop = (await props.list(ctx.workspaceId).catch(() => [])).find((p) => p.photos.length) ?? null;
  let property: Property = body.property ? parseProperty(body.property) : prop && isId(body.propertyId) ? parseProperty(prop.data) : SAMPLE;
  if (!property.priceEur && !property.sizeM2 && !property.city) property = { ...SAMPLE, ...Object.fromEntries(Object.entries(property).filter(([, v]) => v)) };

  const work = await fs.mkdtemp(path.join(os.tmpdir(), "ogledom-preview-"));
  try {
    let logoPath: string | null = null;
    // The logo comes as a data URL (unsaved edits), or from the saved client.
    let logo: string | null = typeof body.logo === "string" ? body.logo : null;
    if (!logo && isId(body.agencyId)) logo = (await getAgencies().get(ctx.workspaceId, body.agencyId).catch(() => null))?.logo ?? null;
    const m = logo && /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(logo);
    if (m && m[2].length < 2_000_000) {
      logoPath = path.join(work, `logo.${m[1] === "jpeg" ? "jpg" : m[1]}`);
      await fs.writeFile(logoPath, Buffer.from(m[2], "base64"));
    }
    const cover = prop ? await coverFile(prop).catch(() => null) : null;
    const out = await renderPreview(
      {
        property,
        agency,
        script: "",
        lang: parseLang(body.lang),
        photoPaths: cover ? [cover] : [],
        logoPath,
        showTag: showTagFor(ctx.plan),
      },
      work,
    );
    const [show, end] = await Promise.all([fs.readFile(out.show), fs.readFile(out.end)]);
    return NextResponse.json({
      show: `data:image/jpeg;base64,${show.toString("base64")}`,
      end: `data:image/jpeg;base64,${end.toString("base64")}`,
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  } finally {
    fs.rm(work, { recursive: true, force: true }).catch(() => {});
  }
}
