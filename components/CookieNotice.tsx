"use client";

import { useEffect, useState } from "react";

const KEY = "ogledom-cookies-ok";

/**
 * A small notice, once per browser. The site itself sets no tracking cookies (sign-in lives in the browser's
 * storage and Vercel's analytics are cookieless), so this only informs: there's nothing to accept or refuse. Clarity's own Microsoft cookies are described in the privacy policy.
 */
export function CookieNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY)) setShow(true);
    } catch {}
  }, []);
  if (!show) return null;
  const ok = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
    setShow(false);
  };
  return (
    <div className="cookie-note" role="region" aria-label="Бисквитки">
      <span>
        Пазим входа Ви и броим посещенията анонимно. На публичните страници Microsoft Clarity поставя свои бисквитки, за да виждаме как се ползва сайтът. <a href="/poveritelnost#7-бисквитки-и-данни-в-браузъра">Повече</a>
      </span>
      <button type="button" onClick={ok}>Добре</button>
    </div>
  );
}
