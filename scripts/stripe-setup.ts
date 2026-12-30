/**
 * Creates (or brings up to date) what Ogledom needs in a Stripe account: the Старт, Агент and Агенция prices (monthly
 * and yearly, the year at 10 months' price), the extra-property packs (1 for 5 €, 5 for 15 €), the founders' discount
 * (30% off any plan for as long as they stay, first 20 agencies, code OSNOVATEL) and the customer portal.
 * Old prices of our products that no longer match are archived. Safe to run again. Once per account and mode:
 *   STRIPE_SECRET_KEY=sk_… npx tsx scripts/stripe-setup.ts
 */
import { CREDIT_PACKS, PAID_PLANS } from "../lib/plans";
import { stripe, StripeError } from "../lib/stripe";

const FOUNDER = { coupon: "ogledom_founder_30", old: "ogledom_founder", code: "OSNOVATEL", percent: 30, max: 20 };

async function getOrNull<T>(path: string): Promise<T | null> {
  try {
    return await stripe<T>("GET", path);
  } catch (e) {
    if (e instanceof StripeError && e.status === 404) return null;
    throw e;
  }
}

interface Price { id: string; unit_amount: number; currency: string; product: string; lookup_key: string | null; recurring: { interval: string } | null }

async function product(id: string, fields: Record<string, unknown>) {
  if (!(await getOrNull(`products/${id}`))) await stripe("POST", "products", { id, ...fields });
  else await stripe("POST", `products/${id}`, fields);
}

/** The active price under a lookup key, made anew (and the key moved) when the amount or interval changed. */
async function price(productId: string, key: string, eur: number, interval: "month" | "year" | null, metadata: Record<string, string>): Promise<string> {
  const found = await stripe<{ data: Price[] }>("GET", "prices", { lookup_keys: [key], active: true, limit: 1 });
  const p = found.data[0];
  if (p && p.unit_amount === eur * 100 && p.currency === "eur" && p.product === productId && (p.recurring?.interval ?? null) === interval) {
    console.log(`price ${key}: ${p.id} (${eur} €)`);
    return p.id;
  }
  const made = await stripe<Price>("POST", "prices", {
    product: productId,
    currency: "eur",
    unit_amount: eur * 100,
    ...(interval ? { recurring: { interval } } : {}),
    lookup_key: key,
    transfer_lookup_key: true,
    tax_behavior: "exclusive",
    metadata,
  });
  console.log(`price ${key}: created ${made.id} (${eur} €${interval ? `/${interval}` : ""})`);
  return made.id;
}

/** Archives a product's other active prices, so the portal and old links can't use them. */
async function archiveOthers(productId: string, keep: string[]) {
  const list = await stripe<{ data: Price[] }>("GET", "prices", { product: productId, active: true, limit: 100 });
  for (const p of list.data) {
    if (keep.includes(p.id)) continue;
    await stripe("POST", `prices/${p.id}`, { active: false });
    console.log(`price ${p.id} (${p.lookup_key ?? "no key"}): archived`);
  }
}

async function main() {
  const prices: Record<string, string[]> = {};
  for (const [plan, p] of Object.entries(PAID_PLANS)) {
    const productId = `ogledom_${plan}`;
    await product(productId, {
      name: `Огледом ${p.label}`,
      description: `До ${p.limit} нови имота на месец, ${p.people === 1 ? "1 човек" : `до ${p.people} души`}.`,
      metadata: { plan, limit: String(p.limit) },
    });
    const month = await price(productId, p.lookupKey, p.priceEur, "month", { plan });
    const year = await price(productId, p.yearKey, p.yearEur, "year", { plan });
    await archiveOthers(productId, [month, year]);
    prices[plan] = [month, year];
  }
  for (const [pack, c] of Object.entries(CREDIT_PACKS)) {
    const productId = `ogledom_credit_${c.credits}`;
    await product(productId, { name: `Огледом: ${c.label} допълнително`, description: "Без срок. Важи за всеки имот, след като планът за месеца свърши.", metadata: { credits: String(c.credits), pack } });
    const id = await price(productId, c.lookupKey, c.eur, null, { credits: String(c.credits) });
    await archiveOthers(productId, [id]);
  }

  // Founders: 30% off any plan for as long as they stay, first 20 agencies, code OSNOVATEL.
  if (!(await getOrNull(`coupons/${FOUNDER.coupon}`))) {
    await stripe("POST", "coupons", {
      id: FOUNDER.coupon,
      name: "Основателска цена",
      percent_off: FOUNDER.percent,
      duration: "forever",
      max_redemptions: FOUNDER.max,
      applies_to: { products: Object.keys(PAID_PLANS).map((p) => `ogledom_${p}`) },
    });
    console.log(`coupon: created ${FOUNDER.coupon}`);
  } else console.log(`coupon: ${FOUNDER.coupon}`);
  // The code moves from the old coupon (7 € off the old 19 € plan) to the new one.
  const codes = await stripe<{ data: { id: string; coupon?: { id: string }; promotion?: { coupon?: string | { id: string } } }[] }>("GET", "promotion_codes", { code: FOUNDER.code, active: true, limit: 5 });
  const couponOf = (c: (typeof codes.data)[number]) => c.coupon?.id ?? (typeof c.promotion?.coupon === "string" ? c.promotion.coupon : c.promotion?.coupon?.id);
  for (const c of codes.data) {
    if (couponOf(c) !== FOUNDER.coupon) {
      await stripe("POST", `promotion_codes/${c.id}`, { active: false });
      console.log(`promotion code ${c.id}: deactivated (old coupon)`);
    }
  }
  if (!codes.data.some((c) => couponOf(c) === FOUNDER.coupon)) {
    try {
      await stripe("POST", "promotion_codes", { coupon: FOUNDER.coupon, code: FOUNDER.code });
    } catch (e) {
      if (!(e instanceof StripeError && e.status === 400)) throw e;
      await stripe("POST", "promotion_codes", { promotion: { type: "coupon", coupon: FOUNDER.coupon }, code: FOUNDER.code });
    }
    console.log(`promotion code: created ${FOUNDER.code}`);
  } else console.log(`promotion code: ${FOUNDER.code}`);

  // Customer portal: card, invoices, company details, change plan, cancel at the end of the month.
  const portal = {
    business_profile: { headline: "Огледом: план и плащане" },
    features: {
      customer_update: { enabled: true, allowed_updates: ["name", "email", "address", "tax_id"] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end" },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ["price"],
        proration_behavior: "create_prorations",
        products: Object.keys(PAID_PLANS).map((plan) => ({ product: `ogledom_${plan}`, prices: prices[plan] })),
      },
    },
    metadata: { app: "ogledom" },
  };
  const configs = await stripe<{ data: { id: string; metadata: Record<string, string> }[] }>("GET", "billing_portal/configurations", { active: true, limit: 20 });
  const mine = configs.data.find((c) => c.metadata?.app === "ogledom");
  if (mine) {
    await stripe("POST", `billing_portal/configurations/${mine.id}`, portal);
    console.log(`portal: updated ${mine.id}`);
  } else {
    const c = await stripe<{ id: string }>("POST", "billing_portal/configurations", portal);
    console.log(`portal: created ${c.id}`);
  }
  console.log("Done.");
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
