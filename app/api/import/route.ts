import { NextResponse } from "next/server";
import { denyWithoutAccess } from "@/lib/access";
import { ImportError, importListing } from "@/lib/listing-import";

export const runtime = "nodejs";

/** POST { url } → the listing's fields and photo URLs, to fill in the form. */
export async function POST(req: Request) {
  const denied = denyWithoutAccess(req);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (!body || typeof body.url !== "string") return NextResponse.json({ error: "Липсва линк." }, { status: 400 });
  try {
    return NextResponse.json(await importListing(body.url));
  } catch (e) {
    if (e instanceof ImportError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("import failed", e);
    return NextResponse.json({ error: "Обявата не можа да бъде прочетена. Опитайте пак или попълнете ръчно." }, { status: 502 });
  }
}
