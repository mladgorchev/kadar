"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Logo } from "@/components/Logo";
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
      <section className="card auth-card">
        <h1>Вход</h1>
        <p className="muted">Акаунтите не са включени на този сървър.</p>
        <a className="btn primary" href="/app">Към приложението</a>
      </section>
    );
  }

  return (
    <section className="card auth-card">
      <div className="seg" role="tablist">
        <button type="button" role="tab" aria-selected={mode === "in"} className={mode === "in" ? "on" : ""} onClick={() => { setMode("in"); setError(""); setInfo(""); }}>Вход</button>
        <button type="button" role="tab" aria-selected={mode === "up"} className={mode === "up" ? "on" : ""} onClick={() => { setMode("up"); setError(""); setInfo(""); }}>Регистрация</button>
      </div>
      <h1>{mode === "in" ? `Влезте в ${APP}` : "Създайте акаунт"}</h1>
      {mode === "up" && <p className="muted">Безплатно: първите 3 видеа са за наша сметка. Не е нужна карта.</p>}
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
    </section>
  );
}

export default function LoginPage() {
  return (
    <>
      <header className="site">
        <div className="site-inner">
          <Logo name={APP} />
        </div>
      </header>
      <main className="wrap">
        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
      </main>
    </>
  );
}
