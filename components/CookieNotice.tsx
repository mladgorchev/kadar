"use client";

import { useEffect, useState } from "react";

/** "yes" or "no": the visitor's answer about Microsoft Clarity's cookies. A new key, so earlier "OK" clicks don't count as consent. */
export const COOKIE_CHOICE = "ogledom-cookies";

/** Tell Clarity (if it's on this page) whether it may use its cookies. */
export function clarityConsent(granted: boolean) {
  const c = (window as unknown as { clarity?: (...args: unknown[]) => void }).clarity;
  c?.("consentv2", { ad_Storage: "denied", analytics_Storage: granted ? "granted" : "denied" });
}

/**
 * Asks once per browser whether Microsoft Clarity may use its cookies on the public pages. Until the visitor
 * accepts, Clarity runs in its no-consent mode. Sign-in data and Vercel's cookieless analytics need no consent.
 */
export function CookieNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      // Property pages (/i/…) set no cookies (Clarity is off there), so they need no notice.
      if (!localStorage.getItem(COOKIE_CHOICE) && !location.pathname.startsWith("/i/")) setShow(true);
    } catch {}
  }, []);
  if (!show) return null;
  const choose = (yes: boolean) => {
    try {
      localStorage.setItem(COOKIE_CHOICE, yes ? "yes" : "no");
    } catch {}
    clarityConsent(yes);
    setShow(false);
  };
  return (
    <div className="cookie-note" role="region" aria-label="Бисквитки">
      <span>
        Използваме бисквитки, за да виждаме как се ползва сайтът и да го подобряваме. <a href="/poveritelnost#7-бисквитки-и-данни-в-браузъра">Повече</a>
      </span>
      <span className="cookie-btns">
        <button type="button" className="no" onClick={() => choose(false)}>Отказвам</button>
        <button type="button" onClick={() => choose(true)}>Приемам</button>
      </span>
    </div>
  );
}
