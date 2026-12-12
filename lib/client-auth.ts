"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Browser side of accounts. With NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY set, people
 * sign in with Supabase Auth and every API call carries their session token and chosen workspace.
 * Without them (local runs), calls carry the optional access code instead.
 */
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const accountsOn = !!(URL_ && KEY);

let client: SupabaseClient | null = null;
export function browserSupabase(): SupabaseClient | null {
  if (!accountsOn) return null;
  client ??= createClient(URL_!, KEY!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  return client;
}

export const WS_KEY = "workspaceId";

export async function authHeaders(): Promise<Record<string, string>> {
  const h: Record<string, string> = {};
  const sb = browserSupabase();
  if (sb) {
    const { data } = await sb.auth.getSession();
    if (data.session) h.authorization = `Bearer ${data.session.access_token}`;
    const ws = localStorage.getItem(WS_KEY);
    if (ws) h["x-workspace-id"] = ws;
  } else {
    const code = localStorage.getItem("accessCode");
    if (code) h["x-access-code"] = code;
  }
  return h;
}

/** fetch() to our API with the session (or access code). */
export async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const h = await authHeaders();
  return fetch(url, { ...init, headers: { ...((init.headers as Record<string, string>) ?? {}), ...h } });
}

/** Only same-site paths, so a crafted ?next= can't send people elsewhere. */
export function safeNext(v: string | null, fallback = "/app"): string {
  return v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : fallback;
}

export function loginUrl(next: string): string {
  return `/login?next=${encodeURIComponent(next)}`;
}

/** Supabase Auth errors in plain Bulgarian. */
export function authMessage(e: { message?: string; code?: string } | null | undefined): string {
  const m = e?.message ?? "";
  const c = e?.code ?? "";
  if (c === "invalid_credentials" || /Invalid login credentials/i.test(m)) return "Грешен имейл или парола.";
  if (c === "user_already_exists" || /already registered/i.test(m)) return "Вече има акаунт с този имейл. Влезте от „Вход“.";
  if (c === "email_not_confirmed" || /Email not confirmed/i.test(m)) return "Потвърдете имейла си от писмото, което ви изпратихме, и опитайте отново.";
  if (c === "weak_password" || /Password should be/i.test(m)) return "Паролата е твърде слаба: поне 8 знака.";
  if (c === "email_address_not_authorized") return "Регистрацията с имейл още не е настроена. Свържете се с нас.";
  if (c === "over_email_send_rate_limit" || /rate limit/i.test(m)) return "Твърде много опити. Изчакайте малко и опитайте отново.";
  if (c === "signup_disabled") return "Регистрацията е затворена.";
  if (c === "otp_expired" || /Token has expired or is invalid/i.test(m)) return "Кодът е грешен или е изтекъл. Проверете го или поискайте нов.";
  if (c === "over_request_rate_limit" || /only request this after/i.test(m)) return "Изчакайте малко преди да поискате нов код.";
  if (c === "otp_disabled") return "Входът с код не е включен.";
  return m || "Нещо се обърка. Опитайте отново.";
}
