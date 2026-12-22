/**
 * The posting service behind „Публикувай“: Zernio (zernio.com). It holds Meta's and TikTok's approvals, so
 * agencies connect their Facebook page, Instagram and TikTok through it and we post through its API.
 * Everything Zernio-specific is in this file; lib/publish.ts uses only what it exports, so another service can
 * take its place by rewriting this file.
 *
 * Each workspace is one Zernio profile, found by externalId = workspace id. Needs ZERNIO_API_KEY.
 */

const BASE = "https://zernio.com/api/v1";

export type Platform = "facebook" | "instagram" | "tiktok";
export const PLATFORMS: Platform[] = ["facebook", "instagram", "tiktok"];

export interface Account {
  id: string;
  platform: Platform;
  username: string;
}

export interface PostResult {
  id: string;
  status: string;
  url: string | null;
  error: string | null;
  /** When the post disappeared from the network (deleted there by hand or taken down), found by Zernio's sync. */
  removedAt?: string | null;
}

/** Networks that let an app delete a published post (Instagram and TikTok don't). */
export const CAN_DELETE: Platform[] = ["facebook"];

export interface Stats {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  reach: number;
  url: string | null;
  at: string | null;
}

export function zernioOn(): boolean {
  return !!process.env.ZERNIO_API_KEY;
}

async function call<T>(path: string, init: RequestInit & { body?: string } = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.ZERNIO_API_KEY}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text.slice(0, 200) };
  }
  if (!res.ok && res.status !== 207) {
    const d = (data ?? {}) as { error?: string; message?: string; code?: string };
    throw Object.assign(new Error(d.error || d.message || `Zernio ${res.status}`), { status: res.status, code: d.code, data });
  }
  return data as T;
}

/**
 * The workspace's profile id, created the first time. Zernio wants profile names unique, and many workspaces share a
 * name (the default one), so the name carries the workspace id. A profile is only ever taken if its externalId is
 * this workspace: never another agency's.
 */
export async function profileFor(workspaceId: string, name: string): Promise<string> {
  const own = async () => {
    const found = await call<{ profiles: { _id: string; externalId?: string }[] }>(`/profiles?externalId=${encodeURIComponent(workspaceId)}`);
    return found.profiles?.find((p) => p.externalId === workspaceId)?._id ?? null;
  };
  const hit = await own();
  if (hit) return hit;
  try {
    const made = await call<{ profile: { _id: string } }>("/profiles", {
      method: "POST",
      body: JSON.stringify({ name: `${(name || "Огледом").slice(0, 60)} · ${workspaceId.slice(0, 8)}`, externalId: workspaceId }),
    });
    return made.profile._id;
  } catch (e) {
    // Made by a request running at the same time: look it up again, by workspace only.
    if ((e as { code?: string }).code === "profile_external_id_conflict") {
      const again = await own();
      if (again) return again;
    }
    throw e;
  }
}

export async function accounts(profileId: string): Promise<Account[]> {
  const r = await call<{ accounts: { _id: string; platform: string; username?: string; displayName?: string; name?: string; isActive?: boolean }[] }>(
    `/accounts?profileId=${encodeURIComponent(profileId)}`,
  );
  return (r.accounts ?? [])
    .filter((a) => a.isActive !== false && PLATFORMS.includes(a.platform as Platform))
    .map((a) => ({ id: a._id, platform: a.platform as Platform, username: a.displayName || a.username || a.name || "" }));
}

/** Our name on the short screen Zernio shows before the network's own login. */
export interface Brand {
  name: string;
  logo: string;
  color: string;
}

/** Where to send the agent to connect an account; Zernio brings them back to `returnTo`. */
export async function connectUrl(profileId: string, platform: Platform, returnTo: string, brand?: Brand): Promise<string> {
  const q = new URLSearchParams({ profileId, redirect_url: returnTo });
  if (brand) {
    q.set("welcome", "true");
    q.set("brandName", brand.name);
    q.set("logoUrl", brand.logo);
    q.set("primaryColor", brand.color);
  }
  const r = await call<{ authUrl: string }>(`/connect/${platform}?${q}`);
  return r.authUrl;
}

