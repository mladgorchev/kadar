"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

/**
 * Vercel Web Analytics (cookieless). Counted: real visits to the live site only. Left out:
 * - your own visits: open the site once with ?notrack=1 on each browser and phone (?notrack=0 undoes it);
 * - preview and other non-production addresses (*.vercel.app, localhost), where Vercel's own checks run;
 * - browsers that say they are bots, crawlers, link previews or automated (the script skips headless ones too).
 * Invite links carry a secret token, so it is cut from the address first.
 */
const NO_TRACK = "ogledom-notrack";
const LIVE_HOST = (process.env.NEXT_PUBLIC_APP_DOMAIN || "ogledom.bg").replace(/^https?:\/\//, "").replace(/\/.*$/, "");
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|lighthouse|pagespeed|headless|phantom|vercel|screenshot|monitor|uptime/i;

function excluded(): boolean {
  try {
    const flag = new URLSearchParams(location.search).get("notrack");
    if (flag === "1") localStorage.setItem(NO_TRACK, "1");
    if (flag === "0") localStorage.removeItem(NO_TRACK);
    if (localStorage.getItem(NO_TRACK) === "1") return true;
  } catch {}
  const host = location.hostname.replace(/^www\./, "");
  if (host !== LIVE_HOST) return true;
  return BOT.test(navigator.userAgent) || navigator.webdriver === true;
}

function beforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
  if (excluded()) return null;
  return { ...event, url: event.url.replace(/\/invite\/[^/?#]+/, "/invite/[token]").replace(/([?&])notrack=[01]&?/, "$1").replace(/[?&]$/, "") };
}

export function SiteAnalytics() {
  return <Analytics beforeSend={beforeSend} />;
}
