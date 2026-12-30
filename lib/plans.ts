/**
 * Plans and what each allows. Counted in properties: a property is used the first time a video, banner or carousel
 * is made for it; more videos of the same property (fixes, other language, new photos) are always free.
 *  - free:      a 7-day trial with everything (TRIAL_PROPERTIES properties, the team, publishing); after it nothing
 *               new without a plan or extra properties bought one at a time („На брой“, credits).
 *  - start:     6 new properties per month, 1 person.
 *  - agent:     15 new properties per month, 2 people, the agent's own phone in videos.
 *  - agency:    40 new properties per month, 10 people, viewing requests emailed to the whole team
 *               (a price's metadata.limit can set another number, for large agencies on their own price).
 *  - unlimited: the owner's workspace; no limits.
 * Over the limit a property can be bought on its own (credits, never expire): 5 €, or 5 for 15 €.
 * Prices live in Stripe (scripts/stripe-setup.ts makes them, monthly and yearly); these are shown on the plan page.
 */
export type Plan = "free" | "start" | "agent" | "agency" | "unlimited";

export const isPlan = (v: unknown): v is Plan => v === "free" || v === "start" || v === "agent" || v === "agency" || v === "unlimited";

export const TRIAL_DAYS = 7;
export const TRIAL_PROPERTIES = 3;
/** Accounts made before the ladder started get their 7 days from this day. */
export const TRIAL_FROM = "2026-12-24T00:00:00Z";
/** Fair use: at most this many videos of one property in this many days (every plan but unlimited). */
export const PROPERTY_VIDEOS_CAP = 10;
export const PROPERTY_VIDEOS_DAYS = 30;

export const PAID_PLANS = {
  start: { label: "Старт", priceEur: 19, yearEur: 190, limit: 6, people: 1, lookupKey: "ogledom_start_monthly", yearKey: "ogledom_start_yearly" },
  agent: { label: "Агент", priceEur: 39, yearEur: 390, limit: 15, people: 2, lookupKey: "ogledom_agent_monthly", yearKey: "ogledom_agent_yearly" },
  agency: { label: "Агенция", priceEur: 79, yearEur: 790, limit: 40, people: 10, lookupKey: "ogledom_agency_monthly", yearKey: "ogledom_agency_yearly" },
} as const;
export type PaidPlan = keyof typeof PAID_PLANS;
export const isPaidPlan = (v: unknown): v is PaidPlan => v === "start" || v === "agent" || v === "agency";
export type Interval = "month" | "year";

/** Extra properties bought one at a time (credits). */
export const CREDIT_PACKS = {
  one: { credits: 1, eur: 5, lookupKey: "ogledom_credit_1", label: "1 имот" },
  five: { credits: 5, eur: 15, lookupKey: "ogledom_credit_5", label: "5 имота" },
} as const;
export type CreditPack = keyof typeof CREDIT_PACKS;
export const isCreditPack = (v: unknown): v is CreditPack => v === "one" || v === "five";

export const PLAN_LABEL: Record<Plan, string> = { free: "Без план", start: "Старт", agent: "Агент", agency: "Агенция", unlimited: "Без ограничение" };

/** The workspace fields the usage rules need. */
export interface PlanState {
  plan: Plan;
  planLimit?: number | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  createdAt?: string | null;
  credits?: number;
}

export interface Usage {
  /** "trial": the 7 days to try; "month": this month's properties of a plan; "none": no plan, only bought properties. */
  kind: "trial" | "month" | "none";
  /** Without a paid plan (its texts differ). */
  free: boolean;
  used: number;
  limit: number;
  /** When the monthly count starts again (ISO), for "month"; when the trial ends, for "trial". */
  resetsAt: string | null;
  /** Properties bought one at a time and not used yet. */
  credits: number;
}

const DAY = 86_400_000;
/** First day of the month after `d`, at 00:00 UTC. */
const nextMonth = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
const monthStart = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
const addMonths = (d: Date, n: number) => {
  const r = new Date(d);
  r.setUTCMonth(r.getUTCMonth() + n);
  return r;
};

/** The trial's start and end for a workspace without a plan. */
export function trialOf(createdAt: string | null | undefined): { start: Date; end: Date } {
  const made = createdAt ? new Date(createdAt).getTime() : Date.now();
  const start = new Date(Math.max(made, new Date(TRIAL_FROM).getTime()));
  return { start, end: new Date(start.getTime() + TRIAL_DAYS * DAY) };
}

/** Whether a free workspace is still in its trial. */
export const inTrial = (st: PlanState, now = new Date()) => st.plan === "free" && trialOf(st.createdAt).end > now;

/**
 * The current month of a paid plan: the Stripe billing month; for a yearly plan, the month inside the paid year
 * (counted from its start day); the calendar month until Stripe has told us.
 */
