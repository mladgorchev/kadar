"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

/** Vercel Web Analytics (cookieless). Invite links carry a secret token, so it is cut from the address first. */
const redact = (event: BeforeSendEvent) => ({ ...event, url: event.url.replace(/\/invite\/[^/?#]+/, "/invite/[token]") });

export function SiteAnalytics() {
  return <Analytics beforeSend={redact} />;
}
