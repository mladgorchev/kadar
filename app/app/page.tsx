"use client";

import { Calendar } from "./Calendar";
import { Social } from "./Social";
import { isBrandFont, BRAND_FONTS, type BrandFont } from "@/lib/fonts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AdminShell, PageHeader, type NavKey } from "@/components/AdminShell";
import { LeadItem, type LeadView } from "./PageCard";
import { Dashboard } from "./Dashboard";
import { AssistantPanel, type Runner, type Target } from "./Assistant";
import { accountsOn, apiFetch, browserSupabase, loginUrl, WS_KEY } from "@/lib/client-auth";
import { NewProperty, PropertiesList } from "./Properties";
import { PropertyPage } from "./PropertyPage";
import { ColorChoice, Select, VideoPreview } from "./controls";
import { autoColors, VIDEO_LAYOUTS, type StyleColor, type VideoLayout, type VideoStyle } from "@/lib/style";
import { Team } from "./Team";
import Marketing from "./Marketing";
import { Profile } from "./Profile";
import { SiteCard } from "./SiteCard";
import { AloFeedCard } from "./AloFeedCard";
import { JobWatcher, revealVideos } from "./JobWatcher";
import { Plan, type BillingView } from "./Plan";
import { agencyPayload, APP, BLANK_AGENCY, json, NeedsCode, titleOf, toAgencyState, type AgencyState, type PropertySummary, type SavedAgency, type PlanUsage, type PlanFeatures } from "./shared";

/** The signed-in person's workspace, from /api/workspace. */
interface WorkspaceView {
  email: string | null;
  name?: string | null;
  workspace: { id: string; name: string; plan: "free" | "start" | "agent" | "agency" | "unlimited" };
  role: "owner" | "admin" | "member";
  workspaces: { id: string; name: string; role: string }[];
  usage: PlanUsage | null;
  features?: PlanFeatures;
  trialEndsAt?: string | null;
  billing?: BillingView;
}

type View = "home" | "properties" | "new" | "property" | "leads" | "brand" | "social" | "calendar" | "team" | "marketing" | "plan" | "profile";

/** Logos are kept small (max 800 px wide, PNG keeps transparency) so they save quickly with the agency. */
async function shrinkLogo(file: Blob): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 800 / bmp.width, 400 / bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas.toDataURL("image/png");
}

/** Where the address bar puts us: ?p=<id> is a property, ?view=new|videos|brand the other pages. */
function fromUrl(): { view: View; propId: string | null } {
  const q = new URLSearchParams(location.search);
  const p = q.get("p");
  if (p) return { view: "property", propId: p };
  const v = q.get("view");
  // "videos" was the old Всички видеа page: its links open Имоти.
  if (v === "videos") return { view: "properties", propId: null };
  if (v === "properties" || v === "new" || v === "leads" || v === "brand" || v === "social" || v === "calendar" || v === "team" || v === "marketing" || v === "plan" || v === "profile") return { view: v, propId: null };
  return { view: "home", propId: null };
}

/** A small drawing of each video layout in the agency's colours, for the picker in „Марка“. */
function LayoutThumb({ layout, brand, accent }: { layout: VideoLayout; brand: string; accent: string }) {
  const acc = accent || "#f2a541";
  const photo = (x: number, y: number, w: number, h: number) => (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#c9b8a4" />
      <path d={`M${x} ${y + h} l${w * 0.35} ${-h * 0.45} l${w * 0.2} ${h * 0.25} l${w * 0.2} ${-h * 0.15} l${w * 0.25} ${h * 0.35}z`} fill="#8f7a64" />
      <circle cx={x + w * 0.78} cy={y + h * 0.25} r={Math.min(w, h) * 0.08} fill="#f4ead9" />
    </g>
  );
  return (
    <svg viewBox="0 0 54 96" width="54" height="96" aria-hidden="true">
      {layout === "premium" ? (
        <>
          <rect width="54" height="96" rx="4" fill="#121315" />
          <rect x="17" y="13" width="20" height="2" rx="1" fill={acc} />
          <rect x="12" y="18" width="30" height="5" rx="1" fill="#fff" />
          <rect x="21" y="26" width="12" height="1" fill={acc} />
          {photo(4, 32, 46, 31)}
          <rect x="14" y="68" width="26" height="3" rx="1" fill="#fff" opacity="0.8" />
        </>
      ) : layout === "minimal" ? (
        <>
          <rect width="54" height="96" rx="4" fill="#8a8178" />
          {photo(0, 8, 54, 68)}
          <rect x="0" y="13" width="38" height="14" fill={brand} opacity="0.92" />
          <rect x="4" y="16" width="20" height="4" rx="1" fill="#fff" />
          <rect x="4" y="22" width="26" height="2" rx="1" fill="#fff" opacity="0.8" />
          <rect x="12" y="66" width="30" height="3" rx="1" fill="#fff" />
        </>
      ) : (
        <>
          <rect width="54" height="96" rx="4" fill="#8a8178" />
          <rect x="0" y="10" width="54" height="9" fill={brand} />
          <rect x="15" y="12.5" width="24" height="4" rx="1" fill="#fff" />
          <rect x="0" y="19" width="54" height="8" fill={accent || "#333"} opacity={accent ? 1 : 0.6} />
          <rect x="12" y="22" width="30" height="2" rx="1" fill="#fff" opacity="0.9" />
          {photo(0, 32, 54, 36)}
          <rect x="12" y="66" width="30" height="3" rx="1" fill="#fff" />
        </>
      )}
    </svg>
  );
}

