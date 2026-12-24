/**
 * The agency's posting rhythm: one post a day at a set time. The time is kept on this device (per workspace);
 * „Следващ свободен ден“ picks the first day from today with nothing scheduled or posted yet.
 */

const KEY = "ogledom.postTime";
export const DEFAULT_TIME = "18:00";

export function postTime(): string {
  try {
    const t = localStorage.getItem(KEY) ?? "";
    return /^\d{2}:\d{2}$/.test(t) ? t : DEFAULT_TIME;
  } catch {
    return DEFAULT_TIME;
  }
}
export function setPostTime(t: string) {
  if (/^\d{2}:\d{2}$/.test(t)) localStorage.setItem(KEY, t);
}

/** "2026-12-24" in the device's time zone. */
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * The first day, today included, with no post at all, at `time`, as a datetime-local value ("2026-12-24T18:00").
 * Skips today when the time is less than 15 minutes away. Null when every day up to `maxDays` ahead is taken.
 */
export function nextFreeSlot(busy: string[], time = postTime(), maxDays = 6): string | null {
  const taken = new Set(busy.map((w) => dayOf(new Date(w))));
  const [h, m] = time.split(":").map(Number);
  for (let i = 0; i <= maxDays; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    d.setHours(h, m, 0, 0);
    if (d.getTime() < Date.now() + 15 * 60 * 1000) continue;
    if (!taken.has(dayOf(d))) return `${dayOf(d)}T${time}`;
  }
  return null;
}
