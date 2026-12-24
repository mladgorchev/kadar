import type { Ctx } from "./auth";
import { CREDIT_PACKS, type CreditPack, featuresOf, type Features, type Interval, isPaidPlan, isPlan, mayMake, type Plan, type PlanState, PAID_PLANS, planMonth, usageOf, type Usage } from "./plans";
import { getProperties } from "./properties";
import { getStore } from "./store";
import { stripe, StripeError, type StripePrice, type StripeSubscription } from "./stripe";
import { getAdmin } from "./supabase-admin";

/** A workspace's plan and Stripe links, as stored (migration 0006). */
export interface BillingRow {
  id: string;
  name: string;
  plan: Plan;
  created_at: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  plan_status: string | null;
  plan_limit: number | null;
  period_start: string | null;
  period_end: string | null;
  cancel_at: string | null;
  /** Bought properties not used yet (migration 0011). */
  credits: number;
}

const COLS0 = "id, name, plan, created_at, stripe_customer_id, stripe_subscription_id, plan_status, plan_limit, period_start, period_end, cancel_at";
const COLS = `${COLS0}, credits`;

/** Before migration 0006 the billing columns don't exist: fall back to the plan alone. */
const missingColumns = (m: string) => /column .* does not exist|schema cache|Could not find/i.test(m);

export async function getBilling(workspaceId: string): Promise<BillingRow | null> {
  const db = getAdmin();
  if (!db) return null;
  const { data, error } = await db.from("workspaces").select(COLS).eq("id", workspaceId).maybeSingle();
  if (error && missingColumns(error.message) && /credits/.test(error.message)) {
    // Before migration 0011: no bought properties yet.
    const r = await db.from("workspaces").select(COLS0).eq("id", workspaceId).maybeSingle();
    if (!r.error && r.data) return { ...(r.data as Omit<BillingRow, "credits">), credits: 0 };
  }
  if (error && missingColumns(error.message)) {
    const r = await db.from("workspaces").select("id, name, plan, created_at").eq("id", workspaceId).maybeSingle();
    if (r.error || !r.data) return null;
    const d = r.data as { id: string; name: string; plan: Plan; created_at: string };
    return { ...d, stripe_customer_id: null, stripe_subscription_id: null, plan_status: null, plan_limit: null, period_start: null, period_end: null, cancel_at: null, credits: 0 };
  }
  if (error) throw new Error(`Database: ${error.message}`);
  return (data as BillingRow | null) ?? null;
}

export const planState = (b: BillingRow | null, plan: Plan): PlanState => ({
  plan,
  planLimit: b?.plan_limit ?? null,
  periodStart: b?.period_start ?? null,
  periodEnd: b?.period_end ?? null,
  createdAt: b?.created_at ?? null,
  credits: b?.credits ?? 0,
});

/** The properties paid with a bought property (credit), and what was bought in the plan's current month (in €). */
async function creditInfo(workspaceId: string, since: Date): Promise<{ keys: Set<string>; boughtEur: number }> {
  const db = getAdmin();
  if (!db) return { keys: new Set(), boughtEur: 0 };
  const { data, error } = await db.from("credit_events").select("kind, count_key, eur, created_at").eq("workspace_id", workspaceId).limit(2000);
  if (error) return { keys: new Set(), boughtEur: 0 }; // before migration 0011
  const rows = (data ?? []) as { kind: string; count_key: string | null; eur: number | null; created_at: string }[];
  return {
    keys: new Set(rows.filter((r) => r.kind === "use" && r.count_key).map((r) => r.count_key!)),
    boughtEur: rows.filter((r) => r.kind === "buy" && new Date(r.created_at) >= since).reduce((a, r) => a + Number(r.eur ?? 0), 0),
  };
}

/** The workspace's usage, when each of its properties first counted (video, banner or carousel) and its billing row. */
export interface UsageInfo {
  usage: Usage | null;
  firsts: Map<string, string>;
  billing: BillingRow | null;
  features: Features;
  /** Spent on extra properties in the plan's current month (€), for the "a bigger plan pays off" hint. */
  boughtEur: number;
}