const fontStyle = (k: BrandFont, bold = true): React.CSSProperties => ({
  fontFamily: `"v-${k}", system-ui`,
  fontWeight: bold && BRAND_FONTS[k].bold ? 700 : 400,
});
const fontOptions = (Object.keys(BRAND_FONTS) as BrandFont[]).map((k) => ({
  value: k,
  label: BRAND_FONTS[k].family,
  hint: BRAND_FONTS[k].note,
  style: { ...fontStyle(k), fontSize: 17 },
}));

/** The video fonts, loaded only when a font menu shows them. */
function FontFaces() {
  const css = (Object.keys(BRAND_FONTS) as BrandFont[])
    .map((k) => `@font-face{font-family:"v-${k}";src:url(/api/fonts/${BRAND_FONTS[k].file}) format("truetype");font-display:swap;font-weight:100 900;}`)
    .join("");
  return <style>{css}</style>;
}

const COLOR_GROUPS: { title: string; items: [StyleColor, string][] }[] = [
  { title: "Лента с цената", items: [["priceBg", "Фон"], ["priceText", "Текст"]] },
  { title: "Лента с данните", items: [["factsBg", "Фон"], ["factsText", "Текст"]] },
  { title: "Субтитри", items: [["subHighlight", "Изговорената дума"]] },
  { title: "Краят на видеото", items: [["endBg", "Фон"], ["endText", "Текст"]] },
];

