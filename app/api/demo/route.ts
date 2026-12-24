import { after, NextResponse } from "next/server";
import { DemoError, finishDemo, startDemo } from "@/lib/demo";
import { ImportError } from "@/lib/listing-import";

export const runtime = "nodejs";
// The video is made after the response, inside this function's time budget (as /api/jobs/[id]/start).
export const maxDuration = 300;

/** POST {url, email, own, website}: a free try from the website („Пробно видео“). No account needed. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body.url !== "string" || typeof body.email !== "string") return NextResponse.json({ error: "Липсва линк или имейл." }, { status: 400 });
  // A hidden field people don't see: filled in, it's a bot.
  if (typeof body.website === "string" && body.website) return NextResponse.json({ error: "Опитайте отново." }, { status: 400 });
  if (body.own !== true) return NextResponse.json({ error: "Потвърдете, че обявата е Ваша или на агенцията Ви." }, { status: 400 });
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
  try {
    const r = await startDemo({ url: body.url, email: body.email, ip });
    if (!r.again) {
      const origin = (process.env.SITE_URL || new URL(req.url).origin).replace(/\/$/, "");
      after(() => finishDemo(r.id, body.email.trim().toLowerCase(), origin));
    }
    return NextResponse.json(r);
  } catch (e) {
    if (e instanceof DemoError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
    if (e instanceof ImportError) {
      // The app's wording tells agents to fill in the form; here there is none.
      const msg = /imot\.bg/.test(e.message) ? "imot.bg не позволява автоматично четене на обявите. Поставете същата обява от alo.bg." : e.message;
      return NextResponse.json({ error: msg }, { status: e.status });
    }
    console.error("[demo]", e);
    return NextResponse.json({ error: "Не успяхме да направим видеото. Опитайте пак след малко." }, { status: 500 });
  }
}
