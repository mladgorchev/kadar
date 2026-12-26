import { hasPhoto, photoPath } from "@/lib/people";
import { getAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

const bucket = () => process.env.SUPABASE_BUCKET || "kadar";

/** An agent's photo, for the public pages: a redirect to a short-lived link. Only photos the person added in Профил. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = getAdmin();
  if (!a || !/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const { data } = await a.auth.admin.getUserById(id).catch(() => ({ data: null }));
  if (!hasPhoto(data?.user?.user_metadata)) return new Response("Not found", { status: 404 });
  const { data: signed } = await a.storage.from(bucket()).createSignedUrl(photoPath(id), 3600);
  if (!signed?.signedUrl) return new Response("Not found", { status: 404 });
  return new Response(null, { status: 302, headers: { location: signed.signedUrl, "cache-control": "public, max-age=1800" } });
}
