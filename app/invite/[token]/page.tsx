"use client";

import { use, useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { apiFetch, browserSupabase, loginUrl, WS_KEY } from "@/lib/client-auth";

const APP = process.env.NEXT_PUBLIC_APP_NAME || "Ogledom";

interface InviteInfo {
  valid: boolean;
  used?: boolean;
  workspaceName?: string;
  role?: string;
}

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [email, setEmail] = useState<string | null | undefined>(undefined); // undefined = still checking
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const here = `/invite/${token}`;

  useEffect(() => {
    fetch(`/api/invites/${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => setInfo({ valid: false }));
    const sb = browserSupabase();
    if (!sb) setEmail(null);
    else sb.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
  }, [token]);

  const join = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await apiFetch(`/api/invites/${encodeURIComponent(token)}`, { method: "POST" });
      const j = await res.json();
      if (!res.ok) return setError(j.error || "Неуспешно присъединяване.");
      localStorage.setItem(WS_KEY, j.workspaceId);
      localStorage.removeItem("agencyId");
      location.replace("/app");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    await browserSupabase()?.auth.signOut();
    setEmail(null);
  };

  return (
    <>
      <header className="site">
        <div className="site-inner">
          <Logo name={APP} />
        </div>
      </header>
      <main className="wrap">
        <section className="card auth-card">
          {!info || email === undefined ? (
            <p className="muted">Проверяваме поканата…</p>
          ) : !info.valid ? (
            <>
              <h1>Поканата не е валидна</h1>
              <p className="muted">{info.used ? "Този линк вече е използван." : "Линкът е изтекъл или е грешен."} Помолете за нова покана.</p>
            </>
          ) : (
            <>
              <h1>Покана за „{info.workspaceName || "работно пространство"}“</h1>
              <p className="muted">
                Ще се присъедините като {info.role === "admin" ? "администратор" : "член на екипа"} и ще виждате агенциите и видеата на това пространство.
              </p>
              {email ? (
                <>
                  <p>Влезли сте като <strong>{email}</strong>.</p>
                  {error && <p className="err">{error}</p>}
                  <div className="row">
                    <button type="button" className="primary" onClick={join} disabled={busy}>{busy ? "Момент…" : "Присъедини се"}</button>
                    <button type="button" onClick={signOut}>Друг акаунт</button>
                  </div>
                </>
              ) : (
                <div className="row">
                  <a className="btn primary" href={`${loginUrl(here)}&mode=signup`}>Създай акаунт</a>
                  <a className="btn" href={loginUrl(here)}>Имам акаунт: вход</a>
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </>
  );
}
