import { NextResponse } from "next/server";
import { featuresFor } from "@/lib/billing";
import { emailOn, sendEmail } from "@/lib/email";
import { addLead, getPublicPage, LEAD_LIMITS, memberEmails, pagePath, refTitle, validPhone } from "@/lib/pages";
import { propertyTitle } from "@/lib/properties";

export const runtime = "nodejs";

// Best effort per server instance: a few requests a minute from one address.
const recent = new Map<string, number[]>();
function tooMany(ip: string): boolean {
  const now = Date.now();
  const times = (recent.get(ip) ?? []).filter((t) => now - t < 10 * 60 * 1000);
  times.push(now);
  recent.set(ip, times);
  if (recent.size > 5000) recent.clear();
  return times.length > 5;
}

/** POST {name, phone, message, website, ms}: a buyer asks for a viewing. `website` is a trap field people never see. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Невалидна заявка." }, { status: 400 });
  // Bots fill every field, or post instantly: pretend it worked.
  if ((typeof body.website === "string" && body.website) || (typeof body.ms === "number" && body.ms < 2500)) return NextResponse.json({ ok: true });
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
  const name = s(body.name, LEAD_LIMITS.name);
  const phone = s(body.phone, LEAD_LIMITS.phone);
  const message = typeof body.message === "string" ? body.message.trim().slice(0, LEAD_LIMITS.message) : "";
  if (!name) return NextResponse.json({ error: "Напишете името си." }, { status: 400 });
  if (!validPhone(phone)) return NextResponse.json({ error: "Напишете телефон, на който да Ви се обадим." }, { status: 400 });
  if (body.consent !== true) return NextResponse.json({ error: "Потвърдете, че агенцията може да Ви се обади." }, { status: 400 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (tooMany(ip)) return NextResponse.json({ error: "Изпратихте няколко заявки. Опитайте след малко или се обадете." }, { status: 429 });
  try {
    const page = await getPublicPage(code);
    if (!page) return NextResponse.json({ error: "Страницата не е намерена." }, { status: 404 });
    await addLead(page, { name, phone, message });
    if (emailOn() && page.workspaceId) {
      const site = process.env.SITE_URL?.replace(/\/$/, "") || new URL(req.url).origin;
      const title = refTitle(page.ref, propertyTitle(page.data));
      // The whole team in the Агенция plan (and the trial); the owner and admins otherwise.
      const all = (await featuresFor(page.workspaceId).catch(() => null))?.teamLeads ?? false;
      const to = await memberEmails(page.workspaceId, all).catch(() => []);
      await sendEmail({
        to,
        subject: `Заявка за оглед: ${title}`,
        text: [
          `${name} иска оглед на „${title}“.`,
          `Телефон: ${phone}`,
          message ? `Съобщение: ${message}` : "",
          "",
          `Страница на имота: ${site}${pagePath(page.code)}`,
          `Всички заявки: ${site}/app`,
        ].filter((l) => l !== null).join("\n"),
      }).catch((e) => console.error("[lead email]", e));
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