export async function disconnect(accountId: string): Promise<void> {
  await call(`/accounts/${encodeURIComponent(accountId)}`, { method: "DELETE" });
}

/**
 * Post a video, or one or more images, with its text to one account, now or at `at` (ISO). A video on Instagram is a
 * Reel that also shows in the feed; several images are a carousel (Instagram) or a multi-photo post (Facebook).
 * TikTok: public, comments, duets and stitches on, which TikTok requires us to state.
 */
export async function postMedia(o: {
  accountId: string;
  platform: Platform;
  media: { type: "video" | "image"; url: string }[];
  text: string;
  at: string | null;
  key: string;
}): Promise<PostResult> {
  const video = o.media.some((m) => m.type === "video");
  const body: Record<string, unknown> = {
    content: o.text,
    mediaItems: o.media,
    platforms: [{ platform: o.platform, accountId: o.accountId, ...(o.platform === "instagram" && video ? { platformSpecificData: { shareToFeed: true } } : {}) }],
    timezone: "Europe/Sofia",
  };
  if (o.at) body.scheduledFor = o.at;
  else body.publishNow = true;
  if (o.platform === "tiktok")
    body.tiktokSettings = {
      privacy_level: "PUBLIC_TO_EVERYONE",
      allow_comment: true,
      allow_duet: true,
      allow_stitch: true,
      content_preview_confirmed: true,
      express_consent_given: true,
    };
  const r = await call<{ post: { _id: string; status: string; platforms?: { platformPostUrl?: string | null; errorMessage?: string | null }[] } }>("/posts", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Idempotency-Key": o.key },
  });
  const p = r.post.platforms?.[0];
  return { id: r.post._id, status: r.post.status, url: p?.platformPostUrl ?? null, error: p?.errorMessage ?? null };
}

/** A post's current state (published, scheduled, failed…) and its link once it has one. */
export async function postState(id: string): Promise<PostResult | null> {
  try {
    const r = await call<{
      post: { _id: string; status: string; platforms?: { platformPostUrl?: string | null; errorMessage?: string | null; removedFromPlatformAt?: string | null }[] };
    }>(`/posts/${encodeURIComponent(id)}`);
    const p = r.post.platforms?.[0];
    return { id: r.post._id, status: r.post.status, url: p?.platformPostUrl ?? null, error: p?.errorMessage ?? null, removedAt: p?.removedFromPlatformAt ?? null };
  } catch {
    return null;
  }
}

/** Cancel a scheduled post (at least a minute before its time): Zernio deletes it, so nothing goes out. */
export async function cancelPost(id: string): Promise<void> {
  await call(`/posts/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** Delete a published post from the network itself (Facebook only, see CAN_DELETE). Zernio keeps it as cancelled. */
export async function unpublish(id: string, platform: Platform, accountId?: string): Promise<void> {
  await call(`/posts/${encodeURIComponent(id)}/unpublish`, { method: "POST", body: JSON.stringify({ platform, ...(accountId ? { accountId } : {}) }) });
}

/** Likes, views and the rest for the profile's posts made through us, by our post id. Refreshed by Zernio about every 90 minutes. */
export async function stats(profileId: string): Promise<Map<string, Stats>> {
  const from = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  const r = await call<{ posts?: { latePostId?: string; _id: string; platformPostUrl?: string; publishedAt?: string; analytics?: Partial<Record<string, number>> }[] }>(
    `/analytics?profileId=${encodeURIComponent(profileId)}&source=late&fromDate=${from}&limit=100`,
  );
  const out = new Map<string, Stats>();
  for (const p of r.posts ?? []) {
    const a = p.analytics ?? {};
    const n = (k: string) => (typeof a[k] === "number" ? (a[k] as number) : 0);
    out.set(p.latePostId || p._id, {
      views: n("views"),
      likes: n("likes"),
      comments: n("comments"),
      shares: n("shares"),
      saves: n("saves"),
      reach: n("reach"),
      url: p.platformPostUrl ?? null,
      at: p.publishedAt ?? null,
    });
  }
  return out;
}
