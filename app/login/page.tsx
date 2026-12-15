"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AuthFrame } from "@/components/AuthFrame";
import { accountsOn, authMessage, browserSupabase, safeNext } from "@/lib/client-auth";
import { APP_NAME } from "@/lib/brand";
import { FREE_START } from "@/lib/plans";

const APP = APP_NAME;
// Sign-in with a code sent by email. Needs working email sending in Supabase (custom SMTP), so it is off until
// NEXT_PUBLIC_EMAIL_CODE_LOGIN=true; then it is the main way in and the password is the fallback.
const CODE_LOGIN = process.env.NEXT_PUBLIC_EMAIL_CODE_LOGIN === "true";
const RESEND_AFTER = 60; // seconds before another code can be sent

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
  const [method, setMethod] = useState<"code" | "password">(CODE_LOGIN ? "code" : "password");
  const [sentTo, setSentTo] = useState(""); // the email a code was sent to; "" = still asking for the email
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0); // seconds until a new code may be sent

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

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

  /** Send a code to the email. New emails get an account (and a workspace on first use), like signing up. */
  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const sb = browserSupabase();
    if (!sb) return;
    const to = (sentTo || email).trim();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const { error } = await sb.auth.signInWithOtp({ email: to, options: { shouldCreateUser: true, emailRedirectTo: `${location.origin}${next}` } });
      if (error) return setError(authMessage(error));
      setSentTo(to);
      setCode("");
      setWait(RESEND_AFTER);
      if (sentTo) setInfo("Изпратихме нов код.");
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = browserSupabase();
    if (!sb) return;
    const token = code.replace(/\D/g, "");
    if (token.length < 6) return setError("Въведете кода от имейла.");
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const { error } = await sb.auth.verifyOtp({ email: sentTo, token, type: "email" });
      if (error) return setError(authMessage(error));
      location.replace(next);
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
  const useMethod = (m: "code" | "password") => {
    setMethod(m);
    setSentTo("");
    setCode("");
    setError("");
    setInfo("");
  };

  if (method === "code") {
    if (!sentTo) {
      return (
        <>
          <h1>Вход</h1>
          <p className="sub">Въведете имейла си и ще ви изпратим код. Нов сте? Така създавате и акаунт.</p>
          <form onSubmit={sendCode} className="auth-form">
            <label>
              <span>Имейл</span>
              <input type="email" autoComplete="email" inputMode="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {error && <p className="err">{error}</p>}
            <button type="submit" className="primary" disabled={busy}>{busy ? "Изпращаме…" : "Изпрати код"}</button>
            <p className="auth-legal">Продължавайки, приемате <a href="/usloviya" target="_blank">Общите условия</a> и <a href="/poveritelnost" target="_blank">Политиката за поверителност</a>.</p>
          </form>
          <p className="auth-switch">
            Имате парола? <button type="button" className="link-btn" onClick={() => useMethod("password")}>Вход с парола</button>
          </p>
        </>
      );
    }
    return (
      <>
        <h1>Проверете имейла си</h1>
        <p className="sub">Изпратихме код на <strong>{sentTo}</strong>. Ако не го виждате, погледнете в „Спам“.</p>
        <form onSubmit={verifyCode} className="auth-form">
          <label>
            <span>Код от имейла</span>
            <input
              className="code-input"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, "").slice(0, 10))}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              autoFocus
              required
            />
          </label>
          {error && <p className="err">{error}</p>}
          {info && <p className="ok">{info}</p>}
          <button type="submit" className="primary" disabled={busy || code.length < 6}>{busy ? "Проверяваме…" : "Вход"}</button>
        </form>
        <p className="auth-switch">
          {wait > 0 ? (
            <>Нов код след {wait} сек.</>
          ) : (
            <button type="button" className="link-btn" onClick={() => sendCode()} disabled={busy}>Изпрати нов код</button>
          )}
          {" · "}
          <button type="button" className="link-btn" onClick={() => useMethod("code")}>Друг имейл</button>
        </p>
      </>
    );
  }

  return (
    <>
      <h1>{mode === "in" ? "Вход" : "Създайте акаунт"}</h1>
      <p className="sub">{mode === "in" ? `за да продължите към ${APP}` : `Първите ${FREE_START} имота са безплатни. Не е нужна карта.`}</p>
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
        {mode === "up" && <p className="auth-legal">Създавайки акаунт, приемате <a href="/usloviya" target="_blank">Общите условия</a> и <a href="/poveritelnost" target="_blank">Политиката за поверителност</a>.</p>}
      </form>
      <p className="auth-switch">
        {mode === "in" ? (
          <>Нямате акаунт? <button type="button" className="link-btn" onClick={() => switchTo("up")}>Регистрация</button></>
        ) : (
          <>Вече имате акаунт? <button type="button" className="link-btn" onClick={() => switchTo("in")}>Вход</button></>
        )}
        {CODE_LOGIN && (
          <>
            {" · "}
            <button type="button" className="link-btn" onClick={() => useMethod("code")}>Вход с код по имейл</button>
          </>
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