export default function Home() {
  const [agency, setAgency] = useState<AgencyState>(BLANK_AGENCY);
  const [view, setViewState] = useState<View>("home");
  // „Помощник“: open or closed (remembered), the open property's runner, and a request waiting for its property.
  const [startUrl, setStartUrl] = useState("");
  const [assistOpen, setAssistOpen] = useState(false);
  const [target, setTarget] = useState<Target | null>(null);
  const runners = useRef(new Map<string, Runner>());
  const [pending, setPending] = useState<{ propertyId: string; ask: string } | null>(null);
  useEffect(() => {
    const saved = localStorage.getItem("ogledom.assist.open");
    // Beside the page only on wide screens; below that it covers the page, so it starts closed.
    setAssistOpen(window.innerWidth >= 1240 && (saved ? saved === "1" : window.innerWidth >= 1360));
  }, []);
  const toggleAssist = useCallback((v?: boolean) => {
    setAssistOpen((o) => {
      const next = v ?? !o;
      if (window.innerWidth >= 1240) localStorage.setItem("ogledom.assist.open", next ? "1" : "0");
      return next;
    });
  }, []);
  /** The property page hands over its runner and label while it's open. */
  const registerAssist = useCallback((t: (Target & { run: Runner }) | null, id?: string) => {
    if (t) {
      runners.current.set(t.id, t.run);
      const next = { id: t.id, label: t.label, state: t.state };
      setTarget((cur) => (cur && JSON.stringify(cur) === JSON.stringify(next) ? cur : next));
    } else if (id) {
      runners.current.delete(id);
      setTarget((cur) => (cur?.id === id ? null : cur));
    }
  }, []);
  const [propId, setPropId] = useState<string | null>(null);
  const [propNotes, setPropNotes] = useState<string[]>([]);
  // With accounts, nothing is shown until we know someone is signed in (no flash of the admin before the login page).
  const [ready, setReady] = useState(!accountsOn);
  const [accessCode, setAccessCode] = useState("");
  const [needCode, setNeedCode] = useState(false);
  // Saved agencies (clients). null = not loaded, or the server can't store them yet: the brand then lives on this device only.
  const [agencies, setAgencies] = useState<SavedAgency[] | null>(null);
  const [agencyId, setAgencyId] = useState<string | null>(null);
  const [agencyNote, setAgencyNote] = useState("");
  const [properties, setProperties] = useState<PropertySummary[] | null>(null);
  // The property worked on last, for a suggestion in „Помощник“ (number and title, never the address).
  const recent = useMemo(() => {
    const p = [...(properties ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (!p) return null;
    const d = p.data as Record<string, string>;
    const label = [p.ref ? `№ ${p.ref}` : "", (typeof d.title === "string" && d.title.trim()) || titleOf(d)].filter(Boolean).join(" ");
    return label ? { label, videos: p.videos } : null;
  }, [properties]);
  const [propertiesNote, setPropertiesNote] = useState("");
  const skipSave = useRef(true);
  const [ws, setWs] = useState<WorkspaceView | null>(null);

  /** Change page, and keep the address bar in step so Back and reload work. */
  const go = useCallback((v: View, id: string | null = null, notes: string[] = [], query = "") => {
    setViewState(v);
    setPropId(id);
    setPropNotes(notes);
    const url = v === "property" && id ? `/app?p=${id}${query ? `&${query}` : ""}` : v === "home" ? "/app" : `/app?view=${v}`;
    if (location.pathname + location.search !== url) history.pushState(null, "", url);
    window.scrollTo(0, 0);
  }, []);

  // Signed in? Then load the workspace, its agencies and properties. (Without accounts: the optional access code.)
  useEffect(() => {
    (async () => {
      if (accountsOn) {
        const { data } = await browserSupabase()!.auth.getSession();
        if (!data.session) return location.replace(loginUrl("/app"));
        setReady(true);
        await loadWorkspace();
      } else {
        setAccessCode(localStorage.getItem("accessCode") ?? "");
      }
      loadAgencies();
      loadProperties();
    })();
    const sync = () => {
      const u = fromUrl();
      setViewState(u.view);
      setPropId(u.propId);
      setPropNotes([]);
    };
    sync();
    window.addEventListener("popstate", sync);
    try {
      const saved = localStorage.getItem("agency");
      if (saved) {
        const a = JSON.parse(saved);
        setAgency((cur) => ({ ...cur, ...a, font: isBrandFont(a.font) ? a.font : "default", accentColor: typeof a.accentColor === "string" ? a.accentColor : "" }));
      }
    } catch {}
    return () => window.removeEventListener("popstate", sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("agency", JSON.stringify(agency));
    } catch {}
  }, [agency]);
  // Viewing requests: the count of new ones on „Заявки“, checked every minute and when the tab comes back;
  // a browser notification when one arrives (if the agent allowed notifications for the videos).
  const [leadCount, setLeadCount] = useState(0);
  const [leads, setLeads] = useState<LeadView[] | null>(null);
  const lastLeadCount = useRef<number | null>(null);
  const loadLeadCount = useCallback(async () => {
    if (!accountsOn) return;
    try {
      const res = await api("/api/leads?count=1");
      if (!res.ok) return;
      const { unseen } = (await res.json()) as { unseen: number };
      const before = lastLeadCount.current;
      lastLeadCount.current = unseen;
      setLeadCount(unseen);
      if (before !== null && unseen > before && typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification("Нова заявка за оглед", { body: "Купувач остави телефон на страницата на имот.", icon: "/icon.svg", tag: "lead" });
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!ready) return;
    loadLeadCount();
    const t = setInterval(loadLeadCount, 60_000);
    const onFocus = () => document.visibilityState === "visible" && loadLeadCount();
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [ready, loadLeadCount]);
  const loadLeads = async () => {
    try {
      const res = await api("/api/leads");
      const data = (await res.json()) as { leads: LeadView[]; error?: string };
      setLeads(data.leads ?? []);
      const fresh = (data.leads ?? []).filter((l) => !l.seen).map((l) => l.id);
      if (fresh.length) {
        await api("/api/leads", json({ ids: fresh }));
        lastLeadCount.current = 0;
        setLeadCount(0);
      }
    } catch {
      setLeads([]);
    }
  };

  useEffect(() => {
    if (view === "leads") loadLeads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const onLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return setAgencyNote("Логото трябва да е под 5 MB.");
    try {
      const url = await shrinkLogo(f);
      setAgency((a) => ({ ...a, logoDataUrl: url }));
    } catch {
      setAgencyNote("Логото не може да се отвори. Опитайте с PNG или JPEG.");
    }
  };
  const payloadAgency = () => agencyPayload(agency);

  /** fetch() to our API with the session (or access code). A 401 sends people to log in (or asks for the code). */
  const api = useCallback(async (url: string, init: RequestInit = {}) => {
    const res = await apiFetch(url, init);
    if (res.status === 401) {
      if (accountsOn) {
        location.replace(loginUrl("/app"));
        throw new NeedsCode("Сесията изтече. Влезте отново.");
      }
      setNeedCode(true);
      throw new NeedsCode("Въведете кода за достъп горе и опитайте отново.");
    }
    return res;
  }, []);

  async function loadWorkspace() {
    try {
      const res = await apiFetch("/api/workspace");
      if (res.status === 401) return location.replace(loginUrl("/app"));
      const j = await res.json();
      if (!res.ok) return;
      setWs(j);
      localStorage.setItem(WS_KEY, j.workspace.id);
    } catch {}
  }

  async function loadProperties() {
    try {
      const res = await apiFetch("/api/properties");
      if (res.status === 401) {
        if (!accountsOn) setNeedCode(true);
        return;
      }
      const j = await res.json();
      if (!res.ok) return setPropertiesNote(j.error || "Имотите не се заредиха.");
      setPropertiesNote("");
      setProperties(j.properties);
    } catch {
      setPropertiesNote("Имотите не се заредиха.");
    }
  }

  /** Change workspace in place: forget this one's data and load the other's. "" = the default one. */
  const switchWorkspace = async (id: string) => {
    if (id) localStorage.setItem(WS_KEY, id);
    else localStorage.removeItem(WS_KEY);
    localStorage.removeItem("agencyId");
    skipSave.current = true;
    setAgencies(null);
    setAgencyId(null);
    setAgency(BLANK_AGENCY);
    setProperties(null);
    go("properties");
    await loadWorkspace();
    loadAgencies();
    loadProperties();
  };

  const signOut = async () => {
    await browserSupabase()?.auth.signOut();
    localStorage.removeItem(WS_KEY);
    localStorage.removeItem("agencyId");
    location.replace("/login");
  };

  // ---- Saved agencies (clients) ----
  const selectAgency = (a: SavedAgency) => {
    skipSave.current = true; // loading it isn't an edit
    setAgencyId(a.id);
    setAgency(toAgencyState(a));
    setAgencyNote("");
    try {
      localStorage.setItem("agencyId", a.id);
    } catch {}
  };

  async function loadAgencies() {
    try {
      const res = await apiFetch("/api/agencies");
      if (res.status === 401) return; // the code box appears on the first real request
      const j = await res.json();
      if (!res.ok) return setAgencyNote(j.error || "");
      setAgencies(j.agencies);
      const last = localStorage.getItem("agencyId");
      const list = j.agencies as SavedAgency[];
      // One brand (an agency working for itself): it is always the one in use.
      const pick = list.find((a) => a.id === last) ?? (list.length === 1 ? list[0] : undefined);
      if (pick) selectAgency(pick);
    } catch {}
  }

  const newAgency = () => {
    skipSave.current = true;
    setAgencyId(null);
    setAgency(BLANK_AGENCY);
    setAgencyNote("");
    go("brand");
    try {
      localStorage.removeItem("agencyId");
    } catch {}
  };

  const agencyFields = () => ({ ...payloadAgency(), logo: agency.logoDataUrl });

  const saveNewAgency = async () => {
    if (!agency.name.trim()) return setAgencyNote("Въведете име на агенцията.");
    setAgencyNote("Запазваме…");
    try {
      const res = await api("/api/agencies", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agency: agencyFields() }) });
      const j = await res.json();
      if (!res.ok) return setAgencyNote(j.error || "Не беше запазена.");
      setAgencies((list) => [...(list ?? []), j.agency]);
      selectAgency(j.agency);
      setAgencyNote("Запазено");
      // Signed up with just an email (no agency name yet): name the workspace after the first brand.
      if (ws?.role === "owner" && ws.workspace.name === "Моето работно пространство" && !agencies?.length) {
        apiFetch("/api/workspace", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: j.agency.name }) })
          .then((r) => {
            if (r.ok) loadWorkspace();
          })
          .catch(() => {});
      }
    } catch (e) {
      setAgencyNote(e instanceof Error ? e.message : "Не беше запазена.");
    }
  };

  const deleteAgency = async () => {
    if (!agencyId || !confirm(`Да изтрием ли „${agency.name}“? Видеата ѝ остават в хранилището, но няма да се виждат тук.`)) return;
    try {
      const res = await api(`/api/agencies/${agencyId}`, { method: "DELETE" });
      if (!res.ok) return setAgencyNote((await res.json()).error || "Не беше изтрита.");
      setAgencies((list) => (list ?? []).filter((a) => a.id !== agencyId));
      newAgency();
    } catch (e) {
      setAgencyNote(e instanceof Error ? e.message : "Не беше изтрита.");
    }
  };

  // Back from paying for extra properties (?bought=N) on any screen: Stripe's webhook adds them within seconds.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (!(Number(q.get("bought")) > 0) || q.get("view") === "plan") return;
    q.delete("bought");
    history.replaceState(null, "", `${location.pathname}?${q.toString()}`);
    let n = 0;
    const t = setInterval(() => {
      n++;
      loadWorkspace();
      if (n >= 6) clearInterval(t);
    }, 2500);
    return () => clearInterval(t);
  }, []);

  // Changes to a saved agency are saved automatically, a moment after the last edit.
  useEffect(() => {
    if (!agencyId) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    if (!agency.name.trim()) return setAgencyNote("Въведете име на агенцията.");
    setAgencyNote("Запазваме…");
    const t = setTimeout(async () => {
      try {
        const res = await api(`/api/agencies/${agencyId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ agency: agencyFields() }),
        });
        const j = await res.json();
        if (!res.ok) return setAgencyNote(j.error || "Не беше запазено.");
        setAgencies((list) => (list ?? []).map((a) => (a.id === j.agency.id ? j.agency : a)));
        setAgencyNote("Запазено");
      } catch (e) {
        setAgencyNote(e instanceof Error ? e.message : "Не беше запазено.");
      }
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agency, agencyId]);

  /** The branding of a property's videos: its client's, else the brand in use. */
  const brandFor = (id: string | null): AgencyState => {
    const a = id ? agencies?.find((x) => x.id === id) : null;
    return a ? toAgencyState(a) : agency;
  };

  const clientName = agency.name.trim();
  const saved = /Запаз(ено|ваме)/.test(agencyNote);
  // The clients list is for someone making videos for several agencies (the owner's studio, or 2+ brands).
  // An agency on its own just has "its brand".
  const multi = !accountsOn || ws?.workspace.plan === "unlimited" || (agencies?.length ?? 0) > 1 || (agencyId === null && (agencies?.length ?? 0) >= 1);

  const codeCard = needCode && (
    <section className="card">
      <label>
        <span>Код за достъп</span>
        <div className="row">
          <input value={accessCode} onChange={(e) => setAccessCode(e.target.value.trim())} style={{ flex: 1 }} autoComplete="off" />
          <button
            type="button"
            className="primary"
            onClick={() => {
              localStorage.setItem("accessCode", accessCode);
              setNeedCode(false);
              loadAgencies();
              loadProperties();
            }}
          >
            Запази
          </button>
        </div>
      </label>
    </section>
  );

  const setStyle = (patch: Partial<VideoStyle>) =>
    setAgency((a) => {
      const style = { ...a.style, ...patch };
      for (const k of Object.keys(style) as (keyof VideoStyle)[]) if (!style[k]) delete style[k];
      return { ...a, style };
    });
  const autos = autoColors(agency.brandColor, agency.accentColor, agency.style);

  const brandView = (
    <>
      <PageHeader
        title={!multi ? "Вашата марка" : agencyId ? clientName || "Без име" : agencies ? "Нова агенция" : "Марка на агенцията"}
        sub={
          !multi
            ? "Името, телефонът, цветовете и логото излизат във всяко видео."
            : agencyId
              ? "Цветовете, шрифтът и логото излизат във всяко видео на този клиент."
              : agencies
                ? "Запазете агенцията като клиент. Марката ѝ се използва във всяко нейно видео."
                : "Запазва се на това устройство."
        }
      >
        {agencyId && agencyNote && <span className={saved ? "muted" : "err"}>{agencyNote}</span>}
        {agencies && !agencyId && (
          <button type="button" className="primary" onClick={saveNewAgency}>
            {multi ? "Запази клиента" : "Запази марката"}
          </button>
        )}
        {agencyId && (
          <button type="button" className="primary" onClick={() => go("properties")}>
            Имоти
          </button>
        )}
      </PageHeader>
      <div className="layout">
        <div>
          {codeCard}
          <section className="card" id="agency">
            <div className="card-head"><h2>Агенция</h2></div>
            <div className="grid">
              <label>
                <span>Име на агенцията</span>
                <input value={agency.name} onChange={(e) => setAgency({ ...agency, name: e.target.value })} placeholder="напр. Морски Имоти" />
              </label>
              <label>
                <span>Телефон</span>
                <input value={agency.phone} onChange={(e) => setAgency({ ...agency, phone: e.target.value })} inputMode="tel" placeholder="0888 123 456" />
              </label>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={agency.style.contact === "agent"}
                onChange={(e) => {
                  const { contact: _c, ...rest } = agency.style; // eslint-disable-line @typescript-eslint/no-unused-vars
                  setAgency({ ...agency, style: e.target.checked ? { ...rest, contact: "agent" } : rest });
                }}
              />
              <span>Телефон на агента по имота вместо на офиса</span>
            </label>
            {ws?.features && !ws.features.agentContact && (
              <p className="field-hint warn-text">
                В плановете „Агент“ и „Агенция“. Сега във видеата излиза телефонът на офиса. <a href="/app?view=plan">Виж плановете</a>
              </p>
            )}
            <p className="field-hint">
              Във видеото, банерите и карусела излизат името и телефонът на агента, избран в данните на имота (от неговия Профил). Без
              избран агент или телефон остава телефонът на офиса.
            </p>
          </section>
          {agencyId && accountsOn && <SiteCard api={api} agencyId={agencyId} canEdit={ws?.role !== "member"} />}
          {agencyId && accountsOn && ws?.role !== "member" && <AloFeedCard api={api} agencyId={agencyId} />}
          <section className="card">
            <div className="card-head"><h2>Марка</h2></div>
            <div className="grid">
              <label>
                <span>Основен цвят</span>
                <div className="color-field">
                  <input type="color" value={agency.brandColor} onChange={(e) => setAgency({ ...agency, brandColor: e.target.value })} />
                  <code>{agency.brandColor}</code>
                </div>
              </label>
              <label>
                <span>Втори цвят (по избор)</span>
                <div className="color-field">
                  <input
                    type="color"
                    value={agency.accentColor || "#efe4cf"}
                    onChange={(e) => setAgency({ ...agency, accentColor: e.target.value })}
                    style={{ opacity: agency.accentColor ? 1 : 0.35 }}
                  />
                  {agency.accentColor ? (
                    <>
                      <code>{agency.accentColor}</code>
                      <button type="button" className="plain" onClick={() => setAgency({ ...agency, accentColor: "" })}>Махни</button>
                    </>
                  ) : (
                    <button type="button" className="plain" onClick={() => setAgency({ ...agency, accentColor: "#efe4cf" })}>Добави</button>
                  )}
                </div>
              </label>
              <label className="full">
                <span>Лого</span>
                <div className="row">
                  {agency.logoDataUrl && (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className="logo-preview" src={agency.logoDataUrl} alt="Лого" />
                    </>
                  )}
                  <label className="btn file-btn">
                    {agency.logoDataUrl ? "Смени логото" : "Качи лого"}
                    <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onLogo} className="sr-only" />
                  </label>
                  {agency.logoDataUrl && <button type="button" className="plain" onClick={() => setAgency({ ...agency, logoDataUrl: null })}>Махни</button>}
                </div>
                <p className="field-hint">PNG с прозрачен фон изглежда най-добре.</p>
              </label>
            </div>
          </section>
          <section className="card">
            <div className="card-head"><h2>Изглед на видеото</h2></div>
            <p className="muted" style={{ marginBottom: 12 }}>С цветовете, шрифтовете и логото на марката. Важи за всички нови видеа на {agency.name || "агенцията"}.</p>
            <div className="layout-pick" role="radiogroup" aria-label="Изглед на видеото">
              {VIDEO_LAYOUTS.map((l) => {
                const on = (agency.style.layout ?? "classic") === l.key;
                return (
                  <button key={l.key} type="button" role="radio" aria-checked={on} className={`layout-tile${on ? " on" : ""}`} onClick={() => setStyle({ layout: l.key === "classic" ? undefined : l.key })}>
                    <LayoutThumb layout={l.key} brand={agency.brandColor} accent={agency.accentColor} />
                    <strong>{l.label}</strong>
                    <span className="muted">{l.hint}</span>
                  </button>
                );
              })}
            </div>
          </section>
          <section className="card">
            <div className="card-head"><h2>Шрифтове</h2></div>
            <FontFaces />
            <div className="grid">
              <div>
                <span className="field-label">Цена, име и телефон</span>
                <Select label="Шрифт за цената и името" value={agency.font} options={fontOptions} onChange={(v) => setAgency({ ...agency, font: v })} buttonStyle={fontStyle(agency.font)} />
              </div>
              <div>
                <span className="field-label">Данни за имота и „За оглед“</span>
                <Select
                  label="Шрифт за данните"
                  value={agency.style.bodyFont ?? "default"}
                  options={fontOptions.map((o) => (o.value === "default" ? { ...o, hint: "стандартен" } : o))}
                  onChange={(v) => setStyle({ bodyFont: v === "default" ? undefined : v })}
                  buttonStyle={fontStyle(agency.style.bodyFont ?? "default", false)}
                />
              </div>
            </div>
          </section>
          <section className="card">
            <div className="card-head">
              <h2>Цветове във видеото</h2>
              {Object.keys(agency.style).some((k) => k !== "bodyFont" && k !== "layout") && (
                <button type="button" className="link-btn" onClick={() => setAgency({ ...agency, style: { ...(agency.style.bodyFont ? { bodyFont: agency.style.bodyFont } : {}), ...(agency.style.layout ? { layout: agency.style.layout } : {}) } })}>Всички автоматично</button>
              )}
            </div>
            <p className="muted" style={{ marginBottom: 12 }}>Автоматично = от цветовете на марката, а текстът става тъмен или бял, за да се чете.</p>
            <div className="color-groups">
              {COLOR_GROUPS.map((g) => (
                <div className="color-group" key={g.title}>
                  <strong>{g.title}</strong>
                  {g.items.map(([k, label]) => (
                    <ColorChoice key={k} label={label} value={agency.style[k] ?? ""} auto={autos[k]} onChange={(v) => setStyle({ [k]: v || undefined })} />
                  ))}
                </div>
              ))}
            </div>
          </section>
          {agencies && !agencyId && (
            <div className="row end">
              {agencyNote && <span className={saved ? "muted" : "err"}>{agencyNote}</span>}
              <button type="button" className="primary" onClick={saveNewAgency}>
                {!multi ? "Запази марката" : clientName ? `Запази „${clientName}“ като клиент` : "Запази агенцията"}
              </button>
            </div>
          )}
          {agencyId && multi && (
            <div className="row end">
              <button type="button" className="critical" onClick={deleteAgency}>Изтрий агенцията</button>
            </div>
          )}
          {agencyId && !multi && (
            <p className="muted">
              Работите за няколко агенции?{" "}
              <button type="button" className="link-btn" onClick={newAgency}>Добавете още една марка</button>
            </p>
          )}
        </div>
        <div className="side-col">
          <section className="card">
            <div className="card-head"><h2>Преглед</h2></div>
            <VideoPreview api={api} agency={agency} agencyId={agencyId} />
            <p className="field-hint" style={{ marginTop: 10 }}>Точно както ще изглежда във видеото, с последния ви имот.</p>
          </section>
        </div>
      </div>
    </>
  );

  if (!ready) return <div className="adm-wait" aria-busy="true" />;

  const refresh = () => {
    loadProperties();
    if (accountsOn) loadWorkspace();
  };

  let body: React.ReactNode;
  if (view === "team")
    body = (
      <Team
        info={ws}
        onWorkspaceChanged={loadWorkspace}
        onLeft={() => switchWorkspace("")}
      />
    );
  else if (view === "calendar")
    body = <Calendar api={api} canPublish={ws?.features?.publish ?? ws?.workspace.plan !== "free"} onOpen={(pid) => go("property", pid, [], "t=promo")} onPlan={() => go("plan")} />;
  else if (view === "social") body = <Social api={api} canConnect={ws?.role !== "member"} onPlan={() => go("plan")} />;
  else if (view === "profile") body = <Profile info={ws} onSaved={loadWorkspace} />;
  else if (view === "marketing") body = <Marketing />;
  else if (view === "plan") body = <Plan info={ws} onRefresh={loadWorkspace} />;
  else if (view === "brand") body = brandView;
  else if (view === "leads")
    body = (
      <>
        <PageHeader title="Заявки за оглед" sub="От страниците на имотите. Обадете се на купувача: телефонът е линк.">
          <button type="button" onClick={loadLeads}>Обнови</button>
        </PageHeader>
        <div className="layout single">
          <div>
            {leads === null && <p className="muted">Зареждаме…</p>}
            {leads && leads.length === 0 && (
              <section className="card">
                <div className="empty">
                  <strong>Още няма заявки</strong>
                  <span>Публикувайте страницата на имот (в имота, „Страница на имота“) и пратете линка или QR кода. Купувачите оставят телефон тук.</span>
                  <button type="button" className="primary" onClick={() => go("properties")}>Към имотите</button>
                </div>
              </section>
            )}
            {leads && leads.length > 0 && (
              <ul className="leads">
                {leads.map((l) => (
                  <LeadItem key={l.id} l={l} showProperty onOpen={(pid) => go("property", pid)} />
                ))}
              </ul>
            )}
          </div>
        </div>
      </>
    );
  else if (view === "home")
    body = (
      <>
        {codeCard && <div className="list-wrap">{codeCard}</div>}
        <Dashboard
          api={api}
          workspaceId={ws?.workspace.id ?? "local"}
          hasBrand={!!agency.logoDataUrl || !!agencies?.some((a) => a.logo)}
          name={(ws?.name ?? "").split(" ")[0] ?? ""}
          properties={properties}
          usage={ws?.usage ?? null}
          unseenLeads={leadCount}
          onAssistant={() => toggleAssist(true)}
          onOpen={(o) => {
            if ("view" in o) return go(o.view);
            go("property", o.property, [], o.query);
          }}
        />
      </>
    );
  else if (view === "new")
    body = (
      <>
        {codeCard}
        <NewProperty
          key={startUrl}
          startUrl={startUrl}
          api={api}
          agencies={agencies}
          multi={multi}
          defaultClient={multi ? agencyId : null}
          onCreated={(id, notes) => {
            setStartUrl("");
            setPending((p) => (p && p.propertyId === "new" ? { ...p, propertyId: id } : p));
            loadProperties();
            go("property", id, notes);
          }}
          onCancel={() => {
            setStartUrl("");
            setPending(null);
            go("properties");
          }}
        />
      </>
    );
  else if (view === "property" && propId)
    body = (
      <PropertyPage
        key={propId}
        id={propId}
        onAssistant={registerAssist}
        api={api}
        agencies={agencies}
        multi={multi}
        brandFor={brandFor}
        usage={ws?.usage ?? null}
        plan={ws?.workspace.plan ?? "free"}
        billing={ws?.billing}
        agentContact={ws?.features?.agentContact ?? true}
        onBought={refresh}
        onSocial={() => go("social")}
        notes={propNotes}
        onPlan={() => go("plan")}
        onBack={() => go("properties")}
        onChanged={refresh}
        onOpenBrand={(id) => {
          const a = id ? agencies?.find((x) => x.id === id) : null;
          if (a) selectAgency(a);
          go("brand");
        }}
      />
    );
  else
    body = (
      <>
        {codeCard && <div className="list-wrap">{codeCard}</div>}
        <PropertiesList list={properties} note={propertiesNote} agencies={agencies} multi={multi} onOpen={(id) => go("property", id)} onNew={() => go("new")} usage={ws?.usage ?? null} plan={ws?.workspace.plan ?? "free"} billing={ws?.billing} onBought={refresh} onPlan={() => go("plan")} />
      </>
    );

  const active: NavKey = view === "home" || view === "brand" || view === "leads" || view === "social" || view === "calendar" || view === "team" || view === "marketing" || view === "plan" || view === "profile" ? view : "properties";

  return (
    <AdminShell
      app={APP}
      active={active}
      onNav={(k) => {
        go(k);
      }}
      ws={ws}
      onSwitchWorkspace={switchWorkspace}
      onSignOut={signOut}
      clients={agencies}
      multi={multi}
      clientId={view === "brand" ? agencyId : undefined}
      onClient={(id) => {
        if (id === null) return newAgency();
        const a = agencies?.find((x) => x.id === id);
        if (a) selectAgency(a);
        go("brand");
      }}
      propertyCount={properties?.length}
      leadCount={leadCount}
      onAssistant={() => toggleAssist()}
      aside={
        assistOpen ? (
          <AssistantPanel
            api={api}
            onClose={() => toggleAssist(false)}
            target={view === "property" ? target : null}
            runnerFor={(id) => runners.current.get(id) ?? null}
            pending={pending}
            onPendingTaken={() => setPending(null)}
            onOpenProperty={(id) => go("property", id)}
            recent={recent}
            onRoute={(r) => {
              if (r.action === "new") {
                setPending({ propertyId: "new", ask: r.rest });
                setStartUrl(r.url);
                go("new");
              } else {
                if (r.rest) setPending({ propertyId: r.propertyId, ask: r.rest });
                go("property", r.propertyId);
              }
            }}
          />
        ) : null
      }
    >
      {body}
      <JobWatcher currentPropertyId={view === "property" ? propId : null} onOpen={(pid) => { go("property", pid); revealVideos(); }} onFinished={refresh} />
    </AdminShell>
  );
}
