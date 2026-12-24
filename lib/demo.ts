import { createHash, randomUUID } from "crypto";
import { emailOn, sendEmail } from "./email";
import { processJob } from "./jobs";
import { fetchWithRetry, ImportError, importListing, isAllowedPhotoUrl } from "./listing-import";
import { generateScript } from "./script";
import { FEED_FILE, getStore, LISTING_FILE } from "./store";
import { getAdmin } from "./supabase-admin";
import type { Agency } from "./types";
import { parseProperty } from "./validate";

/**
 * „Пробно видео“: a visitor to the website pastes the link to their own alo.bg listing and an email, and gets a
 * video made from it, without an account. It goes through the same job as the app's videos, with a sample end card
 * („Вашата агенция“ and „Вашият телефон“) and the „Създадено с Огледом“ mark.
 *
 * Limits, so it can't run up the voice and AI bills: one try per email every 30 days, two a day per connection,
 * DEMO_DAILY_CAP tries a day in all (default 25). A listing tried in the last 7 days gets the same video again.
 * Needs migration 0009 (table demo_requests). The video is deleted after 7 days (app/api/cron/cleanup).
 */

export const DEMO_PHOTOS = 10;
const MIN_PHOTOS = 3;
const DAILY_CAP = Math.max(0, Number(process.env.DEMO_DAILY_CAP ?? 25) || 0);
export const DEMO_KEEP_DAYS = 7;
const DAY = 24 * 3600 * 1000;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;

/** The end card of a try: where the agency's name and phone will be. */
const SAMPLE_AGENCY: Agency = { name: "Вашата агенция", phone: "Вашият телефон", brandColor: "#1f6f4a", accentColor: "#f28c28", font: "default", style: {} };

export class DemoError extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly code?: string,
  ) {
    super(message);
  }
}

export function ipHash(ip: string): string {
  return createHash("sha256")
    .update(`${process.env.CRON_SECRET || "ogledom"}:${ip}`)
    .digest("hex")
    .slice(0, 32);
}

function db() {
  const a = getAdmin();
  if (!a) throw new DemoError("Пробното видео не е включено.", 503);
  return a;
}

async function count(q: PromiseLike<{ count: number | null; error: { message: string } | null }>): Promise<number> {
  const { count: n, error } = await q;
  if (error) throw new DemoError(/demo_requests/.test(error.message) ? "Пробното видео още не е включено." : "Опитайте пак след малко.", 503);
  return n ?? 0;
}

/** Start a try. Returns the video's job id (an earlier one for a listing tried this week). */
export async function startDemo(f: { url: string; email: string; ip: string }): Promise<{ id: string; again: boolean }> {
  const email = f.email.trim().toLowerCase();
  if (!EMAIL.test(email)) throw new DemoError("Въведете имейл, на който да пратим видеото.");
  const ip = ipHash(f.ip);
  const a = db();
  const since = (days: number) => new Date(Date.now() - days * DAY).toISOString();

  const mine = await count(a.from("demo_requests").select("id", { count: "exact", head: true }).eq("email", email).gte("created_at", since(30)));
  if (mine > 0) throw new DemoError("С този имейл вече е направено пробно видео. Регистрирайте се: първите имоти са безплатни.", 429, "used");
  const fromIp = await count(a.from("demo_requests").select("id", { count: "exact", head: true }).eq("ip_hash", ip).gte("created_at", since(1)));
  if (fromIp >= 2) throw new DemoError("Днес от тази връзка вече бяха направени две пробни видеа. Регистрирайте се, за да продължите.", 429, "used");
  const today = await count(a.from("demo_requests").select("id", { count: "exact", head: true }).gte("created_at", since(1)));
  if (today >= DAILY_CAP) throw new DemoError("Днешните пробни видеа свършиха. Опитайте утре или се регистрирайте: първите имоти са безплатни.", 429, "cap");

  const listing = await importListing(f.url);
  if (!listing.property.city && !listing.property.type) throw new ImportError("Не успяхме да прочетем данните на обявата.");

  // The same listing this week: show that video again instead of making another.
  const { data: prev } = await a
    .from("demo_requests")
    .select("job_id")
    .eq("listing_id", listing.id)
    .eq("video_removed", false)
    .gte("created_at", since(DEMO_KEEP_DAYS - 1))
    .not("job_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const store = getStore();
  const old = prev?.job_id ? await store.getJob(prev.job_id).catch(() => null) : null;
  if (old && old.status !== "error") {
    await a.from("demo_requests").insert({ email, ip_hash: ip, listing_url: listing.url, listing_id: listing.id, job_id: old.id });
    return { id: old.id, again: true };
  }

  // The photos, fetched here from alo.bg's own file server.
  const urls = listing.photos.filter(isAllowedPhotoUrl).slice(0, DEMO_PHOTOS);
  const photos: { buf: Buffer; type: string }[] = [];
  for (const u of urls) {
    const res = await fetchWithRetry(u).catch(() => null);
    const type = res?.headers.get("content-type") ?? "";
    if (!res?.ok || !/^image\/(jpeg|png|webp)/.test(type)) continue;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 0 && buf.length < 15 * 1024 * 1024) photos.push({ buf, type: type.split(";")[0] });
  }
  if (photos.length < MIN_PHOTOS) throw new DemoError(`Обявата трябва да има поне ${MIN_PHOTOS} снимки.`);

  const property = parseProperty(listing.property);
  const { script } = await generateScript(property, { ...SAMPLE_AGENCY, name: "" }, "bg");
  const id = randomUUID();
  const ext = (t: string) => (t === "image/png" ? "png" : t === "image/webp" ? "webp" : "jpg");
  const names = photos.map((p, i) => `photo_${String(i).padStart(2, "0")}.${ext(p.type)}`);
  await store.createJob(id, { property, agency: SAMPLE_AGENCY, script, lang: "bg", voice: "female", photos: names, logo: null, showTag: true, demo: true });
  try {
    for (const [i, p] of photos.entries()) await store.putFile(id, names[i], p.buf, p.type);
  } catch (e) {
    await store.updateJob(id, { status: "error", error: (e as Error).message }).catch(() => {});
    throw e;
  }
  const { error } = await a.from("demo_requests").insert({ email, ip_hash: ip, listing_url: listing.url, listing_id: listing.id, job_id: id });
  if (error) throw new DemoError("Опитайте пак след малко.", 503);
  await store.updateJob(id, { status: "queued" });
  return { id, again: false };
}

