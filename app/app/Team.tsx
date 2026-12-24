"use client";

import { PLAN_LABEL } from "@/lib/plans";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/AdminShell";
import { accountsOn, apiFetch, loginUrl, WS_KEY } from "@/lib/client-auth";

interface Member {
  userId: string;
  email: string;
  name: string | null;
  role: "owner" | "admin" | "member";
  you: boolean;
}
interface Invite {
  id: string;
  role: string;
  createdAt: string;
  expiresAt: string;
}
export interface WorkspaceInfo {
  email: string | null;
  name?: string | null;
  workspace: { id: string; name: string; plan: string };
  workspaces: { id: string; name: string }[];
  role: "owner" | "admin" | "member";
  usage: { kind: "trial" | "month" | "none"; used: number; limit: number; resetsAt: string | null; credits: number } | null;
  /** How new properties are numbered; null until migration 0008. */
  refs?: { prefix: string; suffix: string; next: number } | null;
}

const ROLE: Record<string, string> = { owner: "Собственик", admin: "Администратор", member: "Член" };
const day = (iso: string) => new Date(iso).toLocaleDateString("bg-BG", { day: "numeric", month: "short" });

/** Екип: members, invite links and the workspace name. Shown inside the app, without reloading the page. */
export function Team(props: { info: WorkspaceInfo | null; onWorkspaceChanged: () => void; onLeft: () => void }) {
  const info = props.info;
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [loadedMembers, setLoadedMembers] = useState(false);

  const load = useCallback(async () => {
    setError("");
    const m = await apiFetch("/api/workspace/members");
    if (m.status === 401) return location.replace(loginUrl("/app?view=team"));
    const mj = await m.json();
    if (!m.ok) return setError(mj.error || "Грешка");
    setMembers(mj.members);
    setInvites(mj.invites);
    setLoadedMembers(true);
  }, []);

  useEffect(() => {
    if (!accountsOn) return setError("Акаунтите не са включени на този сървър.");
    load();
  }, [load]);
  useEffect(() => {
    if (info) setName(info.workspace.name);
  }, [info]);

  const manage = info?.role === "owner" || info?.role === "admin";

  // Property numbers, like Shopify's order numbers: prefix, running number, suffix.
  const [refs, setRefs] = useState({ prefix: "", suffix: "", next: "1001" });
  const [refNote, setRefNote] = useState("");
  useEffect(() => {
    if (info?.refs) setRefs({ prefix: info.refs.prefix, suffix: info.refs.suffix, next: String(info.refs.next) });
  }, [info?.refs]);
  const saveRefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setRefNote("");
    const res = await apiFetch("/api/workspace", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refs: { prefix: refs.prefix, suffix: refs.suffix, next: Number(refs.next) } }),
    });
    const j = await res.json();
    if (!res.ok) return setRefNote(j.error || "Грешка");
    setRefNote("Запазено");
    props.onWorkspaceChanged();
  };

  const rename = async (e: React.FormEvent) => {
    e.preventDefault();
    setNote("");
    const res = await apiFetch("/api/workspace", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    const j = await res.json();
    if (!res.ok) return setError(j.error || "Грешка");
    setNote("Запазено");
    props.onWorkspaceChanged();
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
      localStorage.removeItem(WS_KEY);
      return props.onLeft();
    }
    load();
  };

  const initials = (s: string) => {
    const words = s.includes("@") ? [] : s.split(/\s+/).filter(Boolean);
    return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : s.slice(0, 2)).toUpperCase();
  };

  return (
    <>
      <PageHeader title="Екип" sub={info ? info.workspace.name : undefined} />
      <div className="layout">
        <div>
          {error && <div className="banner crit">{error}</div>}
          {info && !loadedMembers && !error && <p className="muted">Зареждаме екипа…</p>}
          {info && loadedMembers && (
            <section className="card">
              <div className="card-head">
                <h2>Членове <span className="muted">{members.length}</span></h2>
              </div>
              <div>
                {members.map((m) => (
                  <div className="member" key={m.userId}>
                    <span className="avatar light">{initials(m.name || m.email)}</span>
                    <div className="member-info">
                      <strong>{m.name || m.email}{m.you ? " (вие)" : ""}</strong>
                      <span className="muted">{m.name ? `${m.email} · ` : ""}{ROLE[m.role]}</span>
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
                  План: {info.usage?.kind === "trial" ? "Пробен период" : (PLAN_LABEL[info.workspace.plan as keyof typeof PLAN_LABEL] ?? info.workspace.plan)}
                  {info.usage && info.usage.kind !== "none" ? `, ${info.usage.kind === "trial" ? "пробни имоти" : "този месец"} ${Math.min(info.usage.used, info.usage.limit)} от ${info.usage.limit}` : ""}.{" "}
                  <a href="/app?view=plan">План и плащане</a>
                </p>
              </div>
            </section>
            {info.refs && (
              <section className="card">
                <div className="card-head"><h2>Номера на имотите</h2></div>
                <p className="muted" style={{ marginTop: 0 }}>Всеки нов имот получава следващия номер. Вече дадените номера не се променят.</p>
                {manage ? (
                  <form className="stack" onSubmit={saveRefs}>
                    <div className="ref-fields">
                      <label>
                        <span>Представка</span>
                        <input value={refs.prefix} maxLength={10} placeholder="МИ-" onChange={(e) => setRefs({ ...refs, prefix: e.target.value })} />
                      </label>
                      <label>
                        <span>Следващ номер</span>
                        <input value={refs.next} inputMode="numeric" onChange={(e) => setRefs({ ...refs, next: e.target.value.replace(/\D/g, "").slice(0, 8) })} />
                      </label>
                      <label>
                        <span>Наставка</span>
                        <input value={refs.suffix} maxLength={10} placeholder="-Б" onChange={(e) => setRefs({ ...refs, suffix: e.target.value })} />
                      </label>
                    </div>
                    <p className="field-hint" style={{ margin: 0 }}>
                      Следващият имот: <strong>{`${refs.prefix}${refs.next || "1001"}${refs.suffix}`}</strong>
                    </p>
                    <div className="row">
                      <button type="submit">Запази</button>
                      {refNote && <span className={refNote === "Запазено" ? "muted" : "err"}>{refNote}</span>}
                    </div>
                  </form>
                ) : (
                  <p>
                    Следващият имот: <strong>{`${info.refs.prefix}${info.refs.next}${info.refs.suffix}`}</strong>
                  </p>
                )}
              </section>
            )}
            <section className="card">
              <div className="card-head"><h2>Роли</h2></div>
              <p className="muted">Администраторите канят и премахват членове и менят агенциите. Членовете правят видеа и виждат всичко в пространството.</p>
            </section>
          </div>
        )}
      </div>
    </>
  );
}
