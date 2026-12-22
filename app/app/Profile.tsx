"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/AdminShell";
import { accountsOn, browserSupabase } from "@/lib/client-auth";
import type { WorkspaceInfo } from "./Team";

/** Профил: the person's own name. Kept in their Supabase user metadata (full_name), so it follows them across workspaces. */
export function Profile(props: { info: WorkspaceInfo | null; onSaved: () => void }) {
  const info = props.info;
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(info?.name ?? "");
  }, [info?.name]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNote("");
    const full = name.trim().replace(/\s+/g, " ");
    if (full.length > 80) return setError("Името е твърде дълго.");
    setBusy(true);
    const sb = browserSupabase();
    if (!sb) return setBusy(false);
    const { error: err } = await sb.auth.updateUser({ data: { full_name: full } });
    setBusy(false);
    if (err) return setError("Не успяхме да запазим името. Опитайте отново.");
    setNote("Запазено.");
    props.onSaved();
  };

  if (!accountsOn) {
    return (
      <>
        <PageHeader title="Профил" />
        <p className="muted">Профилът е наличен, когато влизате с акаунт.</p>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Профил" sub={info?.email ?? undefined} />
      <div className="layout">
        <div>
          {error && <div className="banner crit">{error}</div>}
          <section className="card">
            <div className="card-head"><h2>Име и фамилия</h2></div>
            <form className="stack" onSubmit={save}>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                autoComplete="name"
                placeholder="напр. Мария Иванова"
                aria-label="Име и фамилия"
              />
              <div className="row">
                <button type="submit" disabled={busy || !info}>{busy ? "Запазваме…" : "Запази"}</button>
                {note && <span className="muted">{note}</span>}
              </div>
            </form>
            <div className="card-section">
              <p className="muted">Името се вижда от колегите ви в Екип. Имейл: {info?.email ?? "…"}</p>
            </div>
          </section>
          <section className="card">
            <div className="card-head"><h2>Агенция и фактури</h2></div>
            <p className="muted">
              Името на агенцията се сменя в <a href="/app?view=team">Екип</a>. Името на фирмата за фактурата се въвежда при плащане
              и се сменя в <a href="/app?view=plan">План и плащане</a>.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
