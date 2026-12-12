"use client";

import { BRAND_FONTS, isBrandFont, type BrandFont } from "@/lib/fonts";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminShell, PageHeader, type NavKey } from "@/components/AdminShell";
import { formatPrice } from "@/lib/format";
import { accountsOn, apiFetch, browserSupabase, loginUrl, WS_KEY } from "@/lib/client-auth";

type Lang = "bg" | "en";

interface Photo {
  id: string;
  blob: Blob;
  url: string;
}

interface AgencyState {
  name: string;
  phone: string;
  brandColor: string;
  accentColor: string; // "" = no second colour
  font: BrandFont;
  logoDataUrl: string | null;
}

/** An agency saved on the server (a client), with its branding. */
interface SavedAgency {
  id: string;
  name: string;
  phone: string;
  brandColor: string;
  accentColor: string;
  font: BrandFont;
  logo: string | null;
  createdAt: string;
}

/** One of an agency's videos, as /api/agencies/:id/videos lists it. */
interface VideoItem {
  id: string;
  status: "uploading" | "queued" | "voice" | "rendering" | "done" | "error";
  createdAt: string;
  title: string;
  priceEur: number | null;
  durationSec: number | null;
  error: string | null;
  play: string | null;
  download: string | null;
}

const BLANK_AGENCY: AgencyState = { name: "", phone: "", brandColor: "#1e5aa8", accentColor: "", font: "default", logoDataUrl: null };
const toAgencyState = (a: SavedAgency): AgencyState => ({
  name: a.name,
  phone: a.phone,
  brandColor: a.brandColor,
  accentColor: a.accentColor,
  font: a.font,
  logoDataUrl: a.logo,
});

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

/** The signed-in person's workspace, from /api/workspace. */
interface WorkspaceView {
  email: string | null;
  workspace: { id: string; name: string; plan: "free" | "unlimited" };
  role: "owner" | "admin" | "member";
  workspaces: { id: string; name: string; role: string }[];
  usage: { used: number; limit: number } | null;
}

interface JobView {
  id: string;
  status: "uploading" | "queued" | "voice" | "rendering" | "done" | "error";
  error?: string;
  warnings: string[];
  durationSec?: number;
  voiceProvider?: string;
  videoUrl: string | null;
  downloadUrl?: string | null;
}

class NeedsCode extends Error {}

const APP = process.env.NEXT_PUBLIC_APP_NAME || "Ogledom";
const MAX_PHOTOS = 15;
const MAX_SIDE = 2400;

const emptyProperty = {
  title: "",
  type: "",
  city: "",
  neighbourhood: "",
  priceEur: "",
  sizeM2: "",
  rooms: "",
  floor: "",
  construction: "",
  description: "",
};

const TYPES = ["едностаен апартамент", "двустаен апартамент", "тристаен апартамент", "многостаен апартамент", "мезонет", "студио", "къща", "вила", "етаж от къща", "офис", "магазин", "парцел", "гараж"];
const CONSTRUCTION = ["тухла", "панел", "ЕПК", "ПК", "гредоред", "монолит"];

/** Downscale and re-encode on the device: smaller uploads on mobile data, EXIF rotation applied. */
async function prepareImage(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", 0.88),
  );
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [head, b64] = dataUrl.split(",");
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? "image/png";
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