export async function usageFor(ctx: Ctx): Promise<UsageInfo> {
  if (ctx.plan === "unlimited") {
    const billing = ctx.userId ? await getBilling(ctx.workspaceId) : null;
    return { usage: null, firsts: new Map(), billing, features: featuresOf({ plan: "unlimited" }), boughtEur: 0 };
  }
  const [firsts, billing, props] = await Promise.all([
    getStore().propertyKeys(ctx.workspaceId),
    getBilling(ctx.workspaceId),
    getProperties()
      .list(ctx.workspaceId)
      .catch(() => []),
  ]);
  // Properties counted by a banner or carousel (before or without a video).
  for (const p of props)
    for (const m of p.data.counted) {
      const had = firsts.get(m.key);
      if (!had || m.at < had) firsts.set(m.key, m.at);
    }
  const st = planState(billing, ctx.plan);
  const since = ctx.plan === "free" ? new Date(Date.now() - 31 * 86_400_000) : planMonth(st).start;
  const { keys, boughtEur } = await creditInfo(ctx.workspaceId, since);
  // Properties paid with a bought property don't take room in the plan's month.
  const counting = new Map([...firsts].filter(([k]) => !keys.has(k)));
  return { usage: usageOf(st, counting), firsts, billing, features: featuresOf(st), boughtEur };
}

/** Whether the workspace may make a video for this property key, with its usage. */
export async function allowance(ctx: Ctx, key: string): Promise<{ ok: boolean; credit: boolean; usage: Usage | null }> {
  const { usage, firsts } = await usageFor(ctx);
  const m = mayMake(usage, firsts, key);
  return { ok: !!m, credit: m === "credit", usage };
}

/** Takes one bought property for a property key. False if none was left (someone else used it first). */
export async function useCredit(workspaceId: string, key: string, ref: string): Promise<boolean> {
  const { data, error } = await getAdmin()!.rpc("use_credit", { ws: workspaceId, key, ref_id: ref });
  if (error) throw new Error(`Database: ${error.message}`);
  return data === true;
}

/** Adds bought properties once per Stripe reference (a repeated webhook adds nothing). */
export async function addCredits(workspaceId: string, n: number, ref: string, eur: number, how: "buy" | "gift" = "buy"): Promise<boolean> {
  const { data, error } = await getAdmin()!.rpc("add_credits", { ws: workspaceId, n, ref_id: ref, paid: eur, how });
  if (error) throw new Error(`Database: ${error.message}`);
  return data === true;
}

// ---------------- Stripe → workspace ----------------

const iso = (sec: number | null | undefined) => (sec ? new Date(sec * 1000).toISOString() : null);

/** Which plan a price is, and its own monthly limit if it sets one (metadata plan / limit, or our lookup keys). */
export function planOfPrice(price: StripePrice): { plan: Plan | null; limit: number | null } {
  const meta = { ...(typeof price.product === "object" ? price.product.metadata : {}), ...price.metadata };
  let plan: Plan | null = isPaidPlan(meta.plan) ? meta.plan : null;
  if (!plan) {
    for (const [k, p] of Object.entries(PAID_PLANS)) if (price.lookup_key === p.lookupKey || price.lookup_key === p.yearKey) plan = k as Plan;
  }
  const limit = Number(meta.limit);
  return { plan, limit: Number.isInteger(limit) && limit > 0 ? limit : null };
}

/** Subscriptions in these states keep the plan; Stripe retries failed payments while past_due. */
const LIVE = new Set(["active", "trialing", "past_due"]);

/**
 * Updates a workspace from its Stripe subscription. Finds the workspace by the subscription's metadata, else by
 * the customer. The owner's unlimited workspace is never changed.
 */
export async function syncSubscription(sub: StripeSubscription): Promise<{ workspaceId: string | null; plan: Plan | null }> {
  const db = getAdmin();
  if (!db) return { workspaceId: null, plan: null };
  let row: BillingRow | null = null;
  if (sub.metadata?.workspace_id) row = await getBilling(sub.metadata.workspace_id);
  if (!row) {
    const { data } = await db.from("workspaces").select(COLS).eq("stripe_customer_id", sub.customer).maybeSingle();
    row = (data as BillingRow | null) ?? null;
  }
  if (!row) return { workspaceId: null, plan: null };
  if (row.plan === "unlimited") return { workspaceId: row.id, plan: "unlimited" };
  // A newer subscription of the same workspace wins; an old one ending doesn't undo it.
  if (row.stripe_subscription_id && row.stripe_subscription_id !== sub.id && !LIVE.has(sub.status)) {
    return { workspaceId: row.id, plan: row.plan };
  }
  const item = sub.items?.data?.[0];
  const { plan: pricePlan, limit } = item ? planOfPrice(item.price) : { plan: null, limit: null };
  const live = LIVE.has(sub.status) && !!pricePlan;
  const plan: Plan = live ? pricePlan! : "free";
  const update = {
    plan,
    stripe_customer_id: sub.customer,
    stripe_subscription_id: sub.id,
    plan_status: sub.status,
    plan_limit: live ? limit : null,
    period_start: iso(item?.current_period_start ?? sub.current_period_start),
    period_end: iso(item?.current_period_end ?? sub.current_period_end),
    cancel_at: iso(sub.cancel_at) ?? (sub.cancel_at_period_end ? iso(item?.current_period_end ?? sub.current_period_end) : null),
  };
  const { error } = await db.from("workspaces").update({ ...update, updated_at: new Date().toISOString() }).eq("id", row.id);
  if (error) throw new Error(`Database: ${error.message}`);
  return { workspaceId: row.id, plan };
}

