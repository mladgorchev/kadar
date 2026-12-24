"use client";

import { useEffect, useState } from "react";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const accountsOn = !!(SB_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

interface StoredUser { email?: string; user_metadata?: { full_name?: unknown } }

/**
 * The signed-in user as supabase-js keeps it in localStorage (sb-<project>-auth-token), read without loading
 * the library, so the public pages stay light. An expired access token still counts: the app refreshes it.
 */
function storedUser(): StoredUser | null {
  if (!SB_URL) return null;
  try {
    const raw = localStorage.getItem(`sb-${new URL(SB_URL).hostname.split(".")[0]}-auth-token`);
    const session = raw ? JSON.parse(raw) : null;
    return session?.refresh_token && session.user ? (session.user as StoredUser) : null;
  } catch {
    return null;
  }
}

type Who = { name: string; initials: string } | null;

const initialsOf = (s: string) => {
  const words = s.includes("@") ? [] : s.split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : s.slice(0, 2)).toUpperCase();
};

/**
 * The right side of the public pages' top bar. Signed out: Вход and the main action. Signed in: the person's
 * name (or email, until they add a name in Профил) and a button back to the app. The session is read from the
 * browser, so the page itself stays static.
 */
export function HeaderAccount({ loginUrl, signupUrl }: { loginUrl: string; signupUrl: string }) {
  const [who, setWho] = useState<Who | undefined>(accountsOn ? undefined : null);

  useEffect(() => {
    const u = storedUser();
    if (!u) return setWho(null);
    const full = typeof u.user_metadata?.full_name === "string" ? u.user_metadata.full_name.trim() : "";
    const label = full || u.email || "Профил";
    setWho({ name: label, initials: initialsOf(label) });
  }, []);

  if (who) {
    return (
      <div className="sx-header-actions">
        <a className="sx-user" href="/app" title={who.name}>
          <span className="sx-avatar" aria-hidden="true">{who.initials}</span>
          <span className="sx-user-name">{who.name}</span>
        </a>
        <a className="btn cta sx-btn" href="/app?view=properties">Моите имоти</a>
      </div>
    );
  }
  return (
    <div className="sx-header-actions" style={who === undefined ? { visibility: "hidden" } : undefined}>
      <a className="sx-link" href={loginUrl}>Вход</a>
      <a className="btn cta sx-btn" href={signupUrl}>Опитайте<span className="sx-long"> безплатно</span></a>
    </div>
  );
}
