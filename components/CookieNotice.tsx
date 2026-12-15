"use client";

import { useEffect, useState } from "react";

const KEY = "ogledom-cookies-ok";

/**
 * A small notice, once per browser. The site sets no tracking cookies (sign-in lives in the browser's storage
 * and the analytics are cookieless), so this only informs: there's nothing to accept or refuse.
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
        Без рекламни бисквитки: пазим само входа Ви и броим посещенията анонимно. <a href="/poveritelnost#7-бисквитки-и-данни-в-браузъра">Повече</a>
      </span>
      <button type="button" onClick={ok}>Добре</button>
    </div>
  );
}
