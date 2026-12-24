import { NextResponse } from "next/server";
import { requireCtx } from "@/lib/auth";
import { getProperties } from "@/lib/properties";

export const runtime = "nodejs";

/**
 * GET: every post of the workspace, published and scheduled, across all properties, for „Календар“.
 * `when` is the time it goes out (scheduled) or went out.
 */
export async function GET(req: Request) {
  const ctx = await requireCtx(req);
  if (ctx instanceof Response) return ctx;
  try {
    const props = await getProperties().list(ctx.workspaceId);
    const posts = props.flatMap((p) =>
      p.data.posts
        .filter((x) => !x.removedAt && x.status !== "deleted" && x.status !== "cancelled")
        .map((x) => ({
          id: x.id,
          propertyId: p.id,
          title: p.data.title || [p.data.rooms, p.data.type, p.data.neighbourhood || p.data.city].filter(Boolean).join(", ") || "Имот",
          ref: p.ref ?? null,
          kind: x.kind ?? "video",
          platform: x.platform,
          account: x.account,
          when: x.scheduledFor && x.status === "scheduled" ? x.scheduledFor : x.at,
          status: x.status,
          url: x.url,
        })),
    );
    posts.sort((a, b) => a.when.localeCompare(b.when));
    return NextResponse.json({ posts });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
