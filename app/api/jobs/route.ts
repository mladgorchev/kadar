import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { personName, requireCtx } from "@/lib/auth";
import { copyIntroToJob } from "@/lib/intro";
import { getAdmin } from "@/lib/supabase-admin";
import { allowance, useCredit } from "@/lib/billing";
import { capMessage, featuresOf, limitMessage, RECOUNT_NOTE, showTagFor } from "@/lib/plans";
import { type CountDecision, decideCount } from "@/lib/property-count";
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

  // Plan limits count properties: more videos of a property already made are free, while its photos stay the same.
  const id = randomUUID();
  let count: CountDecision | null = null;
  if (prop) {
    try {
      count = await decideCount(prop, id);
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 500 });
    }
  }
  if (ctx.plan !== "unlimited") {
    if (count?.capped) return NextResponse.json({ error: capMessage(count.capped.until), code: "cap" }, { status: 429 });
    const key = count ? count.key : propertyKey(property);
    const { ok, credit, usage } = await allowance(ctx, key);
    // Over the plan's limit, a bought property is used (once: later videos of it are free like any other).
    const paidWithCredit = ok && credit && ctx.userId ? await useCredit(ctx.workspaceId, key, `job:${id}`).catch(() => false) : !credit;
    if ((!ok || !paidWithCredit) && usage) {
      const msg = limitMessage(ctx.plan, { ...usage, credits: 0 });
      return NextResponse.json({ error: count?.recount ? `${RECOUNT_NOTE} ${msg}` : msg, code: "limit", usage }, { status: 402 });
    }
  }

  // „Видео интро“: the recording of the agent on the property (else the person making the video), if they have one on.
  const agency = parseAgency(body.data.agency);
  // The agent's own name and phone („телефон на агента“) are in the Агент and Агенция plans and the trial.
  if (agency.agent && !featuresOf({ plan: ctx.plan, createdAt: ctx.createdAt }).agentContact) {
    delete agency.agent;
    if (typeof body.data.agency?.officePhone === "string") agency.phone = body.data.agency.officePhone;
  }
  let intro: { file: string; name: string; agency: string } | undefined;
  if (ctx.userId && store.kind === "supabase") {
    try {
      const agentId = typeof prop?.data?.agentId === "string" && isId(prop.data.agentId) ? prop.data.agentId : "";
      const db = getAdmin()!;
      let who = ctx.userId;
      if (agentId && agentId !== ctx.userId) {
        const { data: m } = await db.from("workspace_members").select("user_id").eq("workspace_id", ctx.workspaceId).eq("user_id", agentId).maybeSingle();
        if (m) who = agentId;
      }
      const file = await copyIntroToJob(who, id);
      if (file) {
        const { data: u } = await db.auth.admin.getUserById(who);
        intro = { file, name: personName(u.user?.user_metadata) ?? "", agency: agency.name };
      }
    } catch (e) {
      console.error("[jobs] intro", e);
    }
  }

  await store.createJob(id, {
    property,
    agency,
    script,
    lang: parseLang(body.data.lang),
    voice: parseVoice(body.data.voice),
    photos: prop ? prop.photos.map((n, i) => `photo_${String(i).padStart(2, "0")}.${n.split(".").pop()}`) : files.filter((f) => f.name.startsWith("photo_")).map((f) => f.name),
    logo,
    // Free videos always carry the tag, paid ones never; the owner's follow SHOW_TAG. Never set from the client.
    showTag: showTagFor(ctx.plan),
    agencyId,
    workspaceId: ctx.userId ? ctx.workspaceId : undefined,
    propertyId: prop?.id,
    ...(intro ? { intro } : {}),
    ...(count ? { countKey: count.key, sourcePhotos: count.sourcePhotos, photoHashes: count.photoHashes } : {}),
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
