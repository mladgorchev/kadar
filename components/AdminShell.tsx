"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";

/** A client (saved agency) as the sidebar shows it. */
export interface ShellClient {
  id: string;
  name: string;
  brandColor: string;
  accentColor: string;
}

export interface ShellWorkspace {
  email: string | null;
  name?: string | null;
  workspace: { id: string; name: string; plan: string };
  workspaces: { id: string; name: string }[];
  usage: { kind: "trial" | "month" | "none"; used: number; limit: number; resetsAt: string | null; credits: number } | null;
}

export type NavKey = "home" | "properties" | "leads" | "brand" | "social" | "calendar" | "team" | "marketing" | "plan" | "profile";

interface Props {
  app: string;
  active: NavKey;
  /** Where a nav item goes. The editor switches views in place; other pages link to /app?view=… */
  onNav?: (k: NavKey) => void;
  ws?: ShellWorkspace | null;
  onSwitchWorkspace?: (id: string) => void;
  onSignOut?: () => void;
  clients?: ShellClient[] | null;
  /** Show the clients list: for someone who makes videos for several agencies. An agency on its own sees just its brand. */
  multi?: boolean;
  clientId?: string | null;
  onClient?: (id: string | null) => void;
  propertyCount?: number;
  /** New viewing requests, shown on „Заявки“. */
  leadCount?: number;
  /** „Помощник“: the side panel's content when it is open, and the button that opens or closes it. */
  aside?: React.ReactNode;
  onAssistant?: () => void;
  children: React.ReactNode;
}

const PLAN_NAME: Record<string, string> = { free: "Без план", start: "План Старт", agent: "План Агент", agency: "План Агенция", unlimited: "Без ограничение" };

const initials = (s: string) =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "О";

function Icon({ name }: { name: NavKey | "create" | "plus" | "menu" | "out" | "panel" }) {
  const p: Record<string, React.ReactNode> = {
    home: <path d="M4 4h5v5H4zM11 4h5v3h-5zM11 9h5v7h-5zM4 11h5v5H4z" />,
    properties: <path d="M3.5 9 10 3.5 16.5 9M5 8v8h10V8M8.5 16v-4h3v4" />,
    create: <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h9A1.5 1.5 0 0 1 16 5.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 14.5zM8.5 7.5v5l4-2.5z" />,
    leads: <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h9A1.5 1.5 0 0 1 16 5.5v6a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3h0A1.5 1.5 0 0 1 4 11.5zM7 7.5h6M7 10h4" />,
    brand: <path d="M10 3.5a6.5 6.5 0 1 0 0 13c1 0 1.5-.6 1.5-1.4 0-.9-.7-1.2-.7-2 0-.8.6-1.3 1.5-1.3h1.4c1.6 0 2.8-1.2 2.8-2.9 0-3-2.9-5.4-6.5-5.4zM6.8 9.2h.01M8.8 6.6h.01M12 6.6h.01" />,
    social: <path d="M13.5 6.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6.5 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM13.5 17.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8.3 11l3.4 2M11.7 7 8.3 9" />,
    calendar: <path d="M4.5 5.5h11A1 1 0 0 1 16.5 6.5v9a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM3.5 9h13M7 3.5v3M13 3.5v3M7 12h2M11 12h2" />,
    marketing: <path d="M4 8.5v3l2 .5 1.5 4h2L8 12.5l7 2.5V5L6 8H4.5a.5.5 0 0 0-.5.5zM15 8.5a2 2 0 0 1 0 3" />,
    team: <path d="M7.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3 16c0-2.5 2-4.5 4.5-4.5S12 13.5 12 16M13 4.3a2.5 2.5 0 0 1 0 4.4M14.5 11.8c1.5.6 2.5 2.2 2.5 4.2" />,
    plus: <path d="M10 4.5v11M4.5 10h11" />,
    plan: <path d="M3.5 6A1.5 1.5 0 0 1 5 4.5h10A1.5 1.5 0 0 1 16.5 6v8a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 14zM3.5 8.5h13M6.5 12.5h3" />,
    menu: <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />,
    panel: <path d="M4.5 4h11A1.5 1.5 0 0 1 17 5.5v9a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5v-9A1.5 1.5 0 0 1 4.5 4zM8 4v12" />,
    profile: <path d="M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4.5 16.5c.6-2.6 2.8-4.5 5.5-4.5s4.9 1.9 5.5 4.5" />,
    out: <path d="M8 4H5.5A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8M12 13l3-3-3-3M15 10H8" />,
  };
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {p[name]}
    </svg>
  );
}