export default function Home() {
  const [agency, setAgency] = useState<AgencyState>(BLANK_AGENCY);
  const [property, setProperty] = useState(emptyProperty);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [lang, setLang] = useState<Lang>("bg");
  const [voice, setVoice] = useState<"female" | "male">("female");
  const [script, setScript] = useState("");
  const [scriptNote, setScriptNote] = useState("");
  const [busyScript, setBusyScript] = useState(false);
  const [job, setJob] = useState<JobView | null>(null);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const [view, setView] = useState<NavKey>("create");
  // With accounts, nothing is shown until we know someone is signed in (no flash of the admin before the login page).
  const [ready, setReady] = useState(!accountsOn);
  const [accessCode, setAccessCode] = useState("");
  const [needCode, setNeedCode] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [importUrl, setImportUrl] = useState("");
  const [importing, setImporting] = useState("");
  const [importNotes, setImportNotes] = useState<string[]>([]);
  const [importError, setImportError] = useState("");
  const [caption, setCaption] = useState("");
  const [captionNote, setCaptionNote] = useState("");
  const [busyCaption, setBusyCaption] = useState(false);
  const [copied, setCopied] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  // Saved agencies (clients). null = not loaded, or the server can't store them yet: the form then works on this device only.
  const [agencies, setAgencies] = useState<SavedAgency[] | null>(null);
  const [agencyId, setAgencyId] = useState<string | null>(null);
  const [agencyNote, setAgencyNote] = useState("");
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [videosNote, setVideosNote] = useState("");
  const skipSave = useRef(true);
  const [ws, setWs] = useState<WorkspaceView | null>(null);

  // Signed in? Then load the workspace and its agencies. (Without accounts: the optional access code.)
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
    })();
    const v = new URLSearchParams(location.search).get("view");
    if (v === "videos" || v === "brand") setView(v);
    try {
      if (localStorage.getItem("voice") === "male") setVoice("male");
      const saved = localStorage.getItem("agency");
      if (saved) {
        const a = JSON.parse(saved);
        setAgency((cur) => ({ ...cur, ...a, font: isBrandFont(a.font) ? a.font : "default", accentColor: typeof a.accentColor === "string" ? a.accentColor : "" }));
      }
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("agency", JSON.stringify(agency));
    } catch {}
  }, [agency]);

  const setP = (k: keyof typeof emptyProperty) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setProperty((p) => ({ ...p, [k]: e.target.value }));

  const addFiles = useCallback(async (files: FileList | File[]) => {
    setError("");
    const list = Array.from(files).filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    const added: Photo[] = [];
    for (const f of list) {
      try {
        const blob = await prepareImage(f);
        added.push({ id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob) });
      } catch {
        setError(`Снимката „${f.name}“ не може да се отвори. Опитайте с JPEG или PNG.`);
      }
    }
    setPhotos((ps) => {
      const next = [...ps, ...added];
      if (next.length > MAX_PHOTOS) setError(`Най-много ${MAX_PHOTOS} снимки. Добавени са първите ${MAX_PHOTOS}.`);
      return next.slice(0, MAX_PHOTOS);
    });
  }, []);

  const move = (i: number, d: number) =>
    setPhotos((ps) => {
      const j = i + d;
      if (j < 0 || j >= ps.length) return ps;
      const next = [...ps];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const makeCover = (i: number) => setPhotos((ps) => [ps[i], ...ps.filter((_, k) => k !== i)]);
  const remove = (i: number) =>
    setPhotos((ps) => {
      URL.revokeObjectURL(ps[i].url);
      return ps.filter((_, k) => k !== i);
    });
  const dropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    setPhotos((ps) => {
      const from = ps.findIndex((p) => p.id === dragId);
      const to = ps.findIndex((p) => p.id === targetId);
      const next = [...ps];
      const [m] = next.splice(from, 1);
      next.splice(to, 0, m);
      return next;
    });
  };

  const onLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return setError("Логото трябва да е под 5 MB.");
    try {
      const url = await shrinkLogo(f);
      setAgency((a) => ({ ...a, logoDataUrl: url }));
    } catch {
      setError("Логото не може да се отвори. Опитайте с PNG или JPEG.");
    }
  };

  const payloadProperty = () => ({
    ...property,
    priceEur: property.priceEur ? Number(property.priceEur.replace(/\s/g, "").replace(",", ".")) : null,
    sizeM2: property.sizeM2 ? Number(property.sizeM2.replace(",", ".")) : null,
  });
  const payloadAgency = () => ({ name: agency.name, phone: agency.phone, brandColor: agency.brandColor, accentColor: agency.accentColor, font: agency.font });

  /** fetch() to our API with the session (or access code). A 401 sends people to log in (or asks for the code). */
  const api = async (url: string, init: RequestInit = {}) => {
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
  };

  async function loadWorkspace() {
    try {
      const res = await apiFetch("/api/workspace");
      if (res.status === 401) return location.replace(loginUrl("/app"));
      const j = await res.json();
      if (!res.ok) return setError(j.error || "Работното пространство не се зареди.");
      setWs(j);
      localStorage.setItem(WS_KEY, j.workspace.id);
    } catch {}
  }

  const switchWorkspace = (id: string) => {
    localStorage.setItem(WS_KEY, id);
    localStorage.removeItem("agencyId");
    location.reload();
  };

  const signOut = async () => {
    await browserSupabase()?.auth.signOut();
    localStorage.removeItem(WS_KEY);
    localStorage.removeItem("agencyId");
    location.replace("/login");
  };

  /** Fill the form from a listing link: its facts, then its photos (through our proxy, resized like uploads). */
  const importListing = async () => {
    if (!importUrl.trim()) return;
    setImportError("");
    setImportNotes([]);
    setImporting("Четем обявата…");
    try {
      const res = await api("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: importUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Грешка");

      setProperty({ ...emptyProperty, ...data.property });
      setScript("");
      setScriptNote("");
      setCaption("");
      setCaptionNote("");
      setJob(null);

      const urls: string[] = data.photos.slice(0, MAX_PHOTOS);
      const blobs: (Blob | null)[] = new Array(urls.length).fill(null);
      let next = 0;
      let done = 0;
      setImporting(`Сваляме снимките… 0/${urls.length}`);
      const worker = async () => {
        while (next < urls.length) {
          const i = next++;
          try {
            const r = await api(`/api/import/photo?url=${encodeURIComponent(urls[i])}`);
            if (r.ok) blobs[i] = await prepareImage(await r.blob());
          } catch (e) {
            if (e instanceof NeedsCode) throw e;
          }
          setImporting(`Сваляме снимките… ${++done}/${urls.length}`);
        }
      };
      await Promise.all([worker(), worker(), worker()]);

      const got = blobs.filter((b): b is Blob => !!b);
      setPhotos((ps) => {
        ps.forEach((p) => URL.revokeObjectURL(p.url));
        return got.map((blob) => ({ id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob) }));
      });

      const notes: string[] = [`Внесени са данните и ${got.length} снимки от ${data.source}. Проверете ги, преди да създадете видеото.`];
      if (data.photos.length > MAX_PHOTOS) notes.push(`Обявата има ${data.photos.length} снимки: взети са първите ${MAX_PHOTOS}. Махнете или пренаредете снимките по желание.`);
      if (got.length < urls.length) notes.push(`${urls.length - got.length} снимки не можаха да бъдат свалени.`);
      if (data.advertiser) notes.push(`Обява от: ${data.advertiser}. Ако правите видеото за тази агенция, сменете името, телефона и логото горе.`);
      setImportNotes([...notes, ...data.notes]);
    } catch (e) {
      setImportError(e instanceof NeedsCode ? e.message : `Обявата не беше внесена: ${e instanceof Error ? e.message : e}`);
    } finally {
      setImporting("");
    }
  };

  const genScript = async () => {
    setBusyScript(true);
    setScriptNote("");
    setError("");
    try {
      const res = await api("/api/script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ property: payloadProperty(), agency: payloadAgency(), lang }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Грешка");
      setScript(data.script);
      if (data.note) setScriptNote(data.note);
    } catch (e) {
      setError(e instanceof NeedsCode ? e.message : `Текстът не беше генериран: ${e instanceof Error ? e.message : e}`);
    } finally {
      setBusyScript(false);
    }
  };

  const genCaption = async () => {
    setBusyCaption(true);
    setCaptionNote("");
    setCopied(false);
    try {
      const res = await api("/api/caption", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ property: payloadProperty(), agency: payloadAgency(), lang }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Грешка");
      setCaption(data.caption);
      if (data.note) setCaptionNote(data.note);
    } catch (e) {
      setCaptionNote(e instanceof NeedsCode ? e.message : `Текстът не беше генериран: ${e instanceof Error ? e.message : e}`);
    } finally {
      setBusyCaption(false);
    }
  };

  const copyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCaptionNote("Копирането не успя: маркирайте текста и го копирайте ръчно.");
    }
  };

  // ---- Saved agencies (clients) and their videos ----
  const loadVideos = async (id: string) => {
    setVideosNote("");
    try {
      const res = await apiFetch(`/api/agencies/${id}/videos`);
      const j = await res.json();
      if (!res.ok) return setVideosNote(j.error || "Видеата не се заредиха.");
      setVideos(j.videos);
    } catch {
      setVideosNote("Видеата не се заредиха.");
    }
  };

  const selectAgency = (a: SavedAgency) => {
    skipSave.current = true; // loading it isn't an edit
    setAgencyId(a.id);
    setAgency(toAgencyState(a));
    setAgencyNote("");
    setVideos([]);
    setJob(null);
    setCaption("");
    try {
      localStorage.setItem("agencyId", a.id);
    } catch {}
    loadVideos(a.id);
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
    setVideos([]);
    setJob(null);
    setCaption("");
    setView("brand");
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

  const words = script.trim() ? script.trim().split(/\s+/).length : 0;
  // Whole video: voice at about 2.1 words a second (measured with ElevenLabs), plus the start and end card.
  const estSec = words ? Math.round(words / 2.1 + 3.7) : 0;

  const render = async () => {
    setError("");
    if (!photos.length) return setError("Добавете поне една снимка.");
    if (!script.trim()) return setError("Генерирайте или напишете текст за видеото.");
    const logo = agency.logoDataUrl ? dataUrlToBlob(agency.logoDataUrl) : null;
    setJob({ id: "", status: "uploading", warnings: [], videoUrl: null });
    try {
      // 1. Create the job; the server returns one signed upload URL per file.
      const res = await api("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: { property: payloadProperty(), agency: payloadAgency(), script, lang, voice },
          photos: photos.map((p) => ({ type: p.blob.type, size: p.blob.size })),
          logo: logo ? { type: logo.type, size: logo.size } : null,
          agencyId,
        }),
      });
      const created = await res.json();
      if (!res.ok) throw new Error(created.error || "Грешка");

      // 2. Upload the photos straight to storage, three at a time.
      const blobs = [...photos.map((p) => p.blob), ...(logo ? [logo] : [])];
      const uploads: { url: string; method: string; headers: Record<string, string> }[] = created.uploads;
      let next = 0;
      const worker = async () => {
        while (next < uploads.length) {
          const i = next++;
          const u = uploads[i];
          const r = await fetch(u.url, { method: u.method, headers: u.headers, body: blobs[i] });
          if (!r.ok) throw new Error(`качването на файл ${i + 1} не успя (${r.status})`);
        }
      };
      await Promise.all([worker(), worker(), worker()]);

      // 3. Start the render, then poll for the result.
      const started = await api(`/api/jobs/${created.id}/start`, { method: "POST" });
      const st = await started.json();
      if (!started.ok) throw new Error(st.error || "Грешка");
      poll(created.id, agencyId);
    } catch (e) {
      setJob(null);
      setError(e instanceof NeedsCode ? e.message : `Видеото не беше създадено: ${e instanceof Error ? e.message : e}`);
    }
  };

  const poll = (id: string, forAgency: string | null = null) => {
    const tick = async () => {
      const res = await apiFetch(`/api/jobs/${id}`);
      if (!res.ok) {
        setJob(null);
        return setError("Задачата не е намерена. Опитайте отново.");
      }
      const j: JobView = await res.json();
      setJob(j);
      if (j.status !== "done" && j.status !== "error") setTimeout(tick, 2000);
      else {
        if (forAgency) loadVideos(forAgency);
        if (accountsOn) loadWorkspace(); // free-plan count
      }
    };
    tick();
  };

  const statusText: Record<JobView["status"], string> = {
    uploading: "Качваме снимките…",
    queued: "Започваме…",
    voice: "Записваме гласа…",
    rendering: "Сглобяваме видеото… (обикновено 20–60 секунди)",
    done: "Готово",
    error: "Грешка",
  };

  const rendering = !!job && job.status !== "done" && job.status !== "error";

  const clientName = agency.name.trim();
  const saved = /Запаз(ено|ваме)/.test(agencyNote);
  const doneVideos = videos.filter((v) => v.status === "done").length;
  const goBrand = () => setView("brand");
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
              setError("");
            }}
          >
            Запази
          </button>
        </div>
      </label>
    </section>
  );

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
          <button type="button" className="primary" onClick={() => setView("create")}>
            Ново видео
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
                <span>Шрифт за цената и името</span>
                <select value={agency.font} onChange={(e) => setAgency({ ...agency, font: e.target.value as BrandFont })}>
                  {(Object.keys(BRAND_FONTS) as BrandFont[]).map((k) => (
                    <option key={k} value={k}>{BRAND_FONTS[k].label}</option>
                  ))}
                </select>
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
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onLogo} style={{ flex: 1, minWidth: 180 }} />
                  {agency.logoDataUrl && <button type="button" className="plain" onClick={() => setAgency({ ...agency, logoDataUrl: null })}>Махни</button>}
                </div>
                <p className="field-hint">PNG с прозрачен фон изглежда най-добре.</p>
              </label>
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
            <div className="card-head"><h2>Краят на видеото</h2></div>
            <BrandPreview agency={agency} />
            <p className="field-hint" style={{ marginTop: 10 }}>Приблизителен изглед. Шрифтът се вижда във видеото.</p>
          </section>
        </div>
      </div>
    </>
  );

  const videosView = (
    <>
      <PageHeader title="Видеа" sub={agencyId ? (multi ? clientName : undefined) : multi ? "Изберете клиент от менюто." : undefined}>
        {agencyId && <button type="button" onClick={() => loadVideos(agencyId)}>Обнови</button>}
        <button type="button" className="primary" onClick={() => setView("create")}>Ново видео</button>
      </PageHeader>
      <div className="layout single" style={{ maxWidth: 1040 }}>
        <div>
          <section className="card flush">
            {videosNote && <div className="banner crit" style={{ margin: 12 }}>{videosNote}</div>}
            {!videosNote && videos.length === 0 && (
              <div className="empty">
                <strong>{agencyId ? "Още няма видеа" : multi ? "Няма избран клиент" : "Първо добавете марката си"}</strong>
                <span>{agencyId ? (multi ? `Тук ще се появят видеата на ${clientName || "агенцията"}.` : "Тук ще се появят вашите видеа.") : multi ? "Видеата се пазят по клиенти." : "Видеата се пазят към марката."}</span>
                {!agencyId && !multi && <button type="button" className="primary" onClick={goBrand}>Добави марката</button>}
                {agencyId && <button type="button" className="primary" onClick={() => setView("create")}>Създай видео</button>}
              </div>
            )}
            {videos.length > 0 && (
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
                      <td className="title-cell" title={v.title}>{v.title || "Без заглавие"}</td>
                      <td className="muted">{new Date(v.createdAt).toLocaleString("bg-BG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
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
                            <a className="btn primary" href={v.download ?? v.play}>Изтегли</a>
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

  const createView = (
    <>
      <PageHeader
        title="Ново видео"
        sub={agencyId && multi ? <>за <strong>{clientName}</strong></> : agencies && multi ? "Изберете клиент от менюто или създайте нов." : undefined}
      >
        <button type="button" className="cta hide-narrow" onClick={render} disabled={rendering}>
          {rendering ? "Създаваме…" : "Създай видео"}
        </button>
      </PageHeader>
      <div className="layout">
        <div>
          {codeCard}
          <section className="card">
            <div className="card-head">
              <h2>Внеси от обява</h2>
              <span className="muted">alo.bg</span>
            </div>
            <form
              className="import-row"
              onSubmit={(e) => {
                e.preventDefault();
                importListing();
              }}
            >
              <input
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
                type="url"
                inputMode="url"
                placeholder="Поставете линк: https://www.alo.bg/…"
                aria-label="Линк към обявата в alo.bg"
                disabled={!!importing}
              />
              <button type="submit" className="primary" disabled={!!importing || !importUrl.trim()}>
                {importing ? "Внасяме…" : "Попълни от обявата"}
              </button>
            </form>
            {(importing || importError || importNotes.length > 0) && (
              <div className="stack" style={{ marginTop: 10 }}>
                {importing && <p className="muted">{importing}</p>}
                {importError && <div className="banner crit">{importError}</div>}
                {importNotes.map((n) => <p key={n} className="muted">{n}</p>)}
              </div>
            )}
            {!importing && !importError && importNotes.length === 0 && (
              <p className="field-hint">Попълваме данните и снимките. Може и ръчно, по-долу.</p>
            )}
          </section>

          <section className="card" id="property">
            <div className="card-head"><h2>Имот</h2></div>
            <div className="grid">
              <label className="full">
                <span>Заглавие</span>
                <input value={property.title} onChange={setP("title")} placeholder="напр. Тристаен апартамент до Морската градина" />
              </label>
              <label>
                <span>Вид имот</span>
                <input list="types" value={property.type} onChange={setP("type")} placeholder="тристаен апартамент" />
                <datalist id="types">{TYPES.map((t) => <option key={t} value={t} />)}</datalist>
              </label>
              <label>
                <span>Цена (EUR)</span>
                <input value={property.priceEur} onChange={setP("priceEur")} inputMode="decimal" placeholder="168000" />
              </label>
              <label>
                <span>Град</span>
                <input value={property.city} onChange={setP("city")} placeholder="Бургас" />
              </label>
              <label>
                <span>Квартал</span>
                <input value={property.neighbourhood} onChange={setP("neighbourhood")} placeholder="Лазур" />
              </label>
              <label>
                <span>Площ (м²)</span>
                <input value={property.sizeM2} onChange={setP("sizeM2")} inputMode="decimal" placeholder="92" />
              </label>
              <label>
                <span>Стаи</span>
                <input value={property.rooms} onChange={setP("rooms")} placeholder="3-стаен" />
              </label>
              <label>
                <span>Етаж</span>
                <input value={property.floor} onChange={setP("floor")} placeholder="4 от 8" />
              </label>
              <label>
                <span>Строителство</span>
                <input list="constr" value={property.construction} onChange={setP("construction")} placeholder="тухла" />
                <datalist id="constr">{CONSTRUCTION.map((t) => <option key={t} value={t} />)}</datalist>
              </label>
              <label className="full">
                <span>Кратко описание</span>
                <textarea value={property.description} onChange={setP("description")} rows={3} />
                <p className="field-hint">Само факти: изложение, тераси, обзавеждане.</p>
              </label>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Снимки <span className="muted">{photos.length} от {MAX_PHOTOS}</span></h2>
              {photos.length > 0 && <button type="button" className="link-btn" onClick={() => fileInput.current?.click()}>Добави още</button>}
            </div>
            <div
              className={`drop${over ? " over" : ""}`}
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("Files")) {
                  e.preventDefault();
                  setOver(true);
                }
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
              }}
            >
              <span className="drop-btn">Изберете снимки</span>
              <span className="muted">или ги пуснете тук. Най-добре 6–10. Първата е корица. Използваме само реалните снимки, без промени.</span>
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            {photos.length > 0 && (
              <div className="thumbs">
                {photos.map((p, i) => (
                  <div
                    key={p.id}
                    className={`thumb${dragId === p.id ? " dragging" : ""}`}
                    draggable
                    onDragStart={() => setDragId(p.id)}
                    onDragEnd={() => setDragId(null)}
                    onDragOver={(e) => dragId && e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      dropOn(p.id);
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt={`Снимка ${i + 1}`} />
                    {i === 0 && <span className="badge">Корица</span>}
                    <span className="num">{i + 1}</span>
                    <div className="tools">
                      <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Наляво">←</button>
                      {i > 0 && <button type="button" onClick={() => makeCover(i)} title="Направи корица" aria-label="Направи корица">★</button>}
                      <button type="button" onClick={() => move(i, 1)} disabled={i === photos.length - 1} aria-label="Надясно">→</button>
                      <button type="button" onClick={() => remove(i)} aria-label="Премахни">✕</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Текст за гласа</h2>
              <button type="button" onClick={genScript} disabled={busyScript}>
                {busyScript ? "Пишем…" : script ? "Нов вариант" : "Генерирай текст"}
              </button>
            </div>
            <div className="row" style={{ marginBottom: 10 }}>
              <div className="seg" role="group" aria-label="Език">
                <button type="button" className={lang === "bg" ? "on" : ""} onClick={() => setLang("bg")}>Български</button>
                <button type="button" className={lang === "en" ? "on" : ""} onClick={() => setLang("en")}>English</button>
              </div>
              <div className="seg" role="group" aria-label="Глас">
                {(["female", "male"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    className={voice === g ? "on" : ""}
                    onClick={() => {
                      setVoice(g);
                      try {
                        localStorage.setItem("voice", g);
                      } catch {}
                    }}
                  >
                    {g === "female" ? "Женски глас" : "Мъжки глас"}
                  </button>
                ))}
              </div>
            </div>
            <textarea value={script} onChange={(e) => setScript(e.target.value)} rows={5} placeholder="Генерирайте текст от данните за имота или напишете свой." aria-label="Текст за гласа" />
            <div className="row between" style={{ marginTop: 8 }}>
              <span className={estSec > 30 ? "warn" : "muted"}>
                {words} думи, видео около {estSec} сек.{estSec > 30 ? " Дълго е: alo.bg приема видео до 30 сек. Съкратете до около 52 думи." : ""}
              </span>
              {scriptNote && <span className="muted">{scriptNote}</span>}
            </div>
          </section>
        </div>

        <div className="side-col">
          <section className="card">
            <div className="card-head">
              <h2>{multi ? "Клиент" : "Марка"}</h2>
              <button type="button" className="link-btn" onClick={goBrand}>{clientName ? "Редактирай" : "Добави"}</button>
            </div>
            {clientName ? (
              <div className="client-sum">
                <span className="client-mark" style={{ background: agency.brandColor }}>
                  {agency.logoDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={agency.logoDataUrl} alt="" />
                  ) : null}
                </span>
                <div style={{ minWidth: 0 }}>
                  <strong>{clientName}</strong>
                  <span className="muted">{[agency.phone, BRAND_FONTS[agency.font].label].filter(Boolean).join(" · ")}</span>
                </div>
              </div>
            ) : (
              <p className="muted">Добавете името, телефона и цветовете{multi ? " на агенцията" : ""}. Излизат в края на видеото.</p>
            )}
            {!agencyId && agencies && clientName && <p className="field-hint" style={{ marginTop: 8 }}>{multi ? "Не е запазена като клиент." : "Марката не е запазена."}</p>}
          </section>

          <section className="card" id="video">
            <div className="card-head"><h2>Видео</h2><span className="muted">9:16, 1080×1920</span></div>
            <div className="stack">
              {ws?.usage && (
                <div className={`banner${ws.usage.used >= ws.usage.limit ? " warn" : ""}`}>
                  <span className="usage">
                    Безплатен план: {Math.min(ws.usage.used, ws.usage.limit)} от {ws.usage.limit} видеа. Повторно създаване на същия имот е безплатно.
                  </span>
                </div>
              )}
              {!rendering && job?.status !== "done" && (
                <p className="muted">
                  {photos.length} снимки, {words ? `около ${estSec} сек.` : "без текст още"}
                </p>
              )}
              <button type="button" className="cta big" onClick={render} disabled={rendering}>
                {rendering ? "Създаваме…" : job?.status === "done" ? "Създай отново" : "Създай видео"}
              </button>
              {error && <div className="banner crit">{error}</div>}
              {rendering && (
                <>
                  <div className="progress"><div /></div>
                  <p className="muted">{statusText[job!.status]}</p>
                </>
              )}
              {job?.status === "error" && <div className="banner crit">Видеото не беше създадено: {job.error}</div>}
              {job?.status === "done" && job.videoUrl && (
                <div className="result stack">
                  <video className="result-video" src={job.videoUrl} controls playsInline />
                  <p className="ok">Готово: {job.durationSec?.toFixed(0)} сек.</p>
                  {job.warnings.map((w) => <div key={w} className="banner warn">{w}</div>)}
                  <a className="btn primary big" href={job.downloadUrl ?? job.videoUrl}>Изтегли MP4</a>
                </div>
              )}
            </div>
          </section>

          {job?.status === "done" && job.videoUrl && (
            <>
              <section className="card caption">
                <div className="card-head">
                  <h2>Текст за публикуване</h2>
                  {caption && <button type="button" className="link-btn" onClick={genCaption} disabled={busyCaption}>{busyCaption ? "Пишем…" : "Нов вариант"}</button>}
                </div>
                <p className="muted" style={{ marginBottom: 8 }}>Facebook, Instagram, TikTok</p>
                {caption ? (
                  <>
                    <textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={10} aria-label="Текст за публикуване" />
                    <button type="button" className="primary" style={{ marginTop: 8, width: "100%" }} onClick={copyCaption}>{copied ? "Копирано" : "Копирай"}</button>
                  </>
                ) : (
                  <button type="button" onClick={genCaption} disabled={busyCaption} style={{ width: "100%" }}>
                    {busyCaption ? "Пишем…" : "Генерирай текст с хаштагове"}
                  </button>
                )}
                {captionNote && <p className="muted" style={{ marginTop: 8 }}>{captionNote}</p>}
              </section>
              <section className="card howto">
                <div className="card-head"><h2>Как да го добавите към обявата</h2></div>
                <ol>
                  <li><strong>alo.bg:</strong> редактирайте обявата и качете файла като видео (до 30 сек.), или го качете в YouTube и поставете линка – показва се в галерията със снимки.</li>
                  <li><strong>imot.bg:</strong> добавете видеото към обявата. imot.bg избира най-добрите обяви с видео и ги публикува в своите Facebook, TikTok, Instagram и YouTube.</li>
                  <li><strong>Reels / TikTok / Stories:</strong> форматът е вертикален и е готов за качване.</li>
                </ol>
              </section>
            </>
          )}
        </div>
      </div>
    </>
  );

  if (!ready) return <div className="adm-wait" aria-busy="true" />;

  return (
    <AdminShell
      app={APP}
      active={view}
      onNav={(k) => {
        if (k === "team") location.href = "/app/team";
        else {
          setView(k);
          window.scrollTo(0, 0);
        }
      }}
      ws={ws}
      onSwitchWorkspace={switchWorkspace}
      onSignOut={signOut}
      clients={agencies}
      multi={multi}
      clientId={agencyId}
      onClient={(id) => {
        if (id === null) return newAgency();
        const a = agencies?.find((x) => x.id === id);
        if (a) selectAgency(a);
      }}
      videoCount={doneVideos}
    >
      {view === "brand" ? brandView : view === "videos" ? videosView : createView}
    </AdminShell>
  );
}

/** A rough picture of the video's end card in the agency's colours. */
function BrandPreview({ agency }: { agency: AgencyState }) {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const on = (bg: string) => (/^#[0-9a-f]{6}$/i.test(bg) && lum(bg) > 0.45 ? "#14201b" : "#fff");
  const accent = agency.accentColor;
  return (
    <div className="preview-card" style={{ background: agency.brandColor, color: on(agency.brandColor) }}>
      {agency.logoDataUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={agency.logoDataUrl} alt="" />
      )}
      <div className="preview-name">{agency.name.trim() || "Име на агенцията"}</div>
      {accent && <div className="preview-rule" style={{ background: accent }} />}
      <div className="preview-phone">{agency.phone.trim() || "0888 123 456"}</div>
      <div className="preview-band" style={{ background: accent || "rgba(0,0,0,0.25)", color: accent ? on(accent) : "#fff" }}>168 000 € · 92 м²</div>
    </div>
  );
}
