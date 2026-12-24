import type { Ctx } from "./auth";
import { featuresOf } from "./plans";
import { getProperties, MAX_POSTS, withLog, type PublishedPost } from "./properties";
import { getStore } from "./store";
import * as service from "./zernio";
import type { Platform } from "./zernio";

/**
 * „Публикувай“: each workspace connects its Facebook page, Instagram and TikTok once, then posts a property's
 * video with the channel's text, now or later, and sees likes and views. Through a posting service (lib/zernio.ts).
 * In the paid plans and the trial: each connected account costs us money.
 */

export { PLATFORMS, type Platform } from "./zernio";
export const publishOn = service.zernioOn;
export const PLATFORM_NAME: Record<Platform, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok" };

export function allowed(ctx: Ctx): boolean {
  return featuresOf({ plan: ctx.plan, createdAt: ctx.createdAt }).publish;
}

const profiles = new Map<string, string>();
export async function profileOf(ctx: Ctx): Promise<string> {
  const hit = profiles.get(ctx.workspaceId);
  if (hit) return hit;
  const id = await service.profileFor(ctx.workspaceId, ctx.workspaceName);
  profiles.set(ctx.workspaceId, id);
  return id;
}

export async function accountsOf(ctx: Ctx) {
  return service.accounts(await profileOf(ctx));
}

export async function connect(ctx: Ctx, platform: Platform, returnTo: string, brand?: service.Brand) {
  return service.connectUrl(await profileOf(ctx), platform, returnTo, brand);
}

export async function disconnect(ctx: Ctx, accountId: string) {
  const mine = await accountsOf(ctx);
  if (!mine.some((a) => a.id === accountId)) throw new Error("Профилът не е намерен.");
  await service.disconnect(accountId);
}

/** Longest wait for a scheduled post: the video's link is signed for 7 days. */
export const MAX_SCHEDULE_DAYS = 6;

export type PostKind = "video" | "banner" | "carousel";
const KIND_WORD: Record<PostKind, string> = { video: "видео", banner: "банер", carousel: "карусел" };

/**
 * Post the property's newest video to the workspace's account on `platform`. Facebook gets the 4:5 copy when there
 * is one (it fills more of the feed); Instagram (as a Reel) and TikTok get 9:16.
 */
