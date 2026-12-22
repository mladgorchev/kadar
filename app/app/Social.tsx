"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/AdminShell";
import { json, type Api } from "./shared";
import { PLATFORM_NAME, type Platform, type PublishState } from "./PublishCard";

const PLATFORMS: Platform[] = ["facebook", "instagram", "tiktok"];

/** What each network needs, and what its login screens will ask, so the agent isn't surprised. */
const HOW: Record<Platform, string[]> = {
  facebook: [
    "Нужна е Facebook страница на агенцията, на която сте администратор.",
    "Facebook ще поиска да влезете с личния си профил: така избирате страницата. Нищо не се публикува в личния Ви профил.",
    "Ако попита за бизнеси, изберете този на агенцията. После отметнете само страницата на агенцията.",
    "Екранът на Facebook казва „Marketing Connector“: това е услугата, чрез която Огледом публикува.",
  ],
  instagram: [
    "Профилът трябва да е бизнес или авторски (Instagram → Настройки → Тип акаунт и инструменти → Превключване към професионален акаунт). Безплатно е.",
    "Влизате с профила на агенцията в Instagram.",
  ],
  tiktok: ["Влизате с профила на агенцията в TikTok. Видеата излизат публично."],
};

/**
 * „Социални мрежи“: the agency's Facebook page, Instagram and TikTok, connected once for the whole account; every
 * property is then published from its Публикуване tab.
 */
export function Social(props: { api: Api; canConnect: boolean; onPlan: () => void }) {
  const { api } = props;
  const [state, setState] = useState<PublishState | null>(null);
  const [busy, setBusy] = useState<string>("");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api("/api/publish")
      .then((r) => r.json())
      .then(setState)
      .catch(() => setState({ on: false, allowed: false, accounts: [] }));
  }, [api]);
  useEffect(load, [load]);

  // Back from a network's login: Zernio adds ?connected=… or ?error=…
  const [back] = useState(() => {
    if (typeof window === "undefined") return null;
    const q = new URLSearchParams(window.location.search);
    const r = q.get("error") ? { ok: false, platform: q.get("platform") } : q.get("connected") ? { ok: true, platform: q.get("connected") } : null;
    if (r) {
      const u = new URL(window.location.href);
      for (const k of [...u.searchParams.keys()]) if (k !== "view") u.searchParams.delete(k);
      window.history.replaceState(window.history.state, "", u);
    }
    return r;
  });

  const connect = async (platform: Platform) => {
    setBusy(platform);
    setError("");
    try {
      const res = await api("/api/publish", json({ platform }));
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Грешка");
      window.location.href = j.url;
    } catch (e) {
      setError((e as Error).message);
      setBusy("");
    }
  };
  const disconnect = async (id: string, name: string) => {
    if (!confirm(`Да изключим ли ${name}? Публикуваното остава, но новите публикации спират, докато не го свържете отново.`)) return;
    setBusy(id);
    setError("");
    const res = await api(`/api/publish?account=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) setError((await res.json().catch(() => ({}))).error || "Не успяхме да изключим профила.");
    setBusy("");
    load();
  };

  return (
    <>
      <PageHeader title="Социални мрежи" sub="Свържете профилите на агенцията веднъж. После публикувате всеки имот от раздела „Публикуване“." />
      <div className="layout single" style={{ maxWidth: 820 }}>
        <div>
          {back && (
            <div className={`banner ${back.ok ? "ok" : "crit"}`}>
              {back.ok ? `Свързано${back.platform && back.platform in PLATFORM_NAME ? `: ${PLATFORM_NAME[back.platform as Platform]}` : ""}.` : "Свързването не завърши. Опитайте отново."}
            </div>
          )}
          {state === null ? (
            <p className="muted">Зареждаме…</p>
          ) : !state.on ? (
            <section className="card">
              <p className="muted">Публикуването направо в социалните мрежи още не е включено. Дотогава използвайте „Сподели“ в раздела „Публикуване“ на имота.</p>
            </section>
          ) : !state.allowed ? (
            <section className="card stack">
              <p>Публикувайте видеата на имотите направо във Facebook, Instagram и TikTok, сега или в избран час, и вижте харесванията и гледанията.</p>
              <p className="muted">Включено е в платените планове.</p>
              <button type="button" className="primary" onClick={props.onPlan} style={{ alignSelf: "start" }}>Виж плановете</button>
            </section>
          ) : (
            PLATFORMS.map((pl) => {
              const acc = state.accounts.filter((a) => a.platform === pl);
              return (
                <section key={pl} className="card social-row">
                  <div className="card-head">
                    <h2>{PLATFORM_NAME[pl]}</h2>
                    {acc.length > 0 ? <span className="badge-tone ok">Свързано</span> : <span className="muted">Не е свързано</span>}
                  </div>
                  {acc.map((a) => (
                    <div key={a.id} className="social-acc">
                      <strong>{a.username || PLATFORM_NAME[pl]}</strong>
                      {props.canConnect && (
                        <button type="button" className="link-btn danger-link" onClick={() => disconnect(a.id, a.username || PLATFORM_NAME[pl])} disabled={!!busy}>
                          Изключи
                        </button>
                      )}
                    </div>
                  ))}
                  {acc.length === 0 &&
                    (props.canConnect ? (
                      <>
                        <ul className="social-how">
                          {HOW[pl].map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                        </ul>
                        <button type="button" className="primary" onClick={() => connect(pl)} disabled={!!busy} style={{ alignSelf: "start" }}>
                          {busy === pl ? "Отваряме…" : `Свържи ${PLATFORM_NAME[pl]}`}
                        </button>
                      </>
                    ) : (
                      <p className="field-hint">Профилите се свързват от собственика или администратор на екипа.</p>
                    ))}
                </section>
              );
            })
          )}
          {state?.error && <div className="banner crit">{state.error}</div>}
          {error && <div className="banner crit">{error}</div>}
        </div>
      </div>
    </>
  );
}
