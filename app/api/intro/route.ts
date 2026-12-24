import { NextResponse } from "next/server";
import { accountsEnabled, requireUser } from "@/lib/auth";
import { confirmIntro, deleteIntro, getIntro, INTRO_MAX_BYTES, INTRO_TYPES, introPreviewUrl, introUploadUrl, setIntroOn } from "@/lib/intro";

export const runtime = "nodejs";

/** „Видео интро“ (lib/intro.ts): the signed-in person's own recording. */
export async function GET(req: Request) {
  if (!accountsEnabled()) return NextResponse.json({ intro: null });
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const intro = await getIntro(user.id);
  return NextResponse.json({ intro: intro ? { ...intro, url: await introPreviewUrl(user.id, intro.file) } : null });
}

/**
 * { type, size, consent: true } → a signed upload link and the file name;
 * then { confirm: file } once uploaded. The consent is required: it's the person's own face and voice.
 */
export async function POST(req: Request) {
  if (!accountsEnabled()) return NextResponse.json({ error: "Наличен е с акаунт." }, { status: 400 });
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const body = await req.json().catch(() => null);
  try {
    if (typeof body?.confirm === "string") {
      const intro = await confirmIntro(user.id, body.confirm);
      return NextResponse.json({ intro: { ...intro, url: await introPreviewUrl(user.id, intro.file) } });
    }
    if (body?.consent !== true) return NextResponse.json({ error: "Потвърдете, че това сте Вие и сте съгласни." }, { status: 400 });
    if (!INTRO_TYPES[body?.type]) return NextResponse.json({ error: "Видеото трябва да е MP4, WebM или MOV." }, { status: 400 });
    if (!(body.size > 0) || body.size > INTRO_MAX_BYTES) return NextResponse.json({ error: "Видеото е твърде голямо (до 50 MB)." }, { status: 400 });
    return NextResponse.json(await introUploadUrl(user.id, body.type));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}

/** { on: boolean }: plays before the videos or not. */
export async function PATCH(req: Request) {
  if (!accountsEnabled()) return NextResponse.json({ intro: null });
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const body = await req.json().catch(() => null);
  if (typeof body?.on !== "boolean") return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  return NextResponse.json({ intro: await setIntroOn(user.id, body.on) });
}

export async function DELETE(req: Request) {
  if (!accountsEnabled()) return NextResponse.json({ ok: true });
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  await deleteIntro(user.id);
  return NextResponse.json({ ok: true });
}
