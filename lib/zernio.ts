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
}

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

/** The workspace's profile id, created the first time. */
export async function profileFor(workspaceId: string, name: string): Promise<string> {
  const found = await call<{ profiles: { _id: string }[] }>(`/profiles?externalId=${encodeURIComponent(workspaceId)}`);
  if (found.profiles?.[0]?._id) return found.profiles[0]._id;
  try {
    const made = await call<{ profile: { _id: string } }>("/profiles", { method: "POST", body: JSON.stringify({ name: (name || "Огледом").slice(0, 80), externalId: workspaceId }) });
    return made.profile._id;
  } catch (e) {
    const id = ((e as { data?: { details?: { existingProfileId?: string } } }).data?.details?.existingProfileId) ?? null;
    if (id) return id;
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

/** Where to send the agent to connect an account; Zernio brings them back to `returnTo`. */
export async function connectUrl(profileId: string, platform: Platform, returnTo: string): Promise<string> {
  const r = await call<{ authUrl: string }>(`/connect/${platform}?profileId=${encodeURIComponent(profileId)}&redirect_url=${encodeURIComponent(returnTo)}`);
  return r.authUrl;
}

export async function disconnect(accountId: string): Promise<void> {
  await call(`/accounts/${encodeURIComponent(accountId)}`, { method: "DELETE" });
}

/**
 * Post a video with its text to one account, now or at `at` (ISO). Instagram: a Reel that also shows in the
 * feed. TikTok: public, comments, duets and stitches on, which TikTok requires us to state.
 */
export async function postVideo(o: { accountId: string; platform: Platform; videoUrl: string; text: string; at: string | null; key: string }): Promise<PostResult> {
  const body: Record<string, unknown> = {
    content: o.text,
    mediaItems: [{ type: "video", url: o.videoUrl }],
    platforms: [{ platform: o.platform, accountId: o.accountId, ...(o.platform === "instagram" ? { platformSpecificData: { shareToFeed: true } } : {}) }],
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
    const r = await call<{ post: { _id: string; status: string; platforms?: { platformPostUrl?: string | null; errorMessage?: string | null }[] } }>(`/posts/${encodeURIComponent(id)}`);
    const p = r.post.platforms?.[0];
    return { id: r.post._id, status: r.post.status, url: p?.platformPostUrl ?? null, error: p?.errorMessage ?? null };
  } catch {
    return null;
  }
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
