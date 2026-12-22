import { getPublicPage } from "@/lib/pages";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";

/** A published page's video (the newest finished one): a redirect to a short-lived link. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const page = await getPublicPage(code).catch(() => null);
  if (!page || !page.videoJobId || !page.settings.showVideo) return new Response("Not found", { status: 404 });
  const urls = await getStore().videoUrls(page.videoJobId).catch(() => null);
  if (!urls) return new Response("Not found", { status: 404 });
  return new Response(null, { status: 302, headers: { location: urls.play, "cache-control": "public, max-age=1800" } });
}
