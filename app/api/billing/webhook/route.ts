import { NextResponse } from "next/server";
import { addCredits, syncSubscription } from "@/lib/billing";
import { stripe, type StripeSubscription, verifySignature } from "@/lib/stripe";
import { getAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

/**
 * Stripe's webhook (Stripe Dashboard → Developers → Webhooks → this URL). Checked with STRIPE_WEBHOOK_SECRET.
 * Events: checkout.session.completed (plans and bought properties), customer.subscription.created / updated / deleted.
 * The subscription is always read again from Stripe, so events arriving out of order can't set an old state.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
  const payload = await req.text();
  if (!secret || !verifySignature(payload, req.headers.get("stripe-signature"), secret)) {
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }
  let event: { type: string; data: { object: Record<string, unknown> } };
  try {
    event = JSON.parse(payload);
  } catch {
    return NextResponse.json({ error: "bad payload" }, { status: 400 });
  }
  const obj = event.data?.object ?? {};
  try {
    let subId: string | null = null;
    if (event.type === "checkout.session.completed" && obj.mode === "payment") {
      // Extra properties bought without a plan (app/api/billing/credits): added once per session.
      const meta = (obj.metadata as Record<string, string>) ?? {};
      const ws = (obj.client_reference_id as string) || meta.workspace_id || "";
      const n = Number(meta.credits);
      if (ws && Number.isInteger(n) && n > 0 && obj.payment_status === "paid") {
        if (typeof obj.customer === "string") {
          await getAdmin()?.from("workspaces").update({ stripe_customer_id: obj.customer }).eq("id", ws).is("stripe_customer_id", null);
        }
        const added = await addCredits(ws, n, `cs:${obj.id}`, Number(meta.eur) || Number(obj.amount_total ?? 0) / 100);
        return NextResponse.json({ received: true, credits: added ? n : 0 });
      }
      return NextResponse.json({ received: true });
    }
    if (event.type === "checkout.session.completed") {
      // Link the customer to the workspace first, so the subscription finds it.
      const ws = (obj.client_reference_id as string) || ((obj.metadata as Record<string, string>)?.workspace_id ?? "");
      if (ws && typeof obj.customer === "string") {
        await getAdmin()?.from("workspaces").update({ stripe_customer_id: obj.customer }).eq("id", ws).neq("plan", "unlimited");
      }
      subId = typeof obj.subscription === "string" ? obj.subscription : null;
    } else if (event.type.startsWith("customer.subscription.")) {
      subId = typeof obj.id === "string" ? obj.id : null;
    } else {
      return NextResponse.json({ received: true, ignored: event.type });
    }
    if (!subId) return NextResponse.json({ received: true });
    const sub = await stripe<StripeSubscription>("GET", `subscriptions/${subId}`, { expand: ["items.data.price.product"] });
    const r = await syncSubscription(sub);
    return NextResponse.json({ received: true, ...r });
  } catch (e) {
    // 500 makes Stripe retry later.
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
