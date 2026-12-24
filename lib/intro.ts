import { getAdmin } from "./supabase-admin";

/**
 * „Видео интро“: a person's own short recording (5–10 s) that plays before the videos of their properties.
 * The file is in Storage at intros/<user id>/<file>; what we know about it is in the person's app_metadata.intro
 * (server-only, so it can't be pointed at someone else's file). A real recording of the person themself, with their
 * consent (the time is kept): not AI, so no AI label. Never in the listing sites' copy or in the free trial video.
 */
export interface IntroInfo {
  file: string;
  /** When the person agreed that the recording shows in their videos (ISO). */
  consentAt: string;
  /** Whether it plays before their videos now. */
  on: boolean;
}

export const INTRO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };
export const INTRO_MAX_BYTES = 50 * 1024 * 1024; // the bucket's limit

const bucket = () => process.env.SUPABASE_BUCKET || "kadar";
export const introPath = (userId: string, file: string) => `intros/${userId}/${file}`;
const FILE_RE = /^intro-\d{10,14}\.(mp4|webm|mov)$/;

export function readIntro(appMeta: Record<string, unknown> | null | undefined): IntroInfo | null {
  const v = appMeta?.intro as Partial<IntroInfo> | undefined;
  if (!v || typeof v.file !== "string" || !FILE_RE.test(v.file) || typeof v.consentAt !== "string") return null;
  return { file: v.file, consentAt: v.consentAt, on: v.on !== false };
}

export async function getIntro(userId: string): Promise<IntroInfo | null> {
  const db = getAdmin();
  if (!db) return null;
  const { data } = await db.auth.admin.getUserById(userId);
  return readIntro(data.user?.app_metadata);
}

async function setIntro(userId: string, intro: IntroInfo | null) {
  const db = getAdmin()!;
  const { data, error } = await db.auth.admin.getUserById(userId);
  if (error || !data.user) throw new Error("Профилът не е намерен.");
  const app = { ...(data.user.app_metadata ?? {}) } as Record<string, unknown>;
  app.intro = intro;
  const { error: e2 } = await db.auth.admin.updateUserById(userId, { app_metadata: app });
  if (e2) throw new Error("Не успяхме да запазим интрото.");
}

/** A signed upload link for a new recording. The old one stays until the new one is confirmed. */
export async function introUploadUrl(userId: string, type: string): Promise<{ url: string; file: string }> {
  const ext = INTRO_TYPES[type];
  if (!ext) throw new Error("Видеото трябва да е MP4, WebM или MOV.");
  const file = `intro-${Date.now()}.${ext}`;
  const { data, error } = await getAdmin()!.storage.from(bucket()).createSignedUploadUrl(introPath(userId, file));
  if (error || !data) throw new Error("Не успяхме да подготвим качването.");
  return { url: data.signedUrl, file };
}

/** After the upload: keep the new file, remove the older ones, and save the consent. */
export async function confirmIntro(userId: string, file: string): Promise<IntroInfo> {
  if (!FILE_RE.test(file)) throw new Error("Непознат файл.");
  const files = getAdmin()!.storage.from(bucket());
  const { data: list } = await files.list(`intros/${userId}`, { limit: 50 });
  const found = (list ?? []).find((f) => f.name === file);
  if (!found) throw new Error("Видеото не е качено. Опитайте отново.");
  const size = Number((found.metadata as { size?: number } | null)?.size ?? 0);
  if (size > INTRO_MAX_BYTES) {
    await files.remove([introPath(userId, file)]);
    throw new Error("Видеото е твърде голямо (до 50 MB). Запишете по-кратко, до 10 секунди.");
  }
  const old = (list ?? []).map((f) => f.name).filter((n) => n !== file);
  if (old.length) await files.remove(old.map((n) => introPath(userId, n)));
  const info: IntroInfo = { file, consentAt: new Date().toISOString(), on: true };
  await setIntro(userId, info);
  return info;
}

export async function setIntroOn(userId: string, on: boolean): Promise<IntroInfo | null> {
  const cur = await getIntro(userId);
  if (!cur) return null;
  const next = { ...cur, on };
  await setIntro(userId, next);
  return next;
}

/** Removes the recording and what we know about it (withdrawing the consent). */
export async function deleteIntro(userId: string): Promise<void> {
  const files = getAdmin()!.storage.from(bucket());
  const { data: list } = await files.list(`intros/${userId}`, { limit: 50 });
  if (list?.length) await files.remove(list.map((f) => introPath(userId, f.name)));
  await setIntro(userId, null);
}

export async function introPreviewUrl(userId: string, file: string): Promise<string | null> {
  const { data } = await getAdmin()!
    .storage.from(bucket())
    .createSignedUrl(introPath(userId, file), 60 * 30);
  return data?.signedUrl ?? null;
}

/** Copies the person's intro into a job's inputs, for the render; returns the name it has there, or null. */
export async function copyIntroToJob(userId: string, jobId: string): Promise<string | null> {
  const intro = await getIntro(userId);
  if (!intro?.on) return null;
  const name = `intro.${intro.file.split(".").pop()}`;
  const { error } = await getAdmin()!.storage.from(bucket()).copy(introPath(userId, intro.file), `jobs/${jobId}/${name}`);
  return error ? null : name;
}
