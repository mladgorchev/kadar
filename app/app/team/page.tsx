"use client";

import { useCallback, useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { accountsOn, apiFetch, browserSupabase, loginUrl } from "@/lib/client-auth";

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
  workspace: { id: string; name: string; plan: string };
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

  return (
    <>
      <header className="site">
        <div className="site-inner">
          <Logo name={APP} href="/app" />
          <a className="btn" href="/app">Към видеата</a>
        </div>
      </header>
      <main className="wrap">
        {error && <p className="err">{error}</p>}
        {info && (
          <>
            <section className="card">
              <h2>Работно пространство</h2>
              {manage ? (
                <form className="row" onSubmit={rename}>
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} style={{ flex: 1 }} aria-label="Име на работното пространство" />
                  <button type="submit" className="primary">Запази</button>
                  {note && <span className="muted">{note}</span>}
                </form>
              ) : (
                <p><strong>{info.workspace.name}</strong></p>
              )}
              <p className="muted" style={{ marginTop: 10 }}>
                План: {info.workspace.plan === "unlimited" ? "без ограничение" : `безплатен, ${info.usage?.used ?? 0} от ${info.usage?.limit ?? 3} видеа`}
              </p>
            </section>

            <section className="card">
              <h2>Екип</h2>
              <ul className="members">
                {members.map((m) => (
                  <li key={m.userId}>
                    <div>
                      <strong>{m.email}</strong>
                      {m.you ? " (вие)" : ""}
                      <div className="muted">{ROLE[m.role]}</div>
                    </div>
                    {m.role !== "owner" && (m.you || (manage && !(m.role === "admin" && info.role !== "owner"))) && (
                      <button type="button" onClick={() => remove(m)}>{m.you ? "Напусни" : "Премахни"}</button>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            {manage && (
              <section className="card">
                <h2>Покани колега</h2>
                <p className="muted">Създайте линк и го изпратете по Viber, WhatsApp или имейл. Работи веднъж и изтича след 7 дни.</p>
                <div className="row" style={{ marginTop: 10 }}>
                  {info.role === "owner" && (
                    <div className="seg">
                      <button type="button" className={role === "member" ? "on" : ""} onClick={() => setRole("member")}>Член</button>
                      <button type="button" className={role === "admin" ? "on" : ""} onClick={() => setRole("admin")}>Администратор</button>
                    </div>
                  )}
                  <button type="button" className="primary" onClick={invite}>Създай линк за покана</button>
                </div>
                {link && (
                  <div className="invite-link">
                    <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Линк за покана" />
                    <button type="button" className="primary" onClick={copy}>{copied ? "Копирано" : "Копирай"}</button>
                  </div>
                )}
                {invites.length > 0 && (
                  <>
                    <p style={{ marginTop: 16 }}><strong>Неизползвани покани</strong></p>
                    <ul className="members">
                      {invites.map((i) => (
                        <li key={i.id}>
                          <span>{ROLE[i.role]}, създадена {day(i.createdAt)}, важи до {day(i.expiresAt)}</span>
                          <button type="button" onClick={() => cancelInvite(i.id)}>Отмени</button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="muted" style={{ marginTop: 12 }}>
                  Администраторите могат да канят и премахват членове и да менят агенциите. Членовете правят видеа и виждат всичко в пространството.
                </p>
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}