export async function publishVideo(ctx: Ctx, propertyId: string, o: { platform: Platform; text: string; at: string | null }): Promise<PublishedPost> {
  const p = await getProperties().get(ctx.workspaceId, propertyId);
  if (!p) throw new Error("Имотът не е намерен.");
  const store = getStore();
  const job = (await store.listByProperty(propertyId, 20)).find((j) => j.status === "done");
  if (!job) throw new Error("Още няма видео за този имот.");
  const urls = await store.videoUrls(job.id);
  const videoUrl = o.platform === "facebook" && urls.feed ? urls.feed : urls.play;
  if (!/^https:\/\//.test(videoUrl)) throw new Error("Видеото трябва да е в облачното хранилище (Supabase), за да се публикува.");
  return post(ctx, propertyId, { ...o, kind: "video", media: [{ type: "video", url: videoUrl }], key: job.id });
}

/** Post a banner (one image) or a carousel (2–10 slides) uploaded with mediaTargets, to Facebook or Instagram. */
export async function publishImages(ctx: Ctx, propertyId: string, o: { platform: Platform; kind: "banner" | "carousel"; names: string[]; text: string; at: string | null }) {
  if (o.platform === "tiktok") throw new Error("В TikTok се публикува само видео.");
  const p = await getProperties().get(ctx.workspaceId, propertyId);
  if (!p) throw new Error("Имотът не е намерен.");
  // Signed for 7 days, so a post scheduled up to 6 days ahead can still fetch them.
  const urls = await getProperties().mediaUrls(propertyId, o.names, 7 * 24 * 3600);
  return post(ctx, propertyId, { ...o, media: urls.map((url) => ({ type: "image" as const, url })), key: o.names.join(",") });
}

async function post(
  ctx: Ctx,
  propertyId: string,
  o: { platform: Platform; kind: PostKind; media: { type: "video" | "image"; url: string }[]; text: string; at: string | null; key: string },
): Promise<PublishedPost> {
  const props = getProperties();
  const account = (await accountsOf(ctx)).find((a) => a.platform === o.platform);
  if (!account) throw new Error(`Първо свържете ${PLATFORM_NAME[o.platform]}.`);
  const text = o.text.trim().slice(0, o.platform === "tiktok" ? 2200 : 5000);
  if (!text) throw new Error("Няма текст за публикацията.");
  const r = await service.postMedia({
    accountId: account.id,
    platform: o.platform,
    media: o.media,
    text,
    at: o.at,
    key: `${propertyId}-${o.platform}-${o.key}-${o.at ?? "now"}-${text.length}`.slice(0, 250),
  });
  const saved: PublishedPost = {
    id: r.id,
    kind: o.kind,
    platform: o.platform,
    account: account.username,
    accountId: account.id,
    at: new Date().toISOString(),
    scheduledFor: o.at,
    status: r.status,
    url: r.url,
    error: r.error,
  };
  const fresh = (await props.get(ctx.workspaceId, propertyId))!;
  const when = o.at ? `за ${new Date(o.at).toLocaleString("bg-BG", { timeZone: "Europe/Sofia", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}` : "";
  const data = withLog(
    { ...fresh.data, posts: [...fresh.data.posts, saved].slice(-MAX_POSTS) },
    "publish",
    `Публикувано: ${KIND_WORD[o.kind]} във ${PLATFORM_NAME[o.platform]}${when ? `, ${when}` : ""}`,
  );
  await props.update(ctx.workspaceId, propertyId, { data });
  return saved;
}

/** The property's posts with their latest state and numbers. Updates states that changed (published, failed). */
export async function postsWithStats(ctx: Ctx, propertyId: string) {
  const props = getProperties();
  const p = await props.get(ctx.workspaceId, propertyId);
  if (!p) throw new Error("Имотът не е намерен.");
  const posts = p.data.posts;
  if (!posts.length) return [];
  const now = Date.now();
  const pending = posts.filter((x) => !["published", "failed", "cancelled", "deleted"].includes(x.status) || (x.status === "published" && !x.url));
  // Published posts of the last 60 days: every 2 hours, see whether they were deleted on the network by hand.
  const live = posts.filter(
    (x) => x.status === "published" && x.url && !x.removedAt && now - Date.parse(x.at) < 60 * 864e5 && (!x.checkedAt || now - Date.parse(x.checkedAt) > 2 * 3600e3),
  );
  let changed = false;
  for (const x of [...pending.slice(-10), ...live.slice(-5)]) {
    const s = await service.postState(x.id);
    x.checkedAt = new Date().toISOString();
    changed = true;
    if (s && (s.status !== x.status || s.url !== x.url || s.error !== x.error || (s.removedAt ?? null) !== (x.removedAt ?? null))) {
      // Our own "deleted" stays: Zernio calls it cancelled.
      if (x.status !== "deleted") Object.assign(x, { status: s.status, url: s.url ?? x.url, error: s.error });
      if (s.removedAt && !x.removedAt) x.removedAt = s.removedAt;
    }
  }
  if (changed) {
    const fresh = (await props.get(ctx.workspaceId, propertyId))!;
    const byId = new Map(posts.map((x) => [x.id, x]));
    await props.update(ctx.workspaceId, propertyId, { data: { ...fresh.data, posts: fresh.data.posts.map((x) => byId.get(x.id) ?? x) } });
  }
  const stats = await service.stats(await profileOf(ctx)).catch(() => new Map<string, service.Stats>());
  return [...posts].reverse().map((x) => {
    const s = stats.get(x.id);
    const gone = !!x.removedAt || x.status === "deleted";
    return {
      ...x,
      url: gone ? null : (x.url ?? s?.url ?? null),
      stats: s && !gone ? { views: s.views, likes: s.likes, comments: s.comments, shares: s.shares, saves: s.saves } : null,
      canDelete: x.status === "published" && !gone && service.CAN_DELETE.includes(x.platform),
      canCancel: x.status === "scheduled",
    };
  });
}

/**
 * „Отмени“ a scheduled post, or „Изтрий“ a published one from Facebook (Instagram and TikTok don't allow it).
 * The post stays in the list as cancelled or deleted, and История says so.
 */
export async function removePost(ctx: Ctx, propertyId: string, postId: string): Promise<void> {
  const props = getProperties();
  const p = await props.get(ctx.workspaceId, propertyId);
  if (!p) throw new Error("Имотът не е намерен.");
  const post = p.data.posts.find((x) => x.id === postId);
  if (!post) throw new Error("Публикацията не е намерена.");
  const what = KIND_WORD[(post.kind ?? "video") as PostKind];
  let status: string;
  let line: string;
  if (post.status === "scheduled") {
    if (post.scheduledFor && Date.parse(post.scheduledFor) - Date.now() < 60e3) throw new Error("Публикацията вече излиза. Изтрийте я от мрежата, ако трябва.");
    await service.cancelPost(post.id).catch((e) => {
      throw new Error(`Не успяхме да отменим публикацията (${(e as Error).message}). Опитайте отново.`);
    });
    status = "cancelled";
    line = `Отменено: ${what} за ${PLATFORM_NAME[post.platform]}`;
  } else if (post.status === "published" && !post.removedAt) {
    if (!service.CAN_DELETE.includes(post.platform)) throw new Error(`${PLATFORM_NAME[post.platform]} не позволява изтриване от приложения. Отворете публикацията и я изтрийте там.`);
    await service.unpublish(post.id, post.platform, post.accountId ?? undefined).catch((e) => {
      throw new Error(`Не успяхме да изтрием публикацията (${(e as Error).message}). Опитайте отново или я изтрийте във ${PLATFORM_NAME[post.platform]}.`);
    });
    status = "deleted";
    line = `Изтрито: ${what} от ${PLATFORM_NAME[post.platform]}`;
  } else throw new Error("Тази публикация не може да се отмени.");
  const fresh = (await props.get(ctx.workspaceId, propertyId))!;
  const at = new Date().toISOString();
  const posts = fresh.data.posts.map((x) => (x.id === postId ? { ...x, status, ...(status === "deleted" ? { removedAt: at } : {}) } : x));
  await props.update(ctx.workspaceId, propertyId, { data: withLog({ ...fresh.data, posts }, "publish", line) });
}
