import { NextResponse } from "next/server";
import { removeOldDemos } from "@/lib/demo";
import { getProperties } from "@/lib/properties";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Days a property keeps its photos after it was last edited or used for a video. */
const DAYS = Math.max(1, Number(process.env.PHOTO_RETENTION_DAYS ?? 90) || 90);

/**
 * Daily (vercel.json → crons): remove the photos of properties nobody has touched for DAYS days.
 * The property, its details and its videos stay; the agent adds photos again to make a new video.
 * With CRON_SECRET set in Vercel, only Vercel's scheduler can call it. Without it, anyone calling it
 * can only trigger this same clean-up.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const props = getProperties();
  const before = new Date(Date.now() - DAYS * 24 * 3600 * 1000);
  let removed = 0;
  let photos = 0;
  const failed: string[] = [];
  try {
    for (let round = 0; round < 10; round++) {
      const batch = await props.idle(before, 50);
      if (!batch.length) break;
      for (const p of batch) {
        try {
          const names = await props.listFiles(p.id).catch(() => p.photos);
          await props.removeFiles(p.id, names);
          await props.markPhotosRemoved(p.id);
          removed++;
          photos += names.length;
        } catch (e) {
          failed.push(`${p.id}: ${(e as Error).message}`);
        }
      }
      if (failed.length) break; // don't loop over the same failing rows
    }
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
  // „Пробно видео“ from the website: the videos after 7 days, the tries (emails) after 12 months.
  const demos = await removeOldDemos().catch((e) => {
    failed.push(`demos: ${(e as Error).message}`);
    return 0;
  });
  console.log(`[cleanup] ${demos} trial videos removed`);
  console.log(`[cleanup] ${removed} properties, ${photos} photos older than ${DAYS} days removed`, failed);
  return NextResponse.json({ days: DAYS, properties: removed, photos, demos, failed });
}
