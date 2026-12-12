import { NextResponse } from "next/server";
import { accountsEnabled, hashToken, requireUser } from "@/lib/auth";
import { getAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

const badToken = (t: string) => !/^[A-Za-z0-9_-]{20,64}$/.test(t);

/** GET (no login needed): which workspace the invite is for, and whether it can still be used. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!accountsEnabled() || badToken(token)) return NextResponse.json({ valid: false });
  const { data } = await getAdmin()!
    .from("workspace_invites")
    .select("role, expires_at, accepted_at, workspaces(name)")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  const inv = data as unknown as { role: string; expires_at: string; accepted_at: string | null; workspaces: { name: string } | null } | null;
  if (!inv) return NextResponse.json({ valid: false });
  const valid = !inv.accepted_at && Date.parse(inv.expires_at) > Date.now();
  return NextResponse.json({ valid, used: !!inv.accepted_at, workspaceName: inv.workspaces?.name ?? "", role: inv.role });
}

/** POST (logged in): join the workspace. Each link works once. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!accountsEnabled() || badToken(token)) return NextResponse.json({ error: "Поканата не е валидна." }, { status: 404 });
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const { data, error } = await getAdmin()!.rpc("accept_invite", { p_token_hash: hashToken(token), p_user: user.id });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Поканата вече е използвана или е изтекла. Помолете за нова." }, { status: 410 });
  return NextResponse.json({ workspaceId: data });
}