/** Render the try, then email the link (runs after the response). */
export async function finishDemo(id: string, email: string, origin: string): Promise<void> {
  await processJob(id);
  const job = await getStore().getJob(id);
  if (!job || job.status !== "done" || !emailOn()) return;
  const link = `${origin}/proba?v=${id}`;
  await sendEmail({
    to: [email],
    subject: "Вашето видео от Огледом е готово",
    text: [
      "Здравейте,",
      "",
      `Видеото от Вашата обява е готово: ${link}`,
      "",
      `Линкът работи ${DEMO_KEEP_DAYS} дни. В приложението видеото излиза с Вашето лого, цветове и телефон, а освен него правите банери, карусел и страница на имота.`,
      `Регистрация: ${origin}/login?mode=signup&next=/app`,
      "",
      "Поздрави,",
      "Огледом",
    ].join("\n"),
  }).catch((e) => console.error("[demo] email", e));
}

/** What the try's page shows: progress, then the video. Only for tries, never for agencies' videos. */
export async function demoStatus(id: string): Promise<{ status: string; play: string | null; feed: string | null; error: string | null } | null> {
  const store = getStore();
  const job = await store.getJob(id).catch(() => null);
  if (!job || !job.input.demo) return null;
  if (Date.now() - Date.parse(job.created_at) > DEMO_KEEP_DAYS * DAY) return { status: "gone", play: null, feed: null, error: null };
  if (job.status !== "done") return { status: job.status, play: null, feed: null, error: job.status === "error" ? "Видеото не се получи. Опитайте с друга обява." : null };
  const urls = await store.videoUrls(id).catch(() => null);
  return { status: "done", play: urls?.play ?? null, feed: urls?.feed ?? null, error: null };
}

/** The files of tries older than DEMO_KEEP_DAYS, for the daily clean-up. */
export async function removeOldDemos(): Promise<number> {
  const a = getAdmin();
  if (!a) return 0;
  const before = new Date(Date.now() - DEMO_KEEP_DAYS * DAY).toISOString();
  const { data, error } = await a.from("demo_requests").select("id, job_id").eq("video_removed", false).lt("created_at", before).limit(200);
  if (error || !data) return 0;
  const store = getStore();
  let n = 0;
  for (const r of data as { id: string; job_id: string | null }[]) {
    // A listing tried twice shares the video: keep it while a newer try still shows it.
    const { count: newer } = await a
      .from("demo_requests")
      .select("id", { count: "exact", head: true })
      .eq("job_id", r.job_id)
      .gte("created_at", before);
    if (r.job_id && !newer) {
      await store.removeInputs(r.job_id, ["video.mp4", FEED_FILE, LISTING_FILE]).catch(() => {});
      n++;
    }
    await a.from("demo_requests").update({ video_removed: true }).eq("id", r.id);
  }
  // The rows themselves (emails) go after 12 months.
  await a.from("demo_requests").delete().lt("created_at", new Date(Date.now() - 365 * DAY).toISOString());
  return n;
}
