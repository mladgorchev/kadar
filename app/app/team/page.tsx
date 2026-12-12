"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminShell, PageHeader, type ShellClient } from "@/components/AdminShell";
import { accountsOn, apiFetch, browserSupabase, loginUrl, WS_KEY } from "@/lib/client-auth";

const APP = process.env.NEXT_PUBLIC_APP_NAME || "Ogledom";

interface Member {
  userId: string;
  email: string;
  role: "owner" | "admin" | "member";
  you: boolean;
}
interface Invite {
  id: string;
  role: string;
  createdAt: string;
  expiresAt: string;
}
interface WorkspaceInfo {
  email: string | null;
  workspace: { id: string; name: string; plan: string };
  workspaces: { id: string; name: string }[];
  role: "owner" | "admin" | "member";
  usage: { used: number; limit: number } | null;
}

const ROLE: Record<string, string> = { owner: "Собственик", admin: "Администратор", member: "Член" };
const day = (iso: string) => new Date(iso).toLocaleDateString("bg-BG", { day: "numeric", month: "short" });

export default function TeamPage() {
  const [info, setInfo] = useState<WorkspaceInfo | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [clients, setClients] = useState<ShellClient[] | null>(null);

  const load = useCallback(async () => {
    setError("");
    const [w, m] = await Promise.all([apiFetch("/api/workspace"), apiFetch("/api/workspace/members")]);
    if (w.status === 401) return location.replace(loginUrl("/app/team"));
    const wj = await w.json();
    const mj = await m.json();
    if (!w.ok) return setError(wj.error || "Грешка");
    if (!m.ok) return setError(mj.error || "Грешка");
    setInfo(wj);
    setName(wj.workspace.name);
    setMembers(mj.members);
    setInvites(mj.invites);
    apiFetch("/api/agencies")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setClients(j.agencies))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!accountsOn) return setError("Акаунтите не са включени на този сървър.");
    browserSupabase()!
      .auth.getSession()
      .then(({ data }) => (data.session ? load() : location.replace(loginUrl("/app/team"))));
  }, [load]);

  const manage = info?.role === "owner" || info?.role === "admin";

  const rename = async (e: React.FormEvent) => {
    e.preventDefault();
    setNote("");
    const res = await apiFetch("/api/workspace", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    const j = await res.json();
    if (!res.ok) return setError(j.error || "Грешка");
    setNote("Запазено");
    load();
  };

  const invite = async () => {
    setError("");
    setCopied(false);
    const res = await apiFetch("/api/workspace/invites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }) });
    const j = await res.json();
    if (!res.ok) return setError(j.error || "Грешка");
    setLink(j.link);
    load();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError("Копирането не успя: маркирайте линка и го копирайте ръчно.");
    }
  };

  const cancelInvite = async (id: string) => {
    await apiFetch(`/api/workspace/invites/${id}`, { method: "DELETE" });
    load();
  };

  const remove = async (m: Member) => {
    const q = m.you ? `Да напуснете ли „${info?.workspace.name}“?` : `Да премахнем ли ${m.email} от екипа?`;
    if (!confirm(q)) return;
    const res = await apiFetch(`/api/workspace/members/${m.userId}`, { method: "DELETE" });
    const j = await res.json();
    if (!res.ok) return setError(j.error || "Грешка");
    if (m.you) {
      localStorage.removeItem("workspaceId");
      return location.replace("/app");
    }
    load();
  };

  const signOut = async () => {
    await browserSupabase()?.auth.signOut();
    localStorage.removeItem(WS_KEY);
    localStorage.removeItem("agencyId");
    location.replace("/login");
  };

  const initials = (e: string) => e.slice(0, 2).toUpperCase();

  if (!info && !error) return <div className="adm-wait" aria-busy="true" />;

  return (
    <AdminShell
      app={APP}
      active="team"
      ws={info}
      onSwitchWorkspace={(id) => {
        localStorage.setItem(WS_KEY, id);
        localStorage.removeItem("agencyId");
        location.reload();
      }}
      onSignOut={signOut}
      clients={clients}
      multi={info?.workspace.plan === "unlimited" || (clients?.length ?? 0) > 1}
      clientId={undefined}
      onClient={(id) => {
        if (id) localStorage.setItem("agencyId", id);
        else localStorage.removeItem("agencyId");
        location.href = id ? "/app" : "/app?view=brand";
      }}
    >
      <PageHeader title="Екип" sub={info ? info.workspace.name : undefined} />
      <div className="layout">
        <div>
          {error && <div className="banner crit">{error}</div>}
          {info && (
            <section className="card">
              <div className="card-head">
                <h2>Членове <span className="muted">{members.length}</span></h2>
              </div>
              <div>
                {members.map((m) => (
                  <div className="member" key={m.userId}>
                    <span className="avatar light">{initials(m.email)}</span>
                    <div className="member-info">
                      <strong>{m.email}{m.you ? " (вие)" : ""}</strong>
                      <span className="muted">{ROLE[m.role]}</span>
                    </div>
                    {m.role !== "owner" && (m.you || (manage && !(m.role === "admin" && info.role !== "owner"))) && (
                      <button type="button" className="plain" onClick={() => remove(m)}>{m.you ? "Напусни" : "Премахни"}</button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {info && manage && (
            <section className="card">
              <div className="card-head"><h2>Покани колега</h2></div>
              <p className="muted">Създайте линк и го изпратете по Viber, WhatsApp или имейл. Работи веднъж и изтича след 7 дни.</p>
              <div className="row" style={{ marginTop: 12 }}>
                {info.role === "owner" && (
                  <div className="seg" role="group" aria-label="Роля">
                    <button type="button" className={role === "member" ? "on" : ""} onClick={() => setRole("member")}>Член</button>
                    <button type="button" className={role === "admin" ? "on" : ""} onClick={() => setRole("admin")}>Администратор</button>
                  </div>
                )}
                <button type="button" className="primary" onClick={invite}>Създай линк за покана</button>
              </div>
              {link && (
                <div className="row" style={{ marginTop: 12, flexWrap: "nowrap" }}>
                  <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Линк за покана" style={{ flex: 1 }} />
                  <button type="button" className="primary" onClick={copy}>{copied ? "Копирано" : "Копирай"}</button>
                </div>
              )}
              {invites.length > 0 && (
                <div className="card-section">
                  <p style={{ fontWeight: 600, marginBottom: 6 }}>Неизползвани покани</p>
                  {invites.map((i) => (
                    <div className="member" key={i.id}>
                      <div className="member-info">
                        <strong>{ROLE[i.role]}</strong>
                        <span className="muted">създадена {day(i.createdAt)}, важи до {day(i.expiresAt)}</span>
                      </div>
                      <button type="button" className="plain" onClick={() => cancelInvite(i.id)}>Отмени</button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {info && (
          <div className="side-col">
            <section className="card">
              <div className="card-head"><h2>Работно пространство</h2></div>
              {manage ? (
                <form className="stack" onSubmit={rename}>
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Име на работното пространство" />
                  <div className="row">
                    <button type="submit">Запази името</button>
                    {note && <span className="muted">{note}</span>}
                  </div>
                </form>
              ) : (
                <p><strong>{info.workspace.name}</strong></p>
              )}
              <div className="card-section">
                <p className="muted">
                  План: {info.workspace.plan === "unlimited" ? "без ограничение" : `безплатен, ${info.usage?.used ?? 0} от ${info.usage?.limit ?? 3} видеа`}
                </p>
              </div>
            </section>
            <section className="card">
              <div className="card-head"><h2>Роли</h2></div>
              <p className="muted">Администраторите канят и премахват членове и менят агенциите. Членовете правят видеа и виждат всичко в пространството.</p>
            </section>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