/** The workspace's Stripe customer, made on first checkout and remembered. */
/**
 * Whether a saved customer still exists in the Stripe account and mode of the current key. A test-mode id is
 * unknown to the live key (and the other way round), e.g. after switching the site from test to live.
 */
export async function knownCustomer(id: string): Promise<boolean> {
  try {
    const c = await stripe<{ deleted?: boolean }>("GET", `customers/${id}`);
    return !c.deleted;
  } catch (e) {
    if (e instanceof StripeError && e.status === 404) return false;
    throw e;
  }
}

export async function customerFor(ctx: Ctx, billing: BillingRow): Promise<string> {
  if (billing.stripe_customer_id && (await knownCustomer(billing.stripe_customer_id))) return billing.stripe_customer_id;
  const c = await stripe<{ id: string }>("POST", "customers", {
    email: ctx.email ?? undefined,
    name: billing.name || undefined,
    preferred_locales: ["bg"],
    metadata: { workspace_id: ctx.workspaceId },
  });
  const { error } = await getAdmin()!.from("workspaces").update({ stripe_customer_id: c.id }).eq("id", ctx.workspaceId);
  if (error) throw new Error(`Database: ${error.message}`);
  return c.id;
}

/** Our price for a plan, found by its lookup key (made by scripts/stripe-setup.mjs). Cached per instance. */
const priceCache = new Map<string, string>();
export async function priceFor(plan: keyof typeof PAID_PLANS, interval: Interval = "month"): Promise<string> {
  return priceByKey(interval === "year" ? PAID_PLANS[plan].yearKey : PAID_PLANS[plan].lookupKey);
}

export const creditPriceFor = (pack: CreditPack) => priceByKey(CREDIT_PACKS[pack].lookupKey);

async function priceByKey(key: string): Promise<string> {
  const hit = priceCache.get(key);
  if (hit) return hit;
  const list = await stripe<{ data: { id: string }[] }>("GET", "prices", { lookup_keys: [key], active: true, limit: 1 });
  const id = list.data[0]?.id;
  if (!id) throw new Error(`В Stripe няма цена „${key}“: пуснете scripts/stripe-setup.ts.`);
  priceCache.set(key, id);
  return id;
}

/** Our customer-portal settings (made by the setup script), or Stripe's default if there are none. */
let portalConfig: string | null | undefined;
export async function portalConfiguration(): Promise<string | null> {
  if (portalConfig !== undefined) return portalConfig;
  try {
    const list = await stripe<{ data: { id: string; metadata: Record<string, string> }[] }>("GET", "billing_portal/configurations", { active: true, limit: 20 });
    portalConfig = list.data.find((c) => c.metadata?.app === "ogledom")?.id ?? null;
  } catch {
    portalConfig = null;
  }
  return portalConfig;
}

/** The plan's features for a workspace by id (for routes without the caller's context, e.g. a public page). */
export async function featuresFor(workspaceId: string): Promise<Features> {
  const b = await getBilling(workspaceId);
  return featuresOf(planState(b, b?.plan ?? "free"));
}

/**
 * People the workspace can still add under its plan. `withInvites` also counts the invitation links not used yet,
 * when making a new one; accepting one only checks the members.
 */
export async function seatsLeft(workspaceId: string, withInvites: boolean): Promise<{ left: number; people: number }> {
  const db = getAdmin()!;
  const { people } = await featuresFor(workspaceId);
  const { count: members } = await db.from("workspace_members").select("user_id", { count: "exact" }).eq("workspace_id", workspaceId).limit(1);
  let open = 0;
  if (withInvites) {
    const { count } = await db
      .from("workspace_invites")
      .select("id", { count: "exact" })
      .eq("workspace_id", workspaceId)
      .is("accepted_at", null)
      .gt("expires_at", new Date().toISOString())
      .limit(1);
    open = count ?? 0;
  }
  return { left: people - (members ?? 0) - open, people };
}

export { isPlan };
