/**
 * Creates (or brings up to date) what Ogledom needs in a Stripe account: the Агент and Агенция monthly prices,
 * the founders' coupon (€12 instead of €19 for the first 20 agencies, code OSNOVATEL) and the customer portal.
 * Safe to run again. Run once per account and mode (test, then live):
 *   STRIPE_SECRET_KEY=sk_test_… npx tsx scripts/stripe-setup.ts
 */
import { PAID_PLANS } from "../lib/plans";
import { stripe, StripeError } from "../lib/stripe";

const FOUNDER = { coupon: "ogledom_founder", code: "OSNOVATEL", offEur: 7, max: 20 };

async function getOrNull<T>(path: string): Promise<T | null> {
  try {
    return await stripe<T>("GET", path);
  } catch (e) {
    if (e instanceof StripeError && e.status === 404) return null;
    throw e;
  }
}

interface Price { id: string; unit_amount: number; currency: string; product: string }

async function main() {
  const prices: Record<string, string> = {};
  for (const [plan, p] of Object.entries(PAID_PLANS)) {
    const productId = `ogledom_${plan}`;
    const product = await getOrNull<{ id: string }>(`products/${productId}`);
    const productFields = {
      name: `Ogledom ${p.label}`,
      description: `До ${p.limit} имота на месец, видеа без надпис „Създадено с Ogledom“.`,
      metadata: { plan, limit: String(p.limit) },
    };
    if (!product) await stripe("POST", "products", { id: productId, ...productFields });
    else await stripe("POST", `products/${productId}`, productFields);

    const found = await stripe<{ data: Price[] }>("GET", "prices", { lookup_keys: [p.lookupKey], active: true, limit: 1 });
    let price = found.data[0];
    if (!price || price.unit_amount !== p.priceEur * 100 || price.currency !== "eur" || price.product !== productId) {
      // Prices can't change: make a new one and move the lookup key to it.
      price = await stripe<Price>("POST", "prices", {
        product: productId,
        currency: "eur",
        unit_amount: p.priceEur * 100,
        recurring: { interval: "month" },
        lookup_key: p.lookupKey,
        transfer_lookup_key: true,
        tax_behavior: "exclusive",
        metadata: { plan },
      });
      console.log(`price ${plan}: created ${price.id} (€${p.priceEur}/month)`);
    } else console.log(`price ${plan}: ${price.id} (€${p.priceEur}/month)`);
    prices[plan] = price.id;
  }

  // Founders: €7 off the Агент plan for as long as they stay, first 20 agencies.
  if (!(await getOrNull(`coupons/${FOUNDER.coupon}`))) {
    await stripe("POST", "coupons", {
      id: FOUNDER.coupon,
      name: "Основателска цена",
      amount_off: FOUNDER.offEur * 100,
      currency: "eur",
      duration: "forever",
      max_redemptions: FOUNDER.max,
      applies_to: { products: ["ogledom_agent"] },
    });
    console.log(`coupon: created ${FOUNDER.coupon}`);
  } else console.log(`coupon: ${FOUNDER.coupon}`);
  const codes = await stripe<{ data: { id: string }[] }>("GET", "promotion_codes", { code: FOUNDER.code, limit: 1 });
  if (!codes.data.length) {
    try {
      await stripe("POST", "promotion_codes", { coupon: FOUNDER.coupon, code: FOUNDER.code });
    } catch (e) {
      // Newer API versions name the coupon this way.
      if (!(e instanceof StripeError && e.status === 400)) throw e;
      await stripe("POST", "promotion_codes", { promotion: { type: "coupon", coupon: FOUNDER.coupon }, code: FOUNDER.code });
    }
    console.log(`promotion code: created ${FOUNDER.code}`);
  } else console.log(`promotion code: ${FOUNDER.code}`);

  // Customer portal: card, invoices, company details, change plan, cancel at the end of the month.
  const portal = {
    business_profile: { headline: "Ogledom: план и плащане" },
    features: {
      customer_update: { enabled: true, allowed_updates: ["name", "email", "address", "tax_id"] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end" },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ["price"],
        proration_behavior: "create_prorations",
        products: Object.keys(PAID_PLANS).map((plan) => ({ product: `ogledom_${plan}`, prices: [prices[plan]] })),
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
