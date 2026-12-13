"use client";

import { use, useEffect, useState } from "react";
import { AuthFrame } from "@/components/AuthFrame";
import { apiFetch, browserSupabase, loginUrl, WS_KEY } from "@/lib/client-auth";
import { APP_NAME } from "@/lib/brand";

const APP = APP_NAME;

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
    <AuthFrame app={APP}>
      {!info || email === undefined ? (
        <p className="sub">Проверяваме поканата…</p>
      ) : !info.valid ? (
        <>
          <h1>Поканата не е валидна</h1>
          <p className="sub">{info.used ? "Този линк вече е използван." : "Линкът е изтекъл или е грешен."} Помолете за нова покана.</p>
        </>
      ) : (
        <>
          <h1>Покана за „{info.workspaceName || "работно пространство"}“</h1>
          <p className="sub">
            Ще се присъедините като {info.role === "admin" ? "администратор" : "член на екипа"} и ще виждате агенциите и видеата на това пространство.
          </p>
          {email ? (
            <>
              <p style={{ marginTop: 20 }}>Влезли сте като <strong>{email}</strong>.</p>
              {error && <p className="err" style={{ marginTop: 10 }}>{error}</p>}
              <div className="row">
                <button type="button" className="primary big" onClick={join} disabled={busy}>{busy ? "Момент…" : "Присъедини се"}</button>
                <button type="button" className="big" onClick={signOut}>Друг акаунт</button>
              </div>
            </>
          ) : (
            <div className="row">
              <a className="btn primary big" href={`${loginUrl(here)}&mode=signup`}>Създай акаунт</a>
              <a className="btn big" href={loginUrl(here)}>Имам акаунт: вход</a>
            </div>
          )}
        </>
      )}
    </AuthFrame>
  );
}
