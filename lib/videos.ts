import { propertyTitle } from "./properties";
import type { JobRow, Store } from "./store";

/** A video as the app lists it, with fresh links to watch and download it when finished. */
export async function videoView(store: Store, r: JobRow) {
  const p = r.input.property;
  const urls = r.status === "done" ? await store.videoUrls(r.id).catch(() => null) : null;
  return {
    id: r.id,
    propertyId: r.property_id ?? r.input.propertyId ?? null,
    status: r.status,
    createdAt: r.created_at,
    title: propertyTitle(p),
    priceEur: p.priceEur,
    durationSec: r.duration_sec,
    lang: r.input.lang,
    voice: r.input.voice ?? "female",
    error: r.error,
    play: urls?.play ?? null,
    download: urls?.download ?? null,
    feed: urls?.feed ?? null,
    listing: urls?.listing ?? null,
  };
}