export function AdminShell(props: Props) {
  const { app, active, ws, clients, clientId, onClient, children } = props;
  const multi = props.multi ?? true;
  const [open, setOpen] = useState(false); // the sidebar, on phones
  const [slim, setSlim] = useState(false); // the sidebar folded to icons, on computers
  const [menu, setMenu] = useState(false); // the workspace menu

  useEffect(() => {
    try {
      setSlim(localStorage.getItem("navSlim") === "1");
    } catch {}
  }, []);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menu]);

  const toggleSlim = () => {
    setSlim(!slim);
    try {
      localStorage.setItem("navSlim", slim ? "0" : "1");
    } catch {}
  };
  const nav = (k: NavKey) => {
    setOpen(false);
    if (props.onNav) props.onNav(k);
    else location.href = k === "home" ? "/app" : `/app?view=${k}`;
  };
  const home = (e: React.MouseEvent) => {
    if (!props.onNav || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    nav("home");
  };
  const item = (k: NavKey, label: string, extra?: React.ReactNode) => (
    <button type="button" title={label} className={`nav-item${active === k ? " on" : ""}`} aria-current={active === k ? "page" : undefined} onClick={() => nav(k)}>
      <Icon name={k} />
      <span className="nav-label">{label}</span>
      {extra}
    </button>
  );

  const wsName = ws?.workspace.name || "Работно пространство";

  return (
    <div className={`adm${slim ? " slim" : ""}${props.aside ? " with-aside" : ""}`}>
      <div className="mobile-bar">
        <button type="button" className="icon-btn" aria-label="Меню" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name="menu" />
        </button>
        <span className="logo-wrap" onClickCapture={home}>
          <Logo name={app} href="/app" />
        </span>
        {props.onAssistant && (
          <button type="button" className="icon-btn assist-mobile" aria-label="Помощник" aria-pressed={!!props.aside} onClick={props.onAssistant}>
            ✦
          </button>
        )}
      </div>

      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <aside className={`sidebar${open ? " open" : ""}`} aria-label="Навигация">
        <div className="side-top">
          <span className="logo-wrap" onClickCapture={home}>
          <Logo name={app} href="/app" />
        </span>
          <button type="button" className="icon-btn slim-toggle" aria-label={slim ? "Разгъни менюто" : "Сгъни менюто"} title={slim ? "Разгъни менюто" : "Сгъни менюто"} onClick={toggleSlim}>
            <Icon name="panel" />
          </button>
        </div>

        {props.onAssistant && (
          <button type="button" className={`nav-item assist-item${props.aside ? " on" : ""}`} title="Помощник" aria-pressed={!!props.aside} onClick={() => { setOpen(false); props.onAssistant!(); }}>
            <span className="assist-ico" aria-hidden="true">✦</span>
            <span className="nav-label">Помощник</span>
          </button>
        )}
        <nav className="nav">
          {item("home", "Начало")}
          {item("properties", "Имоти", props.propertyCount ? <span className="nav-count">{props.propertyCount}</span> : null)}
          {ws && item("leads", "Заявки", props.leadCount ? <span className="nav-count new">{props.leadCount}</span> : null)}
          {item("brand", clients && multi ? "Марка на клиента" : "Марка")}
          {ws && item("calendar", "Календар")}
          {ws && item("social", "Социални мрежи")}
          {ws && item("team", "Екип")}
          {ws?.workspace.plan === "unlimited" && item("marketing", "Маркетинг")}
        </nav>

        {clients && multi && (
          <div className="nav-section">
            <div className="nav-heading">Клиенти</div>
            {clients.map((c) => (
              <button
                key={c.id}
                type="button"
                title={c.name}
                className={`nav-item${c.id === clientId ? " on" : ""}`}
                onClick={() => {
                  setOpen(false);
                  onClient?.(c.id);
                }}
              >
                <span className="swatch" style={{ background: c.brandColor, borderColor: c.accentColor || c.brandColor }} />
                <span className="nav-label">{c.name}</span>
              </button>
            ))}
            <button
              type="button"
              title="Нова агенция"
              className={`nav-item add${clientId === null && active === "brand" ? " on" : ""}`}
              onClick={() => {
                setOpen(false);
                onClient?.(null);
              }}
            >
              <Icon name="plus" />
              <span className="nav-label">Нова агенция</span>
            </button>
          </div>
        )}

        <div className="side-bottom">
          {ws?.usage && (
            <button type="button" className={`plan-box${active === "plan" ? " on" : ""}`} onClick={() => nav("plan")} title="План и плащане">
              <span className="plan-box-top">
                <strong>{ws.usage?.kind === "trial" ? "Пробен период" : (PLAN_NAME[ws.workspace.plan] ?? "План")}</strong>
                <span className="plan-box-link">План</span>
              </span>
              <span>
                {ws.usage.kind === "none"
                  ? ws.usage.credits > 0
                    ? `Купени имоти: ${ws.usage.credits}`
                    : "Изберете план"
                  : `${ws.usage.kind === "trial" ? "Пробен период" : "Този месец"}: ${Math.min(ws.usage.used, ws.usage.limit)} от ${ws.usage.limit}${ws.usage.credits > 0 ? ` + ${ws.usage.credits}` : ""}`}
              </span>
              <div className={`meter${ws.usage.used >= ws.usage.limit && !(ws.usage.credits > 0) ? " full" : ""}`}>
                <div style={{ width: `${Math.min(100, (ws.usage.used / Math.max(1, ws.usage.limit)) * 100)}%` }} />
              </div>
            </button>
          )}
          {ws && (
            <div className="ws-menu" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="ws-btn" title={wsName} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
                <span className="avatar">{initials(wsName)}</span>
                <span className="nav-label">{wsName}</span>
                {ws.workspace.plan === "free" && <span className="tag nav-label">{ws.usage?.kind === "trial" ? "пробен" : "без план"}</span>}
              </button>
              {menu && (
                <div className="popover" role="menu">
                  <div className="popover-head">
                    <strong>{wsName}</strong>
                    {ws.name && <span>{ws.name}</span>}
                    {ws.email && <span className="muted">{ws.email}</span>}
                  </div>
                  {ws.workspaces.length > 1 && (
                    <div className="popover-section">
                      <span className="popover-label">Смени пространството</span>
                      {ws.workspaces.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={w.id === ws.workspace.id}
                          className={`popover-item${w.id === ws.workspace.id ? " on" : ""}`}
                          onClick={() => w.id !== ws.workspace.id && props.onSwitchWorkspace?.(w.id)}
                        >
                          <span className="avatar sm">{initials(w.name || "Р")}</span>
                          {w.name || "Работно пространство"}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="popover-section">
                    <button type="button" role="menuitem" className="popover-item" onClick={() => nav("profile")}>
                      <Icon name="profile" /> Профил
                    </button>
                    <button type="button" role="menuitem" className="popover-item" onClick={() => nav("team")}>
                      <Icon name="team" /> Екип
                    </button>
                    <button type="button" role="menuitem" className="popover-item" onClick={() => nav("plan")}>
                      <Icon name="plan" /> План и плащане
                    </button>
                    <button type="button" role="menuitem" className="popover-item" onClick={props.onSignOut}>
                      <Icon name="out" /> Изход
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      <main className="content">
        <div className="content-inner">{children}</div>
      </main>
      {props.aside && <aside className="assist-aside">{props.aside}</aside>}
    </div>
  );
}

/** Page title row, with actions on the right. */
export function PageHeader({ title, sub, children }: { title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="page-head">
      <div className="page-title">
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}
