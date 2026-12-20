"use client";

import { useEffect } from "react";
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

/**
 * Microsoft Clarity (heatmaps and visit replays), on the public pages only: never in the app, sign-in or
 * invite pages, so agents' properties, names and emails are never recorded. Consent is set to denied, so
 * Clarity's own first-party cookies aren't set; Microsoft's clarity.ms and bing.com cookies still are (see the
 * privacy policy, section 7). Same exclusions as the statistics above (?notrack=1, previews, bots).
 */
const CLARITY_ID = "zw1e9ufq0s";
const PRIVATE = /^\/(app|login|invite|api)(\/|$)/;

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[][] };

function loadClarity() {
  if (PRIVATE.test(location.pathname) || excluded()) return;
  const w = window as unknown as { clarity?: ClarityFn };
  if (w.clarity) return;
  const clarity: ClarityFn = (...args: unknown[]) => {
    (clarity.q = clarity.q || []).push(args);
  };
  w.clarity = clarity;
  clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "denied" });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.clarity.ms/tag/${CLARITY_ID}`;
  document.head.appendChild(s);
}

export function SiteAnalytics() {
  useEffect(loadClarity, []);
  return <Analytics beforeSend={beforeSend} />;
}
