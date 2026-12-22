/**
 * Plans and what each allows. Counted in properties: a property is used the first time a video is made
 * for it; more videos of the same property (fixes, other language, new photos) are always free.
 *  - free:      FREE_START properties to start with, then 1 new property each calendar month; videos carry the tag.
 *  - agent:     20 new properties per billing month, no tag.
 *  - agency:    80 new properties per billing month, no tag (a price's metadata.limit can set another number,
 *               for large agencies on their own price).
 *  - unlimited: the owner's workspace; no limits.
 * Prices live in Stripe (scripts/stripe-setup.mjs makes them); these are shown on the plan page.
 */
export type Plan = "free" | "agent" | "agency" | "unlimited";

export const isPlan = (v: unknown): v is Plan => v === "free" || v === "agent" || v === "agency" || v === "unlimited";

export const FREE_START = Math.max(0, Number(process.env.FREE_VIDEOS ?? 3) || 3);
export const FREE_MONTHLY = 1;
/** Fair use: at most this many videos of one property in this many days (every plan but unlimited). */
export const PROPERTY_VIDEOS_CAP = 10;
export const PROPERTY_VIDEOS_DAYS = 30;

export const PAID_PLANS = {
  agent: { label: "Агент", priceEur: 19, limit: 20, lookupKey: "ogledom_agent_monthly" },
  agency: { label: "Агенция", priceEur: 59, limit: 80, lookupKey: "ogledom_agency_monthly" },
} as const;
export type PaidPlan = keyof typeof PAID_PLANS;
export const isPaidPlan = (v: unknown): v is PaidPlan => v === "agent" || v === "agency";

export const PLAN_LABEL: Record<Plan, string> = { free: "Безплатен", agent: "Агент", agency: "Агенция", unlimited: "Без ограничение" };

/** The workspace fields the usage rules need. */
export interface PlanState {
  plan: Plan;
  planLimit?: number | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  createdAt?: string | null;
}

export interface Usage {
  /** "start": the free properties to begin with; "month": this month's (or billing month's) properties. */
  kind: "start" | "month";
  /** The free plan (its texts differ). */
  free: boolean;
  used: number;
  limit: number;
  /** When the monthly count starts again (ISO), for "month". */
  resetsAt: string | null;
}

/** First day of the month after `d`, at 00:00 UTC. */
const nextMonth = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
const monthStart = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));

/**
 * How much of its plan a workspace has used. `firsts` maps each property it has made videos for to the time of
 * its first video. null for unlimited.
 */
export function usageOf(st: PlanState, firsts: Map<string, string>, now = new Date()): Usage | null {
  if (st.plan === "unlimited") return null;
  const times = [...firsts.values()].map((t) => new Date(t).getTime());
  if (st.plan === "free") {
    if (firsts.size < FREE_START) return { kind: "start", free: true, used: firsts.size, limit: FREE_START, resetsAt: null };
    const from = monthStart(now).getTime();
    const used = times.filter((t) => t >= from).length;
    return { kind: "month", free: true, used: Math.min(used, FREE_MONTHLY), limit: FREE_MONTHLY, resetsAt: nextMonth(now).toISOString() };
  }
  // Paid: the Stripe billing month, or the calendar month until Stripe has told us.
  const start = st.periodStart && st.periodEnd && new Date(st.periodEnd) > now ? new Date(st.periodStart) : monthStart(now);
  const end = st.periodStart && st.periodEnd && new Date(st.periodEnd) > now ? new Date(st.periodEnd) : nextMonth(now);
  const used = times.filter((t) => t >= start.getTime()).length;
  const limit = st.planLimit && st.planLimit > 0 ? st.planLimit : PAID_PLANS[st.plan].limit;
  return { kind: "month", free: false, used, limit, resetsAt: end.toISOString() };
}

/** Whether a video may be made for a property (by its key): always for one already used, else if there's room. */
export function mayMake(usage: Usage | null, firsts: Map<string, string>, key: string): boolean {
  if (!usage || firsts.has(key)) return true;
  return usage.used < usage.limit;
}

const dateBg = (iso: string) => new Date(iso).toLocaleDateString("bg-BG", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Europe/Sofia" });

/** The message when the limit is reached, for the API's 402 answer. */
export function limitMessage(plan: Plan, usage: Usage): string {
  const when = usage.resetsAt ? dateBg(usage.resetsAt) : "1-во число на следващия месец";
  return plan === "free"
    ? `Използвахте безплатните имоти. Следващият безплатен имот е от ${when}, или изберете план в „План и плащане“.`
    : `Използвахте ${usage.limit}-те имота за този месец. Нови имоти отново от ${when}, или изберете по-голям план в „План и плащане“.`;
}

/** Said before the limit message when an old property's photos were mostly replaced. */
export const RECOUNT_NOTE = "Повечето снимки са различни от първия път, когато имотът беше отчетен, затова се брои като нов имот.";

/** The message when one property has had its videos for the period. */
export function capMessage(until: string): string {
  return `За един имот може до ${PROPERTY_VIDEOS_CAP} видеа за ${PROPERTY_VIDEOS_DAYS} дни. Следващото видео за този имот може от ${dateBg(until)}`;
}

/** The "Създадено с Огледом" tag: always on free videos, never on paid ones; the owner's follow SHOW_TAG. */
export function showTagFor(plan: Plan): boolean {
  if (plan === "free") return true;
  if (plan === "unlimited") return process.env.SHOW_TAG !== "false";
  return false;
}
