import { getProperties } from "@/lib/properties";
import { getPublicPage } from "@/lib/pages";

export const runtime = "nodejs";

/** A published page's photo n (0 = cover): a redirect to a short-lived link, so the page's own links never expire. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string; n: string }> }) {
  const { code, n } = await params;
  const i = Number(n);
  const page = await getPublicPage(code).catch(() => null);
  if (!page || !Number.isInteger(i) || i < 0 || i >= page.photos.length) return new Response("Not found", { status: 404 });
  const name = page.photos[i];
  const urls = await getProperties().photoUrls(page.propertyId, [name]).catch(() => ({}) as Record<string, string>);
  const url = urls[name];
  if (!url) return new Response("Not found", { status: 404 });
  return new Response(null, { status: 302, headers: { location: url, "cache-control": "public, max-age=1800" } });
}
