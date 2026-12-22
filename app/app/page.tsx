"use client";

import { Social } from "./Social";
import { isBrandFont, BRAND_FONTS, type BrandFont } from "@/lib/fonts";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminShell, PageHeader, type NavKey } from "@/components/AdminShell";
import { LeadItem, type LeadView } from "./PageCard";
import { Dashboard } from "./Dashboard";
import { AssistantPanel, type Runner, type Target } from "./Assistant";
import { formatPrice } from "@/lib/format";
import { accountsOn, apiFetch, browserSupabase, loginUrl, WS_KEY } from "@/lib/client-auth";
import { NewProperty, PropertiesList } from "./Properties";
import { PropertyPage } from "./PropertyPage";
import { ColorChoice, Select, VideoPreview } from "./controls";
import { autoColors, type StyleColor, type VideoStyle } from "@/lib/style";
import { Team } from "./Team";
import { Profile } from "./Profile";
import { JobWatcher, revealVideos } from "./JobWatcher";
import { Plan, type BillingView } from "./Plan";
import { agencyPayload, APP, BLANK_AGENCY, fmtDate, json, NeedsCode, toAgencyState, type AgencyState, type PropertySummary, type SavedAgency, type VideoItem, type PlanUsage } from "./shared";

/** The signed-in person's workspace, from /api/workspace. */
interface WorkspaceView {
  email: string | null;
  name?: string | null;
  workspace: { id: string; name: string; plan: "free" | "agent" | "agency" | "unlimited" };
  role: "owner" | "admin" | "member";
  workspaces: { id: string; name: string; role: string }[];
  usage: PlanUsage | null;
  billing?: BillingView;
}

type View = "home" | "properties" | "new" | "property" | "videos" | "leads" | "brand" | "social" | "team" | "plan" | "profile";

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
  if (v === "properties" || v === "new" || v === "videos" || v === "leads" || v === "brand" || v === "social" || v === "team" || v === "plan" || v === "profile") return { view: v, propId: null };
  return { view: "home", propId: null };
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
      setTarget((cur) => (cur?.id === t.id && cur.label === t.label ? cur : { id: t.id, label: t.label }));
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
  const [propertiesNote, setPropertiesNote] = useState("");
  const [videos, setVideos] = useState<VideoItem[] | null>(null);
  const [videosNote, setVideosNote] = useState("");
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
    if (view === "videos") loadVideos();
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

  async function loadVideos() {
    setVideosNote("");
    try {
      const res = await apiFetch("/api/videos");
      const j = await res.json();
      if (!res.ok) return setVideosNote(j.error || "Видеата не се заредиха.");
      setVideos(j.videos);
    } catch {
      setVideosNote("Видеата не се заредиха.");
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
    setVideos(null);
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
          </section>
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
              {Object.keys(agency.style).some((k) => k !== "bodyFont") && (
                <button type="button" className="link-btn" onClick={() => setAgency({ ...agency, style: agency.style.bodyFont ? { bodyFont: agency.style.bodyFont } : {} })}>Всички автоматично</button>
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

  const videosView = (
    <>
      <PageHeader title="Всички видеа" sub="Най-новите първи. Ново видео се прави от страницата на имота.">
        <button type="button" onClick={loadVideos}>Обнови</button>
      </PageHeader>
      <div className="layout single wide">
        <div>
          {codeCard}
          <section className="card flush">
            {videosNote && <div className="banner crit" style={{ margin: 12 }}>{videosNote}</div>}
            {videos === null && !videosNote && <p className="muted" style={{ padding: 16 }}>Зареждаме…</p>}
            {videos && videos.length === 0 && (
              <div className="empty">
                <strong>Още няма видеа</strong>
                <span>Видеата се правят от страницата на имота.</span>
                <button type="button" className="primary" onClick={() => go("properties")}>Към имотите</button>
              </div>
            )}
            {videos && videos.length > 0 && (
              <table className="index" id="videos">
                <thead>
                  <tr>
                    <th>Имот</th>
                    <th>Създадено</th>
                    <th>Цена</th>
                    <th>Дължина</th>
                    <th>Статус</th>
                    <th><span className="sr-only">Действия</span></th>
                  </tr>
                </thead>
                <tbody>
                  {videos.map((v) => (
                    <tr key={v.id}>
                      <td className="title-cell" title={v.title}>
                        {v.propertyId ? (
                          <a href={`/app?p=${v.propertyId}`} onClick={(e) => { e.preventDefault(); go("property", v.propertyId); }}>{v.title || "Без заглавие"}</a>
                        ) : (
                          v.title || "Без заглавие"
                        )}
                      </td>
                      <td className="muted">{fmtDate(v.createdAt)}</td>
                      <td className="hide-sm">{v.priceEur ? formatPrice(v.priceEur) : "–"}</td>
                      <td className="hide-sm">{v.durationSec ? `${Math.round(v.durationSec)} сек.` : "–"}</td>
                      <td>
                        {v.status === "done" ? (
                          <span className="badge-tone ok dot">Готово</span>
                        ) : v.status === "error" ? (
                          <span className="badge-tone crit dot" title={v.error ?? ""}>Неуспешно</span>
                        ) : (
                          <span className="badge-tone info dot">Създава се</span>
                        )}
                      </td>
                      <td className="actions">
                        {v.status === "done" && v.play && (
                          <div className="row">
                            <a className="btn" href={v.play} target="_blank" rel="noopener noreferrer">Гледай</a>
                            <a className="btn primary" href={v.download ?? v.play} title="Вертикално 9:16: Reels, Stories, TikTok">Изтегли 9:16</a>
                            {v.feed && <a className="btn" href={v.feed} title="4:5 за публикация във Facebook и Instagram">Изтегли 4:5</a>}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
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
  else if (view === "social") body = <Social api={api} canConnect={ws?.role !== "member"} onPlan={() => go("plan")} />;
  else if (view === "profile") body = <Profile info={ws} onSaved={loadWorkspace} />;
  else if (view === "plan") body = <Plan info={ws} onRefresh={loadWorkspace} />;
  else if (view === "brand") body = brandView;
  else if (view === "videos") body = videosView;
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
        <PropertiesList list={properties} note={propertiesNote} agencies={agencies} multi={multi} onOpen={(id) => go("property", id)} onNew={() => go("new")} usage={ws?.usage ?? null} onPlan={() => go("plan")} />
      </>
    );

  const active: NavKey = view === "home" || view === "brand" || view === "videos" || view === "leads" || view === "social" || view === "team" || view === "plan" || view === "profile" ? view : "properties";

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