export function planMonth(st: PlanState, now = new Date()): { start: Date; end: Date } {
  if (st.periodStart && st.periodEnd && new Date(st.periodEnd) > now) {
    const ps = new Date(st.periodStart);
    const pe = new Date(st.periodEnd);
    if (pe.getTime() - ps.getTime() <= 40 * DAY) return { start: ps, end: pe };
    let s = ps;
    for (let i = 1; i <= 13; i++) {
      const n = addMonths(ps, i);
      if (n > now) return { start: s, end: n < pe ? n : pe };
      s = n;
    }
  }
  return { start: monthStart(now), end: nextMonth(now) };
}

/**
 * How much of its plan a workspace has used. `firsts` maps each property it has made something for to the time it
 * first counted; properties paid with a credit are left out of it by the caller. null for unlimited.
 */
export function usageOf(st: PlanState, firsts: Map<string, string>, now = new Date()): Usage | null {
  if (st.plan === "unlimited") return null;
  const times = [...firsts.values()].map((t) => new Date(t).getTime());
  const credits = Math.max(0, st.credits ?? 0);
  if (st.plan === "free") {
    const t = trialOf(st.createdAt);
    if (t.end > now) {
      const used = times.filter((x) => x >= t.start.getTime()).length;
      return { kind: "trial", free: true, used, limit: TRIAL_PROPERTIES, resetsAt: t.end.toISOString(), credits };
    }
    return { kind: "none", free: true, used: 0, limit: 0, resetsAt: null, credits };
  }
  const m = planMonth(st, now);
  const used = times.filter((x) => x >= m.start.getTime()).length;
  const limit = st.planLimit && st.planLimit > 0 ? st.planLimit : PAID_PLANS[st.plan].limit;
  return { kind: "month", free: false, used, limit, resetsAt: m.end.toISOString(), credits };
}

/**
 * Whether something may be made for a property (by its key): "plan" for one already counted or with room in the plan,
 * "credit" when it takes one of the bought properties, false when neither.
 */
export function mayMake(usage: Usage | null, firsts: Map<string, string>, key: string): "plan" | "credit" | false {
  if (!usage || firsts.has(key)) return "plan";
  if (usage.used < usage.limit) return "plan";
  return usage.credits > 0 ? "credit" : false;
}

/** What each plan includes beyond the number of properties. The trial has everything. */
export interface Features {
  /** People in the workspace, the owner included. */
  people: number;
  /** Publishing to Facebook, Instagram and TikTok from the app. */
  publish: boolean;
  /** The agent on the property, with their own phone, in videos and banners („телефон на агента“). */
  agentContact: boolean;
  /** Viewing requests emailed to every member (else to the owner and admins). */
  teamLeads: boolean;
}

export function featuresOf(st: PlanState, now = new Date()): Features {
  if (st.plan === "unlimited" || inTrial(st, now)) return { people: 1000, publish: true, agentContact: true, teamLeads: true };
  if (st.plan === "free") return { people: 1, publish: false, agentContact: false, teamLeads: false };
  const p = st.plan;
  return { people: PAID_PLANS[p].people, publish: true, agentContact: p !== "start", teamLeads: p === "agency" };
}

/** The plan that includes a feature, for "в план …" hints. */
export const PLAN_FOR = { agentContact: "Агент", teamLeads: "Агенция", people2: "Агент", people10: "Агенция", publish: "Старт" } as const;

const dateBg = (iso: string) => new Date(iso).toLocaleDateString("bg-BG", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Europe/Sofia" });

/** The message when the limit is reached, for the API's 402 answer. */
export function limitMessage(plan: Plan, usage: Usage): string {
  const extra = `Купете още имот (${CREDIT_PACKS.one.eur} €) или изберете план в „План и плащане“.`;
  if (usage.kind === "trial") return `Използвахте ${usage.limit}-те имота от пробния период. ${extra}`;
  if (usage.kind === "none") return `Пробният период свърши. Изберете план или купете имот (${CREDIT_PACKS.one.eur} €) в „План и плащане“.`;
  const when = usage.resetsAt ? dateBg(usage.resetsAt) : "1-во число на следващия месец";
  return plan === "free" ? extra : `Използвахте имотите за този месец (${usage.limit}); нови по плана от ${when} ${extra}`;
}

/** Said before the limit message when an old property's photos were mostly replaced. */
export const RECOUNT_NOTE = "Повечето снимки са различни от първия път, когато имотът беше отчетен, затова се брои като нов имот.";

/** The message when one property has had its videos for the period. */
export function capMessage(until: string): string {
  return `За един имот може до ${PROPERTY_VIDEOS_CAP} видеа за ${PROPERTY_VIDEOS_DAYS} дни. Следващото видео за този имот може от ${dateBg(until)}`;
}

/** The "Създадено с Огледом" tag: never on customers' videos (trial, plans and bought properties); the owner's follow SHOW_TAG. */
export function showTagFor(plan: Plan): boolean {
  if (plan === "unlimited") return process.env.SHOW_TAG !== "false";
  return false;
}
