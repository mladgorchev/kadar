import { createHmac, timingSafeEqual } from "crypto";

/**
 * A small Stripe API client (form-encoded requests, no SDK), and webhook signature checks.
 * Settings: STRIPE_SECRET_KEY (sk_test_… or sk_live_…), STRIPE_WEBHOOK_SECRET (whsec_…).
 * STRIPE_API_BASE points it at a test server (stripe-mock) when set.
 */
export const billingEnabled = () => !!process.env.STRIPE_SECRET_KEY;

type Params = Record<string, unknown>;

/** Stripe's form encoding: a[b][0][c]=v. */
export function encodeForm(params: Params, prefix = "", out = new URLSearchParams()): URLSearchParams {
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) {
      v.forEach((item, i) => {
        if (item !== null && typeof item === "object") encodeForm(item as Params, `${key}[${i}]`, out);
        else out.append(`${key}[${i}]`, String(item));
      });
    } else if (typeof v === "object") encodeForm(v as Params, key, out);
    else out.append(key, String(v));
  }
  return out;
}

export class StripeError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

export async function stripe<T = Record<string, unknown>>(method: "GET" | "POST" | "DELETE", path: string, params: Params = {}): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new StripeError("Плащанията не са настроени (STRIPE_SECRET_KEY).", 503);
  const base = (process.env.STRIPE_API_BASE || "https://api.stripe.com").replace(/\/$/, "");
  const form = encodeForm(params).toString();
  const url = `${base}/v1/${path}${method === "GET" && form ? `?${form}` : ""}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: method === "POST" ? form : undefined,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: string } };
  if (!res.ok) throw new StripeError(`Stripe: ${json.error?.message ?? res.statusText}`, res.status, json.error?.code);
  return json as T;
}

/**
 * Checks a webhook's Stripe-Signature header (t=…,v1=…) against the raw body; false if wrong or older than 5 minutes.
 */
export function verifySignature(payload: string, header: string | null, secret: string, toleranceSec = 300, now = Date.now()): boolean {
  if (!header || !secret) return false;
  const parts = header.split(",").map((p) => p.split("=") as [string, string]);
  const t = Number(parts.find(([k]) => k === "t")?.[1]);
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!Number.isFinite(t) || !sigs.length) return false;
  if (Math.abs(now / 1000 - t) > toleranceSec) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex"));
  return sigs.some((s) => {
    const b = Buffer.from(s);
    return b.length === expected.length && timingSafeEqual(b, expected);
  });
}

/** A signature header for a payload, as Stripe would send it (for tests). */
export function signPayload(payload: string, secret: string, t = Math.floor(Date.now() / 1000)): string {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex")}`;
}

// ---- The bits of Stripe objects we read ----

export interface StripePrice {
  id: string;
  lookup_key: string | null;
  metadata: Record<string, string>;
  product: string | { id: string; metadata?: Record<string, string> };
}

export interface StripeSubscription {
  id: string;
  customer: string;
  status: string; // active, trialing, past_due, unpaid, canceled, incomplete, incomplete_expired, paused
  metadata: Record<string, string>;
  cancel_at: number | null;
  cancel_at_period_end?: boolean;
  current_period_start?: number;
  current_period_end?: number;
  items: { data: { price: StripePrice; current_period_start?: number; current_period_end?: number }[] };
}
