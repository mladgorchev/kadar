import { getAdmin } from "@/lib/supabase-admin";
import { NextResponse } from "next/server";
import { getAgencies, isId } from "@/lib/agencies";
import { requireCtx } from "@/lib/auth";
import { getProperties, MAX_PROPERTY_PHOTOS, parsePropertyData, PHOTO_NAME, REF_RE, type PropertyData, type PropertyPatch, type PropertyStatus, STATUSES, withLog } from "@/lib/properties";
import { formatPrice } from "@/lib/format";
import { getStore } from "@/lib/store";
import { videoView } from "@/lib/videos";

async function isMember(ws: string, userId: string): Promise<boolean> {
  const { data } = await getAdmin()!.from("workspace_members").select("user_id").eq("workspace_id", ws).eq("user_id", userId).maybeSingle();
  return !!data;
}

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const norm = (v: string | undefined) => (v ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const LOCKED_PLACE = "Градът и кварталът не се сменят, след като имотът има видео. За друг имот създайте нов имот.";

/** GET: the property, links to its photos (1 hour) and its videos. */
export async function GET(req: Request, { params }: Params) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const props = getProperties();
    const p = await props.get(ctx.workspaceId, id);
    if (!p) return NextResponse.json({ error: "Имотът не е намерен." }, { status: 404 });
    const store = getStore();
    // Improved photos also bring their original, for the before/after view.
    const originals = (p.data.originals ?? {}) as Record<string, string>;
    const kept = p.photos.map((n) => originals[n]).filter(Boolean);
    const [urls, rows] = await Promise.all([props.photoUrls(id, [...p.photos, ...kept]), store.listByProperty(id, 50).catch(() => [])]);
    const videos = await Promise.all(rows.map((r) => videoView(store, r)));
    const photos = p.photos.map((name) => ({ name, url: urls[name] ?? null, original: originals[name] ? (urls[originals[name]] ?? null) : null }));
    return NextResponse.json({ property: p, photos, videos });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

const STATUS_TEXT: Record<PropertyStatus, string> = {
  active: "Статус: в продажба",
  reduced: "Статус: намалена цена",
  reserved: "Статус: резервиран",
  sold: "Статус: продаден",
  rented: "Статус: отдаден",
};
const LOG_TEXT = { banner: "Банер", carousel: "Карусел", text: "Текст", page: "Страница", share: "Споделено", photos: "Снимки" } as const;

/**
 * PUT {data?, agencyId?, photos?, status?, event?}: save details, the client, or the photos' order (photos left out
 * are deleted). status {status, price?} moves the property on (a lower price keeps the old one for „Намалена цена“);
 * event {kind, text} adds a line to its history (a banner or carousel made, a text copied…). The status, old price
 * and history are kept by the server: saving the details doesn't change them.
 */
export async function PUT(req: Request, { params }: Params) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    const props = getProperties();
    const cur = await props.get(ctx.workspaceId, id);
    if (!cur) return NextResponse.json({ error: "Имотът не е намерен." }, { status: 404 });
    const patch: PropertyPatch = {};
    const own = { status: cur.data.status, oldPrice: cur.data.oldPrice, log: cur.data.log, posts: cur.data.posts, counted: cur.data.counted, originals: cur.data.originals, agentId: cur.data.agentId };
    if (body.data) {
      patch.data = { ...parsePropertyData(body.data), ...own };
      // Saves that don't send the channel texts (older pages, other screens) keep them.
      if (body.data.texts === undefined) patch.data.texts = cur.data.texts;
      // After the first video the place is fixed: another city or quarter is another property.
      const moved = (["city", "neighbourhood"] as const).filter((f) => norm(cur.data[f]) && norm(patch.data![f]) !== norm(cur.data[f]));
      if (moved.length) {
        const made = (await getStore().listByProperty(id, 50)).some((r) => r.status !== "error");
        if (made) return NextResponse.json({ error: LOCKED_PLACE, code: "place" }, { status: 400 });
      }
    }
    // The agent on the property: someone in this workspace, or "" for none.
    if (typeof body.agentId === "string") {
      const agentId = body.agentId;
      if (agentId && !(ctx.userId && isId(agentId) && (await isMember(ctx.workspaceId, agentId)))) {
        return NextResponse.json({ error: "Този човек не е в екипа." }, { status: 400 });
      }
      patch.data = { ...(patch.data ?? cur.data), agentId };
    }
    if (body.agencyId === null) patch.agencyId = null;
    else if (isId(body.agencyId)) {
      const a = await getAgencies().get(ctx.workspaceId, body.agencyId).catch(() => null);
      if (a) patch.agencyId = a.id;
    }
    if (body.status && STATUSES.includes(body.status.status)) {
      let d: PropertyData = patch.data ?? cur.data;
      const status = body.status.status as PropertyStatus;
      const price = typeof body.status.price === "number" && Number.isFinite(body.status.price) && body.status.price > 0 ? Math.round(body.status.price) : null;
      let line = STATUS_TEXT[status];
      if (status === "reduced") {
        if (!price) return NextResponse.json({ error: "Въведете новата цена." }, { status: 400 });
        if (d.priceEur && price >= d.priceEur) return NextResponse.json({ error: "Новата цена трябва да е по-ниска от сегашната." }, { status: 400 });
        line = `Цената е намалена${d.priceEur ? ` от ${formatPrice(d.priceEur)}` : ""} на ${formatPrice(price)}`;
        d = { ...d, oldPrice: d.priceEur ?? d.oldPrice, priceEur: price };
      } else if (status === "active") {
        d = { ...d, oldPrice: null };
      }
      patch.data = withLog({ ...d, status }, "status", line);
    }
    if (body.event && body.event.kind in LOG_TEXT && typeof body.event.text === "string") {
      const kind = body.event.kind as keyof typeof LOG_TEXT;
      patch.data = withLog(patch.data ?? cur.data, kind, `${LOG_TEXT[kind]}: ${body.event.text.replace(/\s+/g, " ").trim().slice(0, 120)}`);
    }
    if (typeof body.ref === "string") {
      const ref = body.ref.replace(/\s+/g, " ").trim();
      if (!REF_RE.test(ref)) return NextResponse.json({ error: "Номерът може да има до 30 букви, цифри и знаците - / . # _" }, { status: 400 });
      if (ref !== cur.ref) {
        const taken = (await props.list(ctx.workspaceId)).some((x) => x.id !== id && x.ref === ref);
        if (taken) return NextResponse.json({ error: "Този номер вече е на друг имот." }, { status: 400 });
        patch.ref = ref;
      }
    }
    let gone: string[] = [];
    // „Подобри снимките“: put an improved photo in the original's place, or bring the original back.
    const swap = body.replacePhoto ?? body.restorePhoto;
    if (swap) {
      const stored = new Set(await props.listFiles(id));
      const originals = { ...cur.data.originals };
      const photos = [...cur.photos];
      if (body.replacePhoto) {
        const { from, to } = body.replacePhoto as { from?: unknown; to?: unknown };
        if (typeof from !== "string" || typeof to !== "string" || !photos.includes(from) || !stored.has(to) || photos.includes(to))
          return NextResponse.json({ error: "Снимката не е намерена." }, { status: 400 });
        photos[photos.indexOf(from)] = to;
        // Improving an improved photo keeps the very first original; the in-between version goes.
        originals[to] = originals[from] ?? from;
        if (originals[from]) {
          delete originals[from];
          gone.push(from);
        }
      } else {
        const name = String(body.restorePhoto);
        const orig = originals[name];
        if (!orig || !photos.includes(name) || !stored.has(orig)) return NextResponse.json({ error: "Няма оригинал за тази снимка." }, { status: 400 });
        photos[photos.indexOf(name)] = orig;
        delete originals[name];
        gone.push(name);
      }
      patch.photos = photos;
      patch.data = { ...(patch.data ?? cur.data), originals };
    }
    if (Array.isArray(body.photos)) {
      // Only files that really are in this property's folder, in the order given.
      const stored = new Set(await props.listFiles(id));
      const wanted = [...new Set((body.photos as unknown[]).filter((n): n is string => typeof n === "string" && PHOTO_NAME.test(n) && stored.has(n)))];
      if (wanted.length > MAX_PROPERTY_PHOTOS) return NextResponse.json({ error: `Най-много ${MAX_PROPERTY_PHOTOS} снимки.` }, { status: 400 });
      patch.photos = wanted;
      // The originals of improved photos stay, for „Върни оригинала“; removing an improved photo removes its original.
      const originals = Object.fromEntries(Object.entries(cur.data.originals).filter(([k]) => wanted.includes(k)));
      const keep = new Set([...wanted, ...Object.values(originals)]);
      gone = [...stored].filter((n) => !keep.has(n));
      patch.data = { ...(patch.data ?? cur.data), originals };
    }
    const p = await props.update(ctx.workspaceId, id, patch);
    if (gone.length) await props.removeFiles(id, gone).catch(() => {});
    return NextResponse.json({ property: p });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** DELETE: the property and its photos. Its videos stay (in the Видеа list). */
export async function DELETE(req: Request, { params }: Params) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    await getProperties().remove(ctx.workspaceId, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
