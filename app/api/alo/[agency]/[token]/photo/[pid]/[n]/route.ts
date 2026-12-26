import { isId } from "@/lib/agencies";
import { feedPhoto, tokenOk } from "@/lib/alo-feed";
import { getProperties } from "@/lib/properties";

export const runtime = "nodejs";

/** A photo of a property in the alo.bg feed: a redirect to a short-lived link, so the feed's links never expire. */
export async function GET(_req: Request, { params }: { params: Promise<{ agency: string; token: string; pid: string; n: string }> }) {
  const { agency, token, pid, n } = await params;
  const i = Number(n.replace(/\.jpe?g$/i, ""));
  if (!isId(agency) || !isId(pid) || !Number.isInteger(i) || i < 0 || i > 14 || !tokenOk(agency, token)) return new Response("Not found", { status: 404 });
  const name = await feedPhoto(agency, pid, i).catch(() => null);
  if (!name) return new Response("Not found", { status: 404 });
  const urls = await getProperties()
    .photoUrls(pid, [name])
    .catch(() => ({}) as Record<string, string>);
  if (!urls[name]) return new Response("Not found", { status: 404 });
  return new Response(null, { status: 302, headers: { location: urls[name], "cache-control": "public, max-age=1800" } });
}
