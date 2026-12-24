import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { denyWithoutAccess } from "./access";
import type { Plan } from "./plans";
import { getAdmin } from "./supabase-admin";

export type { Plan };

/**
 * Who is calling, and in which workspace.
 *  - Accounts (Supabase Auth): the browser sends its session token (Authorization: Bearer …) and the
 *    chosen workspace (x-workspace-id). Every user has at least one workspace; the first is created on
 *    first use, with them as owner.
 *  - No accounts configured (local runs): one shared "local" workspace, guarded by ACCESS_CODE if set.
 */
export type Role = "owner" | "admin" | "member";

export interface Ctx {
  userId: string | null;
  email: string | null;
  /** The person's name from their profile (Supabase user metadata full_name), if they gave one. */
  name: string | null;
  workspaceId: string;
  workspaceName: string;
  role: Role;
  plan: Plan;
  /** When the workspace was made: its 7-day trial counts from it (lib/plans.ts). */
  createdAt?: string | null;
}

export const LOCAL_WORKSPACE = "local";

/** A person's work phone as they entered it in Профил (user metadata work_phone), or "". */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const personPhone = (meta: any): string => (typeof meta?.work_phone === "string" ? meta.work_phone.trim().slice(0, 30) : "");

/** A person's name as they entered it in Профил, or null. */
export const personName = (meta: Record<string, unknown> | null | undefined): string | null =>
  typeof meta?.full_name === "string" && meta.full_name.trim() ? meta.full_name.trim().slice(0, 80) : null;

/** Accounts are on when the browser can talk to Supabase Auth and the server has the secret key. */
export function accountsEnabled(): boolean {
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && getAdmin());
}

const isOwnerEmail = (email: string | null | undefined) => {
  const owners = (process.env.OWNER_EMAIL ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return !!email && owners.includes(email.toLowerCase());
};

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** The verified user behind a request, or a 401 response. */
export async function requireUser(req: Request): Promise<{ id: string; email: string | null; meta: Record<string, unknown> } | NextResponse> {
  const db = getAdmin()!;
  const token = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) return fail(401, "login");
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return fail(401, "login");
  return { id: data.user.id, email: data.user.email ?? null, meta: (data.user.user_metadata ?? {}) as Record<string, unknown> };
}

interface MemberRow {
  workspace_id: string;
  role: Role;
  workspaces: { name: string; plan: Plan; created_at?: string | null } | null;
}

export async function listMemberships(userId: string): Promise<{ id: string; name: string; plan: Plan; role: Role; createdAt: string | null }[]> {
  const { data, error } = await getAdmin()!
    .from("workspace_members")
    .select("workspace_id, role, workspaces(name, plan, created_at)")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (error) throw dbError(error.message);
  return ((data ?? []) as unknown as MemberRow[]).map((m) => ({
    id: m.workspace_id,
    name: m.workspaces?.name ?? "",
    plan: m.workspaces?.plan ?? "free",
    role: m.role,
    createdAt: m.workspaces?.created_at ?? null,
  }));
}

/** Clear message when the accounts migration hasn't been run yet. */
export function dbError(message: string): Error {
  if (/workspace|ensure_workspace|accept_invite/.test(message) && /does not exist|schema cache|Could not find/i.test(message)) {
    return new Error("Таблиците за акаунти липсват: пуснете supabase/migrations/0003_workspaces.sql в Supabase (SQL Editor).");
  }
  return new Error(`Database: ${message}`);
}

/**
 * The caller's user and workspace, or a response to return (401 / 403 / 500).
 * Use in every API route that reads or writes a workspace's data.
 */
export async function requireCtx(req: Request): Promise<Ctx | NextResponse> {
  if (!accountsEnabled()) {
    const denied = denyWithoutAccess(req);
    if (denied) return denied;
    return { userId: null, email: null, name: null, workspaceId: LOCAL_WORKSPACE, workspaceName: "", role: "owner", plan: "unlimited" };
  }
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  try {
    let list = await listMemberships(user.id);
    if (!list.length) {
      // First use: create their workspace. The owner's also takes over brands and videos made before accounts.
      const owner = isOwnerEmail(user.email);
      const name = typeof user.meta.workspace_name === "string" ? user.meta.workspace_name.slice(0, 60) : "";
      const { data, error } = await getAdmin()!.rpc("ensure_workspace", { p_user: user.id, p_name: name, p_plan: owner ? "unlimited" : "free" });
      if (error) throw dbError(error.message);
      const created = Array.isArray(data) ? data[0] : data;
      if (owner && created?.workspace_id) await adoptOrphans(created.workspace_id);
      list = await listMemberships(user.id);
    }
    const wanted = req.headers.get("x-workspace-id");
    const ws = list.find((w) => w.id === wanted) ?? list[0];
    if (!ws) return fail(500, "Няма работно пространство.");
    return { userId: user.id, email: user.email, name: personName(user.meta), workspaceId: ws.id, workspaceName: ws.name, role: ws.role, plan: ws.plan, createdAt: ws.createdAt };
  } catch (e) {
    return fail(500, (e as Error).message);
  }
}

/** Brands and videos from before accounts existed move into the owner's workspace. */
async function adoptOrphans(workspaceId: string) {
  const db = getAdmin()!;
  await db.from("agencies").update({ workspace_id: workspaceId }).is("workspace_id", null);
  await db.from("jobs").update({ workspace_id: workspaceId }).is("workspace_id", null);
  await db.from("properties").update({ workspace_id: workspaceId }).is("workspace_id", null); // no-op before migration 0004
}

export const canManage = (ctx: Ctx) => ctx.role === "owner" || ctx.role === "admin";


export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
