"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AuthFrame } from "@/components/AuthFrame";
import { accountsOn, authMessage, browserSupabase, safeNext } from "@/lib/client-auth";

const APP = process.env.NEXT_PUBLIC_APP_NAME || "Ogledom";

function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [mode, setMode] = useState<"in" | "up">(params.get("mode") === "signup" ? "up" : "in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [workspace, setWorkspace] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  // Already signed in: go straight on.
  useEffect(() => {
    browserSupabase()
      ?.auth.getSession()
      .then(({ data }) => {
        if (data.session) location.replace(next);
      });
  }, [next]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = browserSupabase();
    if (!sb) return;
    setError("");
    setInfo("");
    if (mode === "up" && password.length < 8) return setError("Паролата трябва да е поне 8 знака.");
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
        if (error) return setError(authMessage(error));
        location.replace(next);
      } else {
        const { data, error } = await sb.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { workspace_name: workspace.trim() }, emailRedirectTo: `${location.origin}${next}` },
        });
        if (error) return setError(authMessage(error));
        if (data.session) return location.replace(next);
        // Supabase returns a user without identities when the email is already registered.
        if (data.user && data.user.identities?.length === 0) return setError(authMessage({ code: "user_already_exists" }));
        setInfo("Изпратихме ви имейл. Отворете линка в него, за да потвърдите акаунта, и после влезте.");
      }
    } finally {
      setBusy(false);
    }
  };

  if (!accountsOn) {
    return (
      <>
        <h1>Вход</h1>
        <p className="sub">Акаунтите не са включени на този сървър.</p>
        <div className="row">
          <a className="btn primary" href="/app">Към приложението</a>
        </div>
      </>
    );
  }

  const switchTo = (m: "in" | "up") => {
    setMode(m);
    setError("");
    setInfo("");
  };

  return (
    <>
      <h1>{mode === "in" ? "Вход" : "Създайте акаунт"}</h1>
      <p className="sub">{mode === "in" ? `за да продължите към ${APP}` : "Първите 3 видеа са безплатни. Не е нужна карта."}</p>
      <form onSubmit={submit} className="auth-form">
        <label>
          <span>Имейл</span>
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          <span>Парола{mode === "up" ? " (поне 8 знака)" : ""}</span>
          <input type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {mode === "up" && (
          <label>
            <span>Име на агенцията (по избор)</span>
            <input value={workspace} onChange={(e) => setWorkspace(e.target.value)} placeholder="напр. Морски Имоти" maxLength={60} />
          </label>
        )}
        {error && <p className="err">{error}</p>}
        {info && <p className="ok">{info}</p>}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Момент…" : mode === "in" ? "Вход" : "Създай акаунт"}
        </button>
      </form>
      <p className="auth-switch">
        {mode === "in" ? (
          <>Нямате акаунт? <button type="button" className="link-btn" onClick={() => switchTo("up")}>Регистрация</button></>
        ) : (
          <>Вече имате акаунт? <button type="button" className="link-btn" onClick={() => switchTo("in")}>Вход</button></>
        )}
      </p>
    </>
  );
}

export default function LoginPage() {
  return (
    <AuthFrame app={APP}>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthFrame>
  );
}
