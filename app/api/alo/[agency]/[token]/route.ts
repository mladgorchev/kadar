import { isId } from "@/lib/agencies";
import { buildFeed, tokenOk } from "@/lib/alo-feed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The agency's feed for alo.bg's import: a JSON array, one object per listing (UTF-8, no BOM). The address is secret
 * (the token is made from the agency id with a server key); alo.bg reads it when the agency starts an import.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ agency: string; token: string }> }) {
  const { agency, token } = await params;
  if (!isId(agency) || !tokenOk(agency, token.replace(/\.json$/, ""))) return new Response("Not found", { status: 404 });
  try {
    const ads = await buildFeed(agency);
    return new Response(JSON.stringify(ads), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
    });
  } catch {
    return new Response("[]", { status: 503, headers: { "content-type": "application/json; charset=utf-8" } });
  }
}
