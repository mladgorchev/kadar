import type { Ctx } from "./auth";
import { isPaidPlan, isPlan, mayMake, type Plan, type PlanState, PAID_PLANS, usageOf, type Usage } from "./plans";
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
}

const COLS = "id, name, plan, created_at, stripe_customer_id, stripe_subscription_id, plan_status, plan_limit, period_start, period_end, cancel_at";

/** Before migration 0006 the billing columns don't exist: fall back to the plan alone. */
const missingColumns = (m: string) => /column .* does not exist|schema cache|Could not find/i.test(m);

export async function getBilling(workspaceId: string): Promise<BillingRow | null> {
  const db = getAdmin();
  if (!db) return null;
  const { data, error } = await db.from("workspaces").select(COLS).eq("id", workspaceId).maybeSingle();
  if (error && missingColumns(error.message)) {
    const r = await db.from("workspaces").select("id, name, plan, created_at").eq("id", workspaceId).maybeSingle();
    if (r.error || !r.data) return null;
    const d = r.data as { id: string; name: string; plan: Plan; created_at: string };
    return { ...d, stripe_customer_id: null, stripe_subscription_id: null, plan_status: null, plan_limit: null, period_start: null, period_end: null, cancel_at: null };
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
});

/** The workspace's usage, when each of its properties first counted (video, banner or carousel) and its billing row. */
export async function usageFor(ctx: Ctx): Promise<{ usage: Usage | null; firsts: Map<string, string>; billing: BillingRow | null }> {
  if (ctx.plan === "unlimited") return { usage: null, firsts: new Map(), billing: ctx.userId ? await getBilling(ctx.workspaceId) : null };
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
  return { usage: usageOf(planState(billing, ctx.plan), firsts), firsts, billing };
}

/** Whether the workspace may make a video for this property key, with its usage. */
export async function allowance(ctx: Ctx, key: string): Promise<{ ok: boolean; usage: Usage | null }> {
  const { usage, firsts } = await usageFor(ctx);
  return { ok: mayMake(usage, firsts, key), usage };
}

// ---------------- Stripe → workspace ----------------

const iso = (sec: number | null | undefined) => (sec ? new Date(sec * 1000).toISOString() : null);

/** Which plan a price is, and its own monthly limit if it sets one (metadata plan / limit, or our lookup keys). */
export function planOfPrice(price: StripePrice): { plan: Plan | null; limit: number | null } {
  const meta = { ...(typeof price.product === "object" ? price.product.metadata : {}), ...price.metadata };
  let plan: Plan | null = isPaidPlan(meta.plan) ? meta.plan : null;
  if (!plan) {
    for (const [k, p] of Object.entries(PAID_PLANS)) if (price.lookup_key === p.lookupKey) plan = k as Plan;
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
export async function priceFor(plan: keyof typeof PAID_PLANS): Promise<string> {
  const key = PAID_PLANS[plan].lookupKey;
  const hit = priceCache.get(key);
  if (hit) return hit;
  const list = await stripe<{ data: { id: string }[] }>("GET", "prices", { lookup_keys: [key], active: true, limit: 1 });
  const id = list.data[0]?.id;
  if (!id) throw new Error(`В Stripe няма цена „${key}“: пуснете scripts/stripe-setup.mjs.`);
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

export { isPlan };
