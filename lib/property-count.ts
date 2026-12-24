import { photoHash, SAME_PROPERTY_SHARE, sharedShare } from "./fingerprint";
import { randomUUID } from "node:crypto";
import type { Ctx } from "./auth";
import { limitMessage, mayMake, PROPERTY_VIDEOS_CAP, PROPERTY_VIDEOS_DAYS, RECOUNT_NOTE, type Usage } from "./plans";
import { getProperties, type PropertyRecord } from "./properties";
import { getStore, type JobRow } from "./store";

/**
 * What a new video of a saved property counts as.
 *
 * A property counts once, at its first video; more videos of it are free (new price, better photos, English).
 * To stop an old property being reused for a different one, the photos decide: the new video is compared with
 * the first video of each "count" of the property. If at least half of its photos were in one of them, it
 * belongs to that count (free). Otherwise it starts a new count, which uses a property from the plan.
 * Also at most PROPERTY_VIDEOS_CAP videos per property in PROPERTY_VIDEOS_DAYS days.
 */
export interface CountDecision {
  key: string;
  /** The property already had videos, but the photos are mostly new: counted again. */
  recount: boolean;
  sourcePhotos: string[];
  photoHashes: (string | null)[];
  /** Videos of this property in the last PROPERTY_VIDEOS_DAYS days, and when the next one is allowed if capped. */
  recent: number;
  capped: { until: string } | null;
}

const live = (r: JobRow) => r.status !== "error";

/** Fingerprints of the property's photos, reusing those its earlier videos saved. */
async function hashesFor(prop: PropertyRecord, rows: JobRow[]): Promise<(string | null)[]> {
  const known = new Map<string, string>();
  for (const r of rows) {
    const names = r.input.sourcePhotos ?? [];
    names.forEach((n, i) => {
      const h = r.input.photoHashes?.[i];
      if (h) known.set(n, h);
    });
  }
  const props = getProperties();
  const out: (string | null)[] = new Array(prop.photos.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < prop.photos.length) {
      const i = next++;
      const name = prop.photos[i];
      out[i] = known.get(name) ?? (await props.readPhoto(prop.id, name).then(photoHash).catch(() => null));
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return out;
}

export async function decideCount(prop: PropertyRecord, jobId: string, now = new Date()): Promise<CountDecision> {
  const rows = (await getStore().listByProperty(prop.id, 1000)).filter(live).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const photoHashes = await hashesFor(prop, rows);
  const base = `p:${prop.id}`;

  // The cap: videos of this property in the last N days.
  const since = now.getTime() - PROPERTY_VIDEOS_DAYS * 86400_000;
  const recentRows = rows.filter((r) => new Date(r.created_at).getTime() > since);
  const capped =
    recentRows.length >= PROPERTY_VIDEOS_CAP
      ? { until: new Date(new Date(recentRows[recentRows.length - PROPERTY_VIDEOS_CAP].created_at).getTime() + PROPERTY_VIDEOS_DAYS * 86400_000).toISOString() }
      : null;
  const common = { sourcePhotos: prop.photos, photoHashes, recent: recentRows.length, capped };

  // Banners and carousels count a property too (data.counted), with the photos it had then.
  const marks = [...prop.data.counted].sort((a, b) => a.at.localeCompare(b.at));
  if (!rows.length && !marks.length) return { key: base, recount: false, ...common };

  // Each count of the property and the photos of its first video (or banner) that has fingerprints.
  const groups = new Map<string, string[] | null>();
  for (const m of marks) {
    if (!groups.has(m.key)) groups.set(m.key, m.photoHashes.length ? m.photoHashes : null);
    else if (!groups.get(m.key) && m.photoHashes.length) groups.set(m.key, m.photoHashes);
  }
  for (const r of rows) {
    const k = r.input.countKey ?? base;
    const h = (r.input.photoHashes ?? []).filter((x): x is string => !!x);
    if (!groups.has(k)) groups.set(k, h.length ? h : null);
    else if (!groups.get(k) && h.length) groups.set(k, h);
  }
  const mine = photoHashes.filter((x): x is string => !!x);
  // Photos we couldn't read, or videos from before fingerprints: no grounds to count again.
  let best: { key: string; share: number } | null = null;
  for (const [k, anchor] of groups) {
    const share = !mine.length || !anchor ? 1 : sharedShare(mine, anchor);
    if (share >= SAME_PROPERTY_SHARE && (!best || share > best.share)) best = { key: k, share };
  }
  if (best) return { key: best.key, recount: false, ...common };
  return { key: `${base}:${jobId.slice(0, 8)}`, recount: true, ...common };
}

/**
 * A banner or carousel is being downloaded, shared or published: count the property if nothing (video, banner) has
 * counted it with these photos yet. Returns null when it may go ahead, or the plan's limit message.
 */
export async function countForImages(ctx: Ctx, prop: PropertyRecord): Promise<{ ok: true } | { ok: false; error: string; usage: Usage | null }> {
  if (ctx.plan === "unlimited") return { ok: true };
  const d = await decideCount(prop, randomUUID());
  const { usageFor } = await import("./billing");
  const { usage, firsts } = await usageFor(ctx);
  if (firsts.has(d.key)) return { ok: true };
  const m = mayMake(usage, firsts, d.key);
  const { useCredit } = await import("./billing");
  if ((!m || (m === "credit" && !(await useCredit(ctx.workspaceId, d.key, `count:${prop.id}:${d.key}`).catch(() => false)))) && usage) {
    const msg = limitMessage(ctx.plan, { ...usage, credits: 0 });
    return { ok: false, error: d.recount ? `${RECOUNT_NOTE} ${msg}` : msg, usage };
  }
  const props = getProperties();
  const fresh = (await props.get(ctx.workspaceId, prop.id)) ?? prop;
  const mark = { key: d.key, at: new Date().toISOString(), photoHashes: d.photoHashes.filter((h): h is string => !!h) };
  await props.update(ctx.workspaceId, prop.id, { data: { ...fresh.data, counted: [...fresh.data.counted, mark] } });
  return { ok: true };
}
