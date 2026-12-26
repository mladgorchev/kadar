"use client";

import { LimitBox } from "./LimitBox";
import type { BillingView } from "./Plan";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { bestCover, checkPhoto, type PhotoCheck } from "@/lib/photo-check";
import type { TargetState } from "./Assistant";
import { PageHeader } from "@/components/AdminShell";
import { BannerCard, renderBanner } from "./BannerCard";
import type { PlannedStep } from "@/lib/assistant";
import { CarouselCard } from "./CarouselCard";
import { Lightbox } from "@/components/Lightbox";
import { PhotoCompare } from "./PhotoCompare";
import { AloCard } from "./AloCard";
import { ALO_REGIONS, FURNITURE, regionOf } from "@/lib/alo";
import { PageCard } from "./PageCard";
import { PLATFORM_NAME, PublishCard, type Media, type PostView, type Product, type PublishState } from "./PublishCard";
import { BANNER_TABS, CHANNEL_TABS, ChannelText, isChannel, History, NEXT, StatusMenu, TABS, VideoGet, type Channel, type Network, type Tab } from "./PropertyLife";
import { bannerFileName, type BannerKind } from "@/lib/banner";
import { VideoPreview } from "./controls";
import { BRAND_FONTS } from "@/lib/fonts";
import { formatPrice } from "@/lib/format";
import { apiFetch } from "@/lib/client-auth";
import {
  agencyPayload,
  CONSTRUCTION,
  dataUrlToBlob,
  emptyProperty,
  fmtDate,
  fromForm,
  json,
  MAX_PROPERTY_PHOTOS,
  MAX_VIDEO_PHOTOS,
  NeedsCode,
  prepareImage,
  putJson,
  statusText,
  nameOf,
  STATUS_LABEL,
  titleOf,
  toForm,
  TYPES,
  uploadPhotos,
  type AgencyState,
  type Api,
  type JobView,
  type Lang,
  type PropertyForm,
  type SavedAgency,
  type VideoItem,
  type Voice,
  atLimit,
  onCredit,
  usageLine,
  type PlanUsage,
  type LogEntry,
  type PropertyStatus,
  type TeamPerson,
  withAgent,
} from "./shared";

/** The banner that goes with each status, chosen first on the Банери tab. */
const BANNER_FOR: Record<PropertyStatus, BannerKind> = { active: "new", reduced: "reduced", reserved: "reserved", sold: "sold", rented: "rented" };
const STATUSES = Object.keys(BANNER_FOR) as PropertyStatus[];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lifeOf(d: any): { status: PropertyStatus; oldPrice: number | null; log: LogEntry[] } {
  return { status: STATUSES.includes(d?.status) ? d.status : "active", oldPrice: typeof d?.oldPrice === "number" ? d.oldPrice : null, log: Array.isArray(d?.log) ? d.log : [] };
}

function fromUrl(key: string): string | null {
  return typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(key);
}
function tabFromUrl(): Tab {
  const t = fromUrl("t");
  return TABS.some((x) => x.key === t) ? (t as Tab) : "photos";
}
function channelFromUrl(): Channel | null {
  const c = fromUrl("c");
  return isChannel(c) ? c : null;
}
type TextKind = "facebook" | "instagram" | "tiktok" | "portal";
import { askToNotify, propertyLabel, watchJob } from "./JobWatcher";

interface Photo {
  name: string;
  url: string | null;
  /** The original, when this photo was improved. */
  original?: string | null;
}

/** Properties opened in this visit, so going back to one shows it at once (then it refreshes). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const opened = new Map<string, any>();

interface Loaded {
  agencyId: string | null;
  /** City and quarter as saved: fixed once the property has a video. */
  place: { city: string; neighbourhood: string };
  sourceUrl: string | null;
  photosRemovedAt: string | null;
  createdAt: string;
  /** Номер на имота, e.g. "МИ-1001"; null until migration 0008. */
  ref: string | null;
  /** A banner or carousel has counted the property toward the plan. */
  marked: boolean;
  /** The team member handling the property, or "". */
  agentId: string;
}

export function PropertyPage(props: {
  id: string;
  api: Api;
  agencies: SavedAgency[] | null;
  multi: boolean;
  /** The branding a video of this property uses: its client's, or the current one. */
  brandFor: (agencyId: string | null) => AgencyState;
  usage: PlanUsage | null;
  plan: string;
  billing?: BillingView;
  /** The plan shows the agent's own name and phone (Агент, Агенция, trial). */
  agentContact: boolean;
  onBought: () => void;
  /** Opens „Социални мрежи“, where the agency's accounts are connected. */
  onSocial?: () => void;
  notes: string[];
  onPlan: () => void;
  onBack: () => void;
  onChanged: () => void; // list and usage need reloading
  onOpenBrand: (agencyId: string | null) => void;
  /** „Помощник“: this page hands over the runner for its steps, and its name, while it's open. */
  onAssistant?: (t: { id: string; label: string; state?: TargetState; run: (s: PlannedStep, all: PlannedStep[]) => Promise<string> } | null, id?: string) => void;
}) {
  const { id, api } = props;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState<PropertyForm>(emptyProperty);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [script, setScript] = useState("");
  const [lang, setLang] = useState<Lang>("bg");
  const [voice, setVoice] = useState<Voice>("female");
  const [saveNote, setSaveNote] = useState("");
  const [photoBusy, setPhotoBusy] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [over, setOver] = useState(false);
  const [dragName, setDragName] = useState<string | null>(null);
  const [scriptNote, setScriptNote] = useState("");
  const [busyScript, setBusyScript] = useState(false);
  const [job, setJob] = useState<JobView | null>(null);
  const [error, setError] = useState("");
  const [videos, setVideos] = useState<VideoItem[]>([]);
  // A text for each channel, written the first time it's opened and saved with the property.
  const [texts, setTexts] = useState<Partial<Record<TextKind, string>>>({});
  const setText = (k: TextKind, v: string) => setTexts((t) => ({ ...t, [k]: v }));
  const fileInput = useRef<HTMLInputElement>(null);
  const skipSave = useRef(true);
  const alive = useRef(true);
  const [tab, setTab] = useState<Tab>(tabFromUrl);
  // Status, the price before a cut, and the history: kept by the server, changed only through their own requests.
  const [life, setLife] = useState(lifeOf({}));

  /** Open a tab, keeping it in the address so a reload or the back button stays there. */
  // Inside „Публикуване“; null until chosen: then the video when there is none yet, else Facebook.
  const [channelPick, setChannel] = useState<Channel | null>(channelFromUrl);
  // The status just chosen, so the header can offer what to make for it.
  const [next, setNext] = useState<PropertyStatus | null>(null);
  // A photo open full screen (Снимки), by its place in the list.
  const [viewing, setViewing] = useState<number | null>(null);
  // Improved photos → their originals (server-kept), and the progress of „Подобри снимките“.
  const [originals, setOriginals] = useState<Record<string, string>>({});
  // The before/after view (index of the photo) and how many photos were improved while it was open.
  const [comparing, setComparing] = useState<number | null>(null);
  const savedInCompare = useRef(0);
  // „Помощник“ waits here until the agent closes the view, so the next steps use the photos they kept.
  const compareClosed = useRef<((saved: number) => void) | null>(null);
  // „Публикуване“: the network picked under each product, and what the banner and carousel cards can post.
  const [network, setNetwork] = useState<Network>("facebook");
  const [bannerMedia, setBannerMedia] = useState<Media>({ ready: false });
  const [carouselMedia, setCarouselMedia] = useState<Media>({ ready: false });
  // A banner or carousel downloaded, shared or published counts the property toward the plan, like a video.
  // The server decides (same photo rules as videos); asked once per visit.
  const claimed = useRef(false);
  const claim = useCallback(async () => {
    if (claimed.current) return;
    const res = await api(`/api/properties/${id}/count`, json({}));
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "Не успяхме да проверим плана. Опитайте отново.");
    claimed.current = true;
    setLoaded((l) => (l ? { ...l, marked: true } : l));
    props.onChanged();
  }, [api, id, props]);
  // Publishing: the workspace's connected accounts and this property's posts with their numbers.
  const [pub, setPub] = useState<PublishState | null>(null);
  const [posts, setPosts] = useState<PostView[]>([]);
  const loadPosts = useCallback(() => {
    api(`/api/properties/${id}/publish`)
      .then((r) => r.json())
      .then((j) => setPosts(j.posts ?? []))
      .catch(() => {});
  }, [api, id]);
  useEffect(() => {
    if (tab !== "promo" || pub) return;
    api("/api/publish")
      .then((r) => r.json())
      .then((j: PublishState) => {
        setPub(j);
        if (j.on && j.allowed) loadPosts();
      })
      .catch(() => setPub({ on: false, allowed: false, accounts: [] }));
  }, [tab, pub, api, loadPosts]);
  // Posts still going out: check again shortly.
  useEffect(() => {
    if (!posts.some((x) => ["publishing", "pending"].includes(x.status) || (x.status === "published" && !x.url))) return;
    const t = setTimeout(loadPosts, 20000);
    return () => clearTimeout(t);
  }, [posts, loadPosts]);
  const go = (t: Tab, c?: Channel) => {
    setTab(t);
    if (c) setChannel(c);
    const u = new URL(window.location.href);
    if (t === "photos") u.searchParams.delete("t");
    else u.searchParams.set("t", t);
    if (t === "promo" && c) u.searchParams.set("c", c);
    if (t !== "promo") u.searchParams.delete("c");
    window.history.replaceState(window.history.state, "", u);
    window.scrollTo({ top: 0 });
  };

  /** The server's copy of the property after a status change or an event: its life, and the price a cut set. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const took = (p: any) => {
    setLife(lifeOf(p.data));
    const c = opened.get(id);
    if (c) c.property.data = { ...c.property.data, status: p.data.status, oldPrice: p.data.oldPrice, log: p.data.log, priceEur: p.data.priceEur };
  };

  // The property's number: given automatically, changed here if the agency has its own.
  const [refInput, setRefInput] = useState("");
  const [refNote, setRefNote] = useState("");
  const saveRef = async () => {
    const ref = refInput.replace(/\s+/g, " ").trim();
    if (!loaded || ref === (loaded.ref ?? "")) return;
    if (!ref) {
      setRefInput(loaded.ref ?? "");
      return;
    }
    setRefNote("Запазваме…");
    try {
      const res = await api(`/api/properties/${id}`, putJson({ ref }));
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Не беше запазено.");
      setLoaded((l) => (l ? { ...l, ref: j.property.ref ?? ref } : l));
      setRefNote("Запазено.");
      props.onChanged();
    } catch (e) {
      setRefNote((e as Error).message);
    }
  };

  const changeStatus = async (status: PropertyStatus, price?: number): Promise<string | null> => {
    try {
      const res = await api(`/api/properties/${id}`, putJson({ status: { status, price } }));
      const j = await res.json();
      if (!res.ok) return j.error || "Не беше запазено.";
      took(j.property);
      setNext(status);
      if (status === "reduced" && typeof j.property.data.priceEur === "number") setForm((f) => ({ ...f, priceEur: String(j.property.data.priceEur) }));
      props.onChanged();
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Не беше запазено.";
    }
  };

  /** A line in the history: a banner or carousel downloaded, a text copied, the page published or hidden. */
  const logEvent = (kind: LogEntry["kind"], text: string) => {
    api(`/api/properties/${id}`, putJson({ event: { kind, text } }))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.property && took(j.property))
      .catch(() => {});
  };

  /** Load the property. With `onlyFiles`, refresh just its photos and videos, so edits in progress are kept. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const show = useCallback((j: any, onlyFiles: boolean) => {
    const p = j.property;
    setPhotos(j.photos);
    setVideos(j.videos);
    setOriginals(p.data.originals && typeof p.data.originals === "object" ? p.data.originals : {});
    const place = { city: p.data.city ?? "", neighbourhood: p.data.neighbourhood ?? "" };
    setLife(lifeOf(p.data));
    if (onlyFiles) return setLoaded((l) => (l ? { ...l, agencyId: p.agencyId, photosRemovedAt: p.photosRemovedAt, place } : l));
    skipSave.current = true;
    setForm(toForm(p.data));
    setScript(p.data.script || "");
    setLang(p.data.lang === "en" ? "en" : "bg");
    setVoice(p.data.voice === "male" ? "male" : "female");
    setTexts(p.data.texts && typeof p.data.texts === "object" ? p.data.texts : {});
    setLoaded({ agencyId: p.agencyId, place, sourceUrl: p.sourceUrl, photosRemovedAt: p.photosRemovedAt, createdAt: p.createdAt, ref: p.ref ?? null, marked: Array.isArray(p.data.counted) && p.data.counted.length > 0, agentId: typeof p.data.agentId === "string" ? p.data.agentId : "" });
    setRefInput(p.ref ?? "");
  }, []);

  const load = useCallback(
    async (onlyFiles = false) => {
      try {
        const res = await api(`/api/properties/${id}`);
        const j = await res.json();
        if (!res.ok) return setLoadError(j.error || "Имотът не се зареди.");
        opened.set(id, j);
        if (alive.current) show(j, onlyFiles);
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : String(e));
      }
    },
    [api, id, show],
  );

  useEffect(() => {
    alive.current = true;
    // Seen before in this visit: show it at once, then refresh its photos and videos (their links expire).
    const seen = opened.get(id);
    if (seen) {
      show(seen, false);
      load(true);
    } else load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  // Details and voice text are saved a moment after the last change.
  useEffect(() => {
    if (!loaded) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    setSaveNote("Запазваме…");
    const t = setTimeout(async () => {
      try {
        const res = await api(`/api/properties/${id}`, putJson({ data: { ...fromForm(form), script, lang, voice, texts } }));
        setSaveNote(res.ok ? "Запазено" : (await res.json()).error || "Не беше запазено.");
        if (res.ok) {
          const c = opened.get(id);
          if (c) c.property.data = { ...c.property.data, ...fromForm(form), script, lang, voice, texts };
          props.onChanged();
        }
      } catch (e) {
        setSaveNote(e instanceof Error ? e.message : "Не беше запазено.");
      }
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, script, lang, voice, texts]);

  const setF = (k: keyof PropertyForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // ---- Photos ----
  const savePhotoOrder = async (names: string[]) => {
    setPhotoError("");
    const res = await api(`/api/properties/${id}`, putJson({ photos: names }));
    if (!res.ok) setPhotoError((await res.json()).error || "Промяната не беше запазена.");
    props.onChanged();
  };
  const reorder = (next: Photo[]) => {
    setPhotos(next);
    savePhotoOrder(next.map((p) => p.name));
  };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= photos.length) return;
    const next = [...photos];
    [next[i], next[j]] = [next[j], next[i]];
    reorder(next);
  };
  const makeCover = (i: number) => reorder([photos[i], ...photos.filter((_, k) => k !== i)]);

  // ---- Photo check: dark and blurry photos, and a better cover (measured in the browser) ----
  const [checks, setChecks] = useState<Record<string, PhotoCheck | null>>({});
  const [coverSkip, setCoverSkip] = useState<string | null>(null);
  const photoKey = photos.map((p) => `${p.name}:${p.url ? 1 : 0}`).join("|");
  useEffect(() => {
    let off = false;
    (async () => {
      for (const p of photos) {
        if (off) return;
        if (!p.url || p.name in checks) continue;
        const c = await checkPhoto(p.name, p.url);
        if (!off) setChecks((x) => ({ ...x, [p.name]: c }));
      }
    })();
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoKey]);
  const checked = photos.length > 0 && photos.every((p) => !p.url || p.name in checks);
  const darkOnes = photos.map((p, i) => (checks[p.name]?.dark && !originals[p.name] ? i : -1)).filter((i) => i >= 0);
  const blurryOnes = photos.map((p, i) => (checks[p.name]?.blurry ? i : -1)).filter((i) => i >= 0);
  const coverIdx = checked ? bestCover(photos.map((p) => checks[p.name] ?? null)) : -1;
  const coverTip = coverIdx > 0 && photos[coverIdx].name !== coverSkip ? coverIdx : -1;
  const removePhoto = (i: number) => {
    if (!confirm("Да изтрием ли снимката от имота?")) return;
    reorder(photos.filter((_, k) => k !== i));
  };
  const dropOn = (target: string) => {
    if (!dragName || dragName === target) return;
    const next = [...photos];
    const from = next.findIndex((p) => p.name === dragName);
    const to = next.findIndex((p) => p.name === target);
    const [m] = next.splice(from, 1);
    next.splice(to, 0, m);
    reorder(next);
  };

  const addFiles = async (files: FileList | File[]) => {
    setPhotoError("");
    const list = Array.from(files).filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    const room = MAX_PROPERTY_PHOTOS - photos.length;
    if (room <= 0) return setPhotoError(`Най-много ${MAX_PROPERTY_PHOTOS} снимки на имот.`);
    const blobs: Blob[] = [];
    setPhotoBusy("Подготвяме снимките…");
    for (const f of list.slice(0, room)) {
      try {
        blobs.push(await prepareImage(f));
      } catch {
        setPhotoError(`Снимката „${f.name}“ не може да се отвори. Опитайте с JPEG или PNG.`);
      }
    }
    try {
      setPhotoBusy(`Качваме… 0 от ${blobs.length}`);
      await uploadPhotos(
        api,
        id,
        blobs,
        photos.map((p) => p.name),
        (n) => setPhotoBusy(`Качваме… ${n} от ${blobs.length}`),
      );
      if (list.length > room) setPhotoError(`Най-много ${MAX_PROPERTY_PHOTOS} снимки: добавени са първите ${room}.`);
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : String(e));
    } finally {
      setPhotoBusy("");
      await load(true);
      props.onChanged();
    }
  };

  // ---- „Подобри“, one photo at a time with before and after (PhotoCompare.tsx, lib/enhance.ts); originals are kept ----
  /** Save an improved version (made in the browser) in place of the photo. */
  const saveImproved = async (name: string, blob: Blob) => {
    const res = await api(`/api/properties/${id}/photos`, json({ files: [{ type: "image/jpeg", size: blob.size }], replace: true }));
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || "Снимката не беше качена.");
    const u = j.uploads[0] as { name: string; url: string; method: string; headers: Record<string, string> };
    const up = await fetch(u.url, { method: u.method, headers: u.headers, body: blob });
    if (!up.ok) throw new Error("Снимката не беше качена. Опитайте отново.");
    const saved = await api(`/api/properties/${id}`, putJson({ replacePhoto: { from: name, to: u.name } }));
    if (!saved.ok) throw new Error((await saved.json().catch(() => ({}))).error || "Снимката не беше запазена.");
    savedInCompare.current++;
    await load(true);
  };
  const restore = async (name: string) => {
    const res = await api(`/api/properties/${id}`, putJson({ restorePhoto: name }));
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Оригиналът не беше върнат.");
    await load(true);
  };
  const openCompare = (i: number) => {
    savedInCompare.current = 0;
    setComparing(i);
  };
  const closeCompare = useCallback(() => {
    const n = savedInCompare.current;
    savedInCompare.current = 0;
    setComparing(null);
    if (n) logEvent("photos", n === 1 ? "Подобрена 1 снимка" : `Подобрени ${n} снимки`);
    compareClosed.current?.(n);
    compareClosed.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const improved = photos.filter((p) => originals[p.name]).length;

  // ---- Client ----
  const setClient = async (agencyId: string) => {
    const res = await api(`/api/properties/${id}`, putJson({ agencyId: agencyId || null }));
    if (res.ok) {
      setLoaded((l) => (l ? { ...l, agencyId: agencyId || null } : l));
      const c = opened.get(id);
      if (c) c.property.agencyId = agencyId || null;
      props.onChanged();
    }
  };

  // ---- The agent on the property ----
  const [team, setTeam] = useState<TeamPerson[]>([]);
  useEffect(() => {
    api("/api/workspace/members")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && Array.isArray(j.members) && setTeam(j.members))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [agentNote, setAgentNote] = useState("");
  const setAgent = async (agentId: string) => {
    setAgentNote("");
    const res = await api(`/api/properties/${id}`, putJson({ agentId }));
    if (res.ok) setLoaded((l) => (l ? { ...l, agentId } : l));
    else setAgentNote((await res.json().catch(() => null))?.error || "Не успяхме да запазим агента.");
  };
  const agent = team.find((m) => m.userId === loaded?.agentId) ?? null;

  // ---- Voice text, video, post text ----
  // With „телефон на агента“ in the brand, the agent's name and phone take the office's place everywhere below.
  const brand = withAgent(props.brandFor(loaded?.agencyId ?? null), props.agentContact ? agent : null);
  const words = script.trim() ? script.trim().split(/\s+/).length : 0;
  const estSec = words ? Math.round(words / 2.1 + 3.7) : 0;
  const rendering = !!job && job.status !== "done" && job.status !== "error";

  const genScript = async () => {
    setBusyScript(true);
    setScriptNote("");
    setError("");
    try {
      const res = await api("/api/script", json({ property: fromForm(form), agency: agencyPayload(brand), lang }));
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

  const poll = (jobId: string) => {
    const tick = async () => {
      if (!alive.current) return;
      const res = await apiFetch(`/api/jobs/${jobId}`);
      if (!res.ok) {
        setJob(null);
        return setError("Задачата не е намерена. Опитайте отново.");
      }
      const j: JobView = await res.json();
      setJob(j);
      if (j.status !== "done" && j.status !== "error") setTimeout(tick, 2000);
      else {
        load(true);
        props.onChanged();
      }
    };
    tick();
  };

  const makeVideo = async () => {
    setError("");
    if (!photos.length) return setError("Добавете поне една снимка.");
    if (!script.trim()) return setError("Генерирайте или напишете текст за гласа.");
    if (photos.length > MAX_VIDEO_PHOTOS)
      return setError(`Видеото използва до ${MAX_VIDEO_PHOTOS} снимки. Махнете някои или ги подредете: първите ${MAX_VIDEO_PHOTOS} влизат във видеото.`);
    try {
      await startVideo(script, form);
    } catch (e) {
      setError(e instanceof NeedsCode ? e.message : `Видеото не беше създадено: ${e instanceof Error ? e.message : e}`);
    }
  };

  /** Save the details, start the video job and watch it; returns the job's id. Throws on any problem. */
  const startVideo = async (text: string, f: PropertyForm): Promise<string> => {
    const logo = brand.logoDataUrl ? dataUrlToBlob(brand.logoDataUrl) : null;
    askToNotify();
    setJob({ id: "", status: "uploading", warnings: [], videoUrl: null });
    try {
      // The video is made from the saved details: save the latest edits first.
      const saved = await api(`/api/properties/${id}`, putJson({ data: { ...fromForm(f), script: text, lang, voice, texts } }));
      if (!saved.ok) throw new Error((await saved.json()).error || "данните не бяха запазени");
      const res = await api(
        "/api/jobs",
        json({ propertyId: id, data: { agency: agencyPayload(brand), script: text, lang, voice }, logo: logo ? { type: logo.type, size: logo.size } : null }),
      );
      const created = await res.json();
      if (!res.ok) {
        if (res.status === 402) props.onChanged(); // the usage shown was out of date
        throw new Error(created.error || "Грешка");
      }
      for (const u of created.uploads as { url: string; method: string; headers: Record<string, string> }[]) {
        const r = await fetch(u.url, { method: u.method, headers: u.headers, body: logo });
        if (!r.ok) throw new Error(`логото не беше качено (${r.status})`);
      }
      const started = await api(`/api/jobs/${created.id}/start`, { method: "POST" });
      const st = await started.json();
      if (!started.ok) throw new Error(st.error || "Грешка");
      watchJob({ id: created.id, propertyId: id, label: propertyLabel(f) });
      poll(created.id);
      return created.id as string;
    } catch (e) {
      setJob(null);
      throw e;
    }
  };

  // ---- „Кажете какво да направя“: one step of the assistant's plan, with the same calls the buttons use ----
  const formRef = useRef(form);
  formRef.current = form;
  const scriptRef = useRef(script);
  scriptRef.current = script;
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const lifeRef = useRef(life);
  lifeRef.current = life;
  // Within one run: the video job it started, and the price before a cut it made.
  const assist = useRef<{ jobId: string | null; oldPrice: number | null; f: PropertyForm | null }>({ jobId: null, oldPrice: null, f: null });
  const toNum = (v: string) => {
    const n = Number(v.replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const caption = async (platform: string): Promise<string> => {
    const f = assist.current.f ?? formRef.current;
    const res = await api("/api/caption", json({ property: fromForm(f), agency: agencyPayload(brand), lang, kind: platform }));
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Текстът не беше написан.");
    return data.caption as string;
  };
  const uploadImages = async (blobs: Blob[]): Promise<string[]> => {
    const t = await api(`/api/properties/${id}/media`, json({ count: blobs.length }));
    const tj = await t.json();
    if (!t.ok) throw new Error(tj.error || "Изображенията не бяха качени.");
    const targets: { name: string; url: string; method: string; headers: Record<string, string> }[] = tj.targets;
    const ok = await Promise.all(targets.map((u, i) => fetch(u.url, { method: u.method, headers: u.headers, body: blobs[i] }).then((r) => r.ok).catch(() => false)));
    if (ok.includes(false)) throw new Error("Изображенията не бяха качени. Опитайте отново.");
    return targets.map((u) => u.name);
  };
  const waitForVideo = async (jobId: string) => {
    const until = Date.now() + 20 * 60e3;
    while (Date.now() < until) {
      const r = await apiFetch(`/api/jobs/${jobId}`);
      if (!r.ok) throw new Error("Видеото не е намерено.");
      const j: JobView = await r.json();
      if (j.status === "done") return;
      if (j.status === "error") throw new Error("Видеото не се получи, затова не е публикувано.");
      await new Promise((ok) => setTimeout(ok, 4000));
    }
    throw new Error("Видеото се прави твърде дълго. Публикувайте го от „Видео“, когато е готово.");
  };
  const bannerFor = (kind: BannerKind, s: { oldPrice?: number | null; newPrice?: number | null; date?: string | null; from?: string | null; to?: string | null }) => {
    const f = assist.current.f ?? formRef.current;
    return renderBanner({
      form: f,
      photos: photosRef.current,
      brand,
      tag: props.usage?.free === true,
      kind,
      oldPrice: s.oldPrice ?? (kind === "reduced" ? (assist.current.oldPrice ?? lifeRef.current.oldPrice) : null),
      newPrice: s.newPrice ?? toNum(f.priceEur),
      date: s.date,
      from: s.from,
      to: s.to,
    });
  };
  const runStep = async (s: PlannedStep, all: PlannedStep[]): Promise<string> => {
    if (s === all[0]) assist.current = { jobId: null, oldPrice: null, f: null };
    switch (s.do) {
      case "status": {
        const before = toNum((assist.current.f ?? formRef.current).priceEur);
        const err = await changeStatus(s.status, s.price ?? undefined);
        if (err) throw new Error(err);
        if (s.status === "reduced" && s.price) {
          assist.current.oldPrice = before;
          assist.current.f = { ...(assist.current.f ?? formRef.current), priceEur: String(s.price) };
        }
        return "";
      }
      case "photos": {
        // Each photo is improved by hand, seeing it before and after: open the view at the first one not yet improved.
        const first = photos.findIndex((p) => p.url && !originals[p.name]);
        if (first < 0) return "Снимките вече са подобрени.";
        go("photos");
        const closed = new Promise<number>((ok) => (compareClosed.current = ok));
        openCompare(first);
        const n = await closed;
        await new Promise((ok) => setTimeout(ok, 50)); // let the page take the new photos before the next step
        return n ? (n === 1 ? "Подобрена 1 снимка." : `Подобрени ${n} снимки.`) : "Снимките останаха както са.";
      }
      case "video": {
        if (!photos.length) throw new Error("Добавете поне една снимка.");
        if (photos.length > MAX_VIDEO_PHOTOS) throw new Error(`Видеото използва до ${MAX_VIDEO_PHOTOS} снимки: махнете някои в „Снимки“.`);
        const f = assist.current.f ?? formRef.current;
        let text = scriptRef.current.trim();
        if (!text) {
          const res = await api("/api/script", json({ property: fromForm(f), agency: agencyPayload(brand), lang }));
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Текстът за гласа не беше написан.");
          text = data.script;
          setScript(text);
        }
        assist.current.jobId = await startVideo(text, f);
        return "Видеото се прави: 2–3 минути. Ще го видите в „Видео“.";
      }
      case "banner": {
        const b = await bannerFor(s.kind, s);
        await claim();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b.blob);
        a.download = bannerFileName(s.kind, (assist.current.f ?? formRef.current).title.trim() || titleOf(assist.current.f ?? formRef.current));
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        logEvent("banner", `${b.label}, от помощника`);
        return "Изтеглен.";
      }
      case "text": {
        const note = await writeText(s.channel);
        if (note.startsWith("Текстът не беше")) throw new Error(note);
        return note || "Готово: виждате го в „Публикуване“.";
      }
      case "publish": {
        let body: Record<string, unknown>;
        if (s.what === "video") {
          if (assist.current.jobId) await waitForVideo(assist.current.jobId);
          else if (!videos.length) throw new Error("Още няма видео: добавете стъпка „видео“.");
          body = { platform: s.platform, kind: "video", text: await caption(s.platform), at: s.at ?? null };
        } else {
          const b = await bannerFor(s.bannerKind ?? "new", {});
          await claim();
          const media = await uploadImages([b.blob]);
          body = { platform: s.platform, kind: "banner", media, text: b.caption, at: s.at ?? null };
        }
        const res = await api(`/api/properties/${id}/publish`, json(body));
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || "Не беше публикувано.");
        loadPosts();
        return s.at ? "Насрочено." : "Изпратено. След минута-две ще се появи там.";
      }
      case "cannot":
        return "";
    }
  };

  /** Write the text for a channel; returns a note to show (empty when all went well). */
  const writeText = async (kind: TextKind): Promise<string> => {
    try {
      const res = await api("/api/caption", json({ property: fromForm(form), agency: agencyPayload(brand), lang, kind }));
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Грешка");
      setText(kind, data.caption);
      return data.note || "";
    } catch (e) {
      return `Текстът не беше написан: ${e instanceof Error ? e.message : e}`;
    }
  };

  const deleteProperty = async () => {
    if (!confirm(`Да изтрием ли „${nameOf(form)}“ и снимките му? Видеата остават в „Видеа“.`)) return;
    const res = await api(`/api/properties/${id}`, { method: "DELETE" });
    if (res.ok) {
      opened.delete(id);
      props.onChanged();
      props.onBack();
    } else setError((await res.json()).error || "Имотът не беше изтрит.");
  };

  // Hand the runner to „Помощник“ (the latest runStep through a ref) and the property's name for the panel.
  const runRef = useRef(runStep);
  runRef.current = runStep;
  const assistLabel = [loaded?.ref ? `№ ${loaded.ref}` : "", form.title.trim() || titleOf({ ...form })].filter(Boolean).join(" · ") || "имота";
  const onAssistant = props.onAssistant;
  const doneCount = videos.filter((v) => v.status === "done").length;
  const videoPosted = posts.some((p) => (p.kind ?? "video") === "video" && !p.removedAt && (p.status === "published" || p.status === "scheduled"));
  const priceNow = Number(form.priceEur) || null;
  const assistState = useMemo(
    () => ({ status: life.status, price: priceNow, oldPrice: life.oldPrice, photos: photos.length, videos: doneCount, videoPosted }),
    [life.status, priceNow, life.oldPrice, photos.length, doneCount, videoPosted],
  );
  useEffect(() => {
    if (!onAssistant || !loaded) return;
    onAssistant({ id, label: assistLabel, state: assistState, run: (s, all) => runRef.current(s, all) });
  }, [onAssistant, id, assistLabel, loaded, assistState]);
  useEffect(() => () => onAssistant?.(null, id), [onAssistant, id]);

  if (loadError) {
    return (
      <>
        <PageHeader title="Имот">
          <button type="button" onClick={props.onBack}>
            Към имотите
          </button>
        </PageHeader>
        <div className="layout single">
          <div>
            <div className="banner crit">{loadError}</div>
          </div>
        </div>
      </>
    );
  }
  if (!loaded)
    return (
      <p className="muted" style={{ maxWidth: 1040, margin: "0 auto" }}>
        Зареждаме имота…
      </p>
    );

  const client = loaded.agencyId ? (props.agencies?.find((a) => a.id === loaded.agencyId) ?? null) : null;
  const doneVideos = videos.filter((v) => v.status === "done");
  // A property with a video already counts toward the plan; more videos of it are always free.
  const counted = videos.some((v) => v.status !== "error") || loaded.marked;
  const blocked = !counted && atLimit(props.usage);
  const place = [form.neighbourhood, form.city].filter(Boolean).join(", ");
  const lockCity = counted && !!loaded.place.city.trim();
  const lockQuarter = counted && !!loaded.place.neighbourhood.trim();
  const lockNote = "Не се сменя, след като имотът има видео. За друг имот създайте нов имот.";

  const latest = doneVideos.length ? [...doneVideos].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] : null;
  const channel: Channel = channelPick ?? "video";
  const bannerTab = BANNER_TABS.find((b) => b.key === channel) ?? null;

  /** Under each product: the network, its text, „Публикувай“ with that product's posts, and anything extra (share). */
  const postTo = (product: Product, media: Media, extra?: (n: Network) => React.ReactNode) => {
    const nets: Network[] = product === "video" ? ["facebook", "instagram", "tiktok"] : ["facebook", "instagram"];
    const n = nets.includes(network) ? network : "facebook";
    // A banner brings its own text; with publishing off there's nothing more to show under it.
    if (product === "banner" && !pub?.on) return null;
    const textName: Record<Network, string> = { facebook: "пост за Facebook", instagram: "пост за Instagram", tiktok: "текст за TikTok" };
    return (
      <section className="post-to stack-l" aria-label="Къде публикувате">
        <div className="post-to-head">
          <h2>Къде публикувате</h2>
          <div className="seg" role="group" aria-label="Мрежа">
            {nets.map((x) => (
              <button key={x} type="button" className={n === x ? "on" : ""} aria-pressed={n === x} onClick={() => setNetwork(x)}>
                {PLATFORM_NAME[x]}
              </button>
            ))}
          </div>
        </div>
        {product !== "banner" && (
        <ChannelText
          key={n}
          kind={n}
          value={texts[n] ?? ""}
          priceEur={form.priceEur}
          canWrite={canWrite}
          onChange={(v) => setText(n, v)}
          write={() => writeText(n)}
          onCopied={() => logEvent("text", `${textName[n]}, копиран`)}
        />
        )}
        <PublishCard
          product={product}
          platform={n}
          api={api}
          propertyId={id}
          state={pub}
          posts={posts}
          text={texts[n] ?? ""}
          media={media}
          onSocial={() => props.onSocial?.()}
          onPublished={() => {
            loadPosts();
            load(true);
          }}
          onPlan={props.onPlan}
        />
        {extra?.(n)}
      </section>
    );
  };
  const canWrite = !!(form.type.trim() || form.title.trim());
  // File names from the title, in Latin letters: never the address.
  const fileBase = bannerFileName("new", form.title.trim() || titleOf(form)).replace(/^nova-oferta-?/, "").replace(/\.jpg$/, "") || "imot";
  const facts = [form.priceEur ? formatPrice(Number(form.priceEur.replace(/\s/g, "").replace(",", "."))) : "", form.sizeM2 ? `${form.sizeM2} м²` : "", place]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <div className="prop-head">
        <div className="ph-top">
          <button type="button" className="icon-round" onClick={props.onBack} aria-label="Назад към имотите" title="Към имотите">
            <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 4.5 6.5 10l5.5 5.5" />
            </svg>
          </button>
          <div className="ph-title">
            <h1>{nameOf(form)}</h1>
            <span className="muted">{[loaded.ref ? `№ ${loaded.ref}` : "", form.address.trim() ? titleOf(form) : "", place].filter(Boolean).join(" · ")}</span>
          </div>
          <StatusMenu status={life.status} priceEur={form.priceEur} onChange={changeStatus} />
          <div className="ph-actions">
            {saveNote && <span className={/Запаз(ено|ваме)/.test(saveNote) ? "muted save-note" : "err"}>{saveNote}</span>}
            {loaded.sourceUrl && (
              <a className="btn hide-narrow" href={loaded.sourceUrl} target="_blank" rel="noopener noreferrer">
                Обявата ↗
              </a>
            )}
            <button type="button" className="cta" onClick={() => go("promo", "video")}>
              Ново видео
            </button>
          </div>
        </div>
        {next && (
          <div className="ph-next">
            <span>
              <strong>{STATUS_LABEL[next]}.</strong> Подгответе:
            </span>
            {NEXT[next].map((n) => (
              <button key={n.label} type="button" className="chip-btn" onClick={() => go(n.tab, n.channel)}>
                {n.label}
              </button>
            ))}
            <button type="button" className="link-btn ph-close" onClick={() => setNext(null)} aria-label="Затвори">
              ✕
            </button>
          </div>
        )}
        <nav className="ptabs" role="tablist" aria-label="Части на имота">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? "on" : ""} onClick={() => go(t.key)}>
              {t.label}
              {t.key === "photos" && <span className="tab-count">{photos.length}</span>}
            </button>
          ))}
        </nav>
      </div>

      {props.notes.length > 0 && (
        <div className="layout single">
          <div>
            <div className="banner ok">
              <div className="stack" style={{ gap: 4 }}>
                {props.notes.map((n) => (
                  <span key={n}>{n}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "photos" && (
        <div className="layout single">
          <div>
            <section
              className={`photo-strip${over ? " over" : ""}`}
              aria-label="Снимки"
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("Files")) {
                  e.preventDefault();
                  setOver(true);
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
              }}
              onDrop={(e) => {
                if (!e.dataTransfer.files.length) return;
                e.preventDefault();
                setOver(false);
                addFiles(e.dataTransfer.files);
              }}
            >
              {loaded.photosRemovedAt && photos.length === 0 && (
                <div className="banner warn" style={{ marginBottom: 10 }}>
                  Снимките бяха изтрити автоматично на {new Date(loaded.photosRemovedAt).toLocaleDateString("bg-BG")}, 90 дни след последната промяна. Добавете
                  ги отново за ново видео.
                </div>
              )}
              {photos.some((p) => p.url) && (
                <div className="enhance-bar">
                  <button type="button" onClick={() => openCompare(Math.max(0, photos.findIndex((p) => p.url && !originals[p.name])))} disabled={!!photoBusy}>
                    ✦ {improved === photos.length ? "Преди и след" : "Подобри снимките"}
                  </button>
                  <span className="field-hint">
                    {improved
                      ? `Подобрени ${improved} от ${photos.length}. Всяка снимка поотделно: вижте я преди и след и решете дали да я запазите.`
                      : "Всяка снимка поотделно: светлина, цветове и острота, преди и след. Нищо не се добавя и не се маха; оригиналите се пазят."}
                  </span>
                </div>
              )}
              {checked && (darkOnes.length > 0 || blurryOnes.length > 0 || coverTip > 0) && (
                <div className="photo-check">
                  {darkOnes.length > 0 && (
                    <p>
                      <strong>{darkOnes.length === 1 ? `Снимка ${darkOnes[0] + 1} е тъмна.` : `${darkOnes.length} снимки са тъмни (${darkOnes.map((i) => i + 1).join(", ")}).`}</strong>{" "}
                      Подобряването {darkOnes.length === 1 ? "я" : "ги"} изсветлява, без да добавя нищо.{" "}
                      <button type="button" className="link-btn" onClick={() => openCompare(darkOnes[0])} disabled={!!photoBusy}>
                        Подобри {darkOnes.length === 1 ? "я" : "ги"}
                      </button>
                    </p>
                  )}
                  {blurryOnes.length > 0 && (
                    <p>
                      <strong>{blurryOnes.length === 1 ? `Снимка ${blurryOnes[0] + 1} е неясна.` : `${blurryOnes.length} снимки са неясни (${blurryOnes.map((i) => i + 1).join(", ")}).`}</strong>{" "}
                      На телефон изглежда размазана: по-добре я заменете с друга или я махнете.
                    </p>
                  )}
                  {coverTip > 0 && (
                    <p>
                      <strong>Предложение за корица: снимка {coverTip + 1}.</strong> По-светла и по-ясна е, а корицата е първото, което се вижда във
                      видеото, банерите и страницата.{" "}
                      <button type="button" className="link-btn" onClick={() => makeCover(coverTip)}>
                        Сложи я за корица
                      </button>{" "}
                      <button type="button" className="link-btn muted" onClick={() => setCoverSkip(photos[coverTip].name)}>
                        Не, благодаря
                      </button>
                    </p>
                  )}
                </div>
              )}
              <div className="thumbs">
                {photos.map((p, i) => (
                  <div
                    key={p.name}
                    className={`thumb${dragName === p.name ? " dragging" : ""}${i >= MAX_VIDEO_PHOTOS ? " extra" : ""}`}
                    draggable
                    onDragStart={() => setDragName(p.name)}
                    onDragEnd={() => setDragName(null)}
                    onDragOver={(e) => dragName && e.preventDefault()}
                    onDrop={(e) => {
                      if (!dragName) return;
                      e.preventDefault();
                      e.stopPropagation();
                      dropOn(p.name);
                    }}
                  >
                    {p.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.url} alt={`Снимка ${i + 1}`} draggable={false} onClick={() => setViewing(i)} style={{ cursor: "zoom-in" }} />
                    ) : (
                      <div className="thumb-missing">Липсва</div>
                    )}
                    {i === 0 && <span className="badge">Корица</span>}
                    {originals[p.name] && <span className="badge enh" title="Подобрена: светлина, цветове и острота">✦</span>}
                    {(checks[p.name]?.dark && !originals[p.name]) || checks[p.name]?.blurry ? (
                      <span className="badge qc" title={checks[p.name]?.blurry ? "Неясна: на телефон изглежда размазана" : "Тъмна: подобряването ще я изсветли"}>
                        {checks[p.name]?.blurry ? "Неясна" : "Тъмна"}
                      </span>
                    ) : i === coverTip ? (
                      <span className="badge tip" title="Предложение за корица">★ Корица?</span>
                    ) : null}
                    <span className="num">{i + 1}</span>
                    <div className="tools">
                      <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Наляво">
                        ←
                      </button>
                      {i > 0 && (
                        <button type="button" onClick={() => makeCover(i)} title="Направи корица" aria-label="Направи корица">
                          ★
                        </button>
                      )}
                      <button type="button" onClick={() => move(i, 1)} disabled={i === photos.length - 1} aria-label="Надясно">
                        →
                      </button>
                      {p.url && (
                        <button
                          type="button"
                          onClick={() => openCompare(i)}
                          title={originals[p.name] ? "Преди и след" : "Подобри снимката"}
                          aria-label={originals[p.name] ? "Преди и след" : "Подобри снимката"}
                        >
                          ✦
                        </button>
                      )}
                      <button type="button" onClick={() => removePhoto(i)} aria-label="Изтрий">
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
                {photos.length < MAX_PROPERTY_PHOTOS && (
                  <button
                    type="button"
                    className={`add-tile${photos.length === 0 ? " wide" : ""}`}
                    onClick={() => fileInput.current?.click()}
                    disabled={!!photoBusy}
                    aria-label="Добави снимки"
                  >
                    {photoBusy ? (
                      <span className="muted">{photoBusy}</span>
                    ) : (
                      <>
                        <svg
                          viewBox="0 0 20 20"
                          width="22"
                          height="22"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          aria-hidden="true"
                        >
                          <path d="M10 4.5v11M4.5 10h11" />
                        </svg>
                        {photos.length === 0 && <span>Добавете снимки или ги пуснете тук</span>}
                      </>
                    )}
                  </button>
                )}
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
              {photoError && (
                <div className="banner crit" style={{ marginTop: 10 }}>
                  {photoError}
                </div>
              )}
              <p className="field-hint">
                {photos.length} от {MAX_PROPERTY_PHOTOS} снимки. Първата е корица; видеото използва първите {MAX_VIDEO_PHOTOS}. Само реалните снимки:
                „Подобри“ оправя светлината и цветовете, без да добавя или маха нещо. Пазят се 90 дни след последната промяна.
              </p>
            </section>
          </div>
        </div>
      )}

      {tab === "details" && (
        <div className="layout single">
          <div>
            <label className="title-field">
              <span>Заглавие</span>
              <input value={form.title} onChange={setF("title")} placeholder="напр. Тристаен апартамент до Морската градина" />
              {facts && <span className="title-facts">{facts}</span>}
            </label>

            <section className="card" id="property">
              <div className="card-head">
                <h2>Данни за имота</h2>
              </div>
              <div className="grid">
                <label>
                  <span>Сделка</span>
                  <select value={form.deal || "sale"} onChange={setF("deal")}>
                    <option value="sale">Продажба</option>
                    <option value="rent">Наем</option>
                  </select>
                </label>
                <label>
                  <span>Вид имот</span>
                  <input list="types" value={form.type} onChange={setF("type")} placeholder="тристаен апартамент" />
                  <datalist id="types">
                    {TYPES.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </label>
                <label>
                  <span>Цена (EUR)</span>
                  <input value={form.priceEur} onChange={setF("priceEur")} inputMode="decimal" placeholder="168000" />
                </label>
                <label>
                  <span>Град</span>
                  <input value={form.city} onChange={setF("city")} placeholder="Бургас" disabled={lockCity} title={lockCity ? lockNote : undefined} />
                </label>
                <label>
                  <span>Област</span>
                  <select value={form.region || regionOf({ region: "", city: form.city })} onChange={setF("region")}>
                    <option value="">Изберете…</option>
                    {ALO_REGIONS.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Квартал</span>
                  <input
                    value={form.neighbourhood}
                    onChange={setF("neighbourhood")}
                    placeholder="Лазур"
                    disabled={lockQuarter}
                    title={lockQuarter ? lockNote : undefined}
                  />
                </label>
                <label>
                  <span>Площ (м²)</span>
                  <input value={form.sizeM2} onChange={setF("sizeM2")} inputMode="decimal" placeholder="92" />
                </label>
                <label>
                  <span>Стаи</span>
                  <input value={form.rooms} onChange={setF("rooms")} placeholder="3-стаен" />
                </label>
                <label>
                  <span>Етаж</span>
                  <input value={form.floor} onChange={setF("floor")} placeholder="4 от 8" />
                </label>
                <label>
                  <span>Строителство</span>
                  <input list="constr" value={form.construction} onChange={setF("construction")} placeholder="тухла" />
                  <datalist id="constr">
                    {CONSTRUCTION.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </label>
                <label>
                  <span>Година на строителство</span>
                  <input value={form.built} onChange={setF("built")} inputMode="numeric" maxLength={4} placeholder="2019" />
                </label>
                <label>
                  <span>Обзавеждане</span>
                  <select value={form.furniture} onChange={setF("furniture")}>
                    <option value="">Не е посочено</option>
                    {FURNITURE.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </label>
                {/къща|вила/i.test(`${form.type} ${form.title}`) && (
                  <label>
                    <span>Двор (м²)</span>
                    <input value={form.yard} onChange={setF("yard")} inputMode="numeric" placeholder="450" />
                  </label>
                )}
                {loaded.ref !== null && (
                  <label>
                    <span>Номер на имота</span>
                    <input
                      value={refInput}
                      maxLength={30}
                      onChange={(e) => {
                        setRefInput(e.target.value);
                        setRefNote("");
                      }}
                      onBlur={saveRef}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          (e.target as HTMLInputElement).blur();
                        }
                      }}
                      autoComplete="off"
                    />
                    <p className={refNote && !/Запаз/.test(refNote) ? "err" : "field-hint"}>{refNote || "Даден автоматично. Сменете го, ако агенцията има свой номер."}</p>
                  </label>
                )}
                {team.length > 1 && (
                  <label>
                    <span>Агент по имота</span>
                    <select value={loaded?.agentId ?? ""} onChange={(e) => setAgent(e.target.value)}>
                      <option value="">Не е избран</option>
                      {team.map((m) => (
                        <option key={m.userId} value={m.userId}>{m.name || m.email}</option>
                      ))}
                    </select>
                    <p className={agentNote ? "err" : "field-hint"}>
                      {agentNote ||
                        (agent && !agent.phone.trim()
                          ? "Няма телефон в профила си: излиза телефонът на офиса."
                          : props.brandFor(loaded?.agencyId ?? null).style.contact === "agent"
                            ? "Във видеото, банерите и карусела излизат неговите име и телефон."
                            : "За екипа. Телефонът на агента вместо на офиса се включва в Марка.")}
                    </p>
                  </label>
                )}
                <label className="full">
                  <span>Адрес (само за Вас)</span>
                  <input value={form.address} onChange={setF("address")} placeholder="ул. Шипка 12, вх. Б" autoComplete="off" />
                  <p className="field-hint">Така имотът се показва в списъка. Не излиза във видеото, банерите, текстовете и страницата на имота.</p>
                </label>
                <label className="full">
                  <span>Кратко описание</span>
                  <textarea value={form.description} onChange={setF("description")} rows={3} />
                  <p className="field-hint">Само факти: изложение, тераси, обзавеждане.</p>
                </label>
              </div>
              {(lockCity || lockQuarter) && (
                <p className="field-hint">Градът и кварталът не се сменят, след като имотът има видео. За друг имот създайте нов имот.</p>
              )}
            </section>

            <div className="row end">
              <button type="button" className="critical-soft" onClick={deleteProperty}>
                Изтрий имота
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === "promo" && (
        <div className="promo">
          <nav className="promo-nav" aria-label="Къде рекламирате">
            {CHANNEL_TABS.map((c) => (
              <div key={c.key} className="promo-nav-group">
                <button type="button" className={channel === c.key ? "on" : ""} aria-current={channel === c.key ? "page" : undefined} onClick={() => go("promo", c.key)}>
                  <span>{c.label}</span>
                  <small>{c.key === "video" && doneVideos.length ? `${doneVideos.length} ${doneVideos.length === 1 ? "видео" : "видеа"}` : c.hint}</small>
                </button>
                {c.key === "video" && (
                  <>
                    <p className="promo-nav-head">Банери</p>
                    {BANNER_TABS.map((b) => (
                      <button
                        key={b.key}
                        type="button"
                        className={`sub${channel === b.key ? " on" : ""}`}
                        aria-current={channel === b.key ? "page" : undefined}
                        onClick={() => go("promo", b.key)}
                      >
                        <span>{b.label}</span>
                        {BANNER_FOR[life.status] === b.kind && life.status !== "active" && <small>за статуса</small>}
                      </button>
                    ))}
                  </>
                )}
              </div>
            ))}
          </nav>
          <div className="promo-body">
            {channel === "video" && (
              <div className="stack-l">
              <div className="layout">
                <div>
                  <section className="card">
                    <div className="card-head">
                      <h2>Текст за гласа</h2>
                      <button type="button" onClick={genScript} disabled={busyScript}>
                        {busyScript ? "Пишем…" : script ? "Нов вариант" : "Генерирай текст"}
                      </button>
                    </div>
                    <div className="row" style={{ marginBottom: 10 }}>
                      <div className="seg" role="group" aria-label="Език">
                        <button type="button" className={lang === "bg" ? "on" : ""} onClick={() => setLang("bg")}>
                          Български
                        </button>
                        <button type="button" className={lang === "en" ? "on" : ""} onClick={() => setLang("en")}>
                          English
                        </button>
                      </div>
                      <div className="seg" role="group" aria-label="Глас">
                        <button type="button" className={voice === "female" ? "on" : ""} onClick={() => setVoice("female")}>
                          Женски глас
                        </button>
                        <button type="button" className={voice === "male" ? "on" : ""} onClick={() => setVoice("male")}>
                          Мъжки глас
                        </button>
                      </div>
                    </div>
                    <textarea
                      value={script}
                      onChange={(e) => setScript(e.target.value)}
                      rows={5}
                      placeholder="Генерирайте текст от данните за имота или напишете свой."
                      aria-label="Текст за гласа"
                    />
                    <div className="row between" style={{ marginTop: 8 }}>
                      <span className={estSec > 30 ? "warn" : "muted"}>
                        {words} думи, видео около {estSec} сек.{estSec > 30 ? " Дълго е: alo.bg приема видео до 30 сек. Съкратете до около 52 думи." : ""}
                      </span>
                      {scriptNote && <span className="muted">{scriptNote}</span>}
                    </div>
                  </section>

                  <section className="card flush" id="videos">
                    <div className="card-head" style={{ paddingBottom: 12 }}>
                      <h2>
                        Видеа <span className="muted">{doneVideos.length}</span>
                      </h2>
                    </div>
                    {videos.length === 0 ? (
                      <p className="muted" style={{ padding: "0 16px 16px" }}>
                        Още няма видеа за този имот.
                      </p>
                    ) : (
                      <table className="index">
                        <thead>
                          <tr>
                            <th>Създадено</th>
                            <th>Глас</th>
                            <th>Дължина</th>
                            <th>Статус</th>
                            <th>
                              <span className="sr-only">Действия</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {videos.map((v) => (
                            <tr key={v.id}>
                              <td>{fmtDate(v.createdAt)}</td>
                              <td className="hide-sm muted">
                                {v.lang === "en" ? "English" : "Български"}, {v.voice === "male" ? "мъжки" : "женски"}
                              </td>
                              <td className="hide-sm">{v.durationSec ? `${Math.round(v.durationSec)} сек.` : "–"}</td>
                              <td>
                                {v.status === "done" ? (
                                  <span className="badge-tone ok dot">Готово</span>
                                ) : v.status === "error" ? (
                                  <span className="badge-tone crit dot" title={v.error ?? ""}>
                                    Неуспешно
                                  </span>
                                ) : (
                                  <span className="badge-tone info dot">Създава се</span>
                                )}
                              </td>
                              <td className="actions">
                                {v.status === "done" && v.play && (
                                  <div className="row">
                                    <a className="btn" href={v.play} target="_blank" rel="noopener noreferrer">
                                      Гледай
                                    </a>
                                    <a className="btn primary" href={v.download ?? v.play} title="Вертикално 9:16: Reels, Stories, TikTok">
                                      Изтегли 9:16
                                    </a>
                                    {v.feed && (
                                      <a className="btn" href={v.feed} title="4:5 за публикация във Facebook и Instagram">
                                        Изтегли 4:5
                                      </a>
                                    )}
                                    {v.listing && (
                                      <a className="btn" href={v.listing} title="Квадратно, без телефон, сайт и надписи: условията на alo.bg не позволяват контакти и рекламни надписи във видеото на обявата">
                                        За alo.bg
                                      </a>
                                    )}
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
                <div className="side-col">
                  <section className="card">
                    <div className="card-head">
                      <h2>{props.multi ? "Клиент" : "Марка"}</h2>
                      <button type="button" className="link-btn" onClick={() => props.onOpenBrand(loaded.agencyId)}>
                        {brand.name.trim() ? "Редактирай" : "Добави"}
                      </button>
                    </div>
                    {props.multi && props.agencies && props.agencies.length > 0 && (
                      <select value={loaded.agencyId ?? ""} onChange={(e) => setClient(e.target.value)} aria-label="Клиент" style={{ marginBottom: 10 }}>
                        <option value="">Без клиент (текущата марка)</option>
                        {props.agencies.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {brand.name.trim() ? (
                      <div className="client-sum">
                        <span className="client-mark" style={{ background: brand.brandColor }}>
                          {brand.logoDataUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={brand.logoDataUrl} alt="" />
                          ) : null}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <strong>{brand.name}</strong>
                          <span className="muted">{[brand.phone, BRAND_FONTS[brand.font].label].filter(Boolean).join(" · ")}</span>
                        </div>
                      </div>
                    ) : (
                      <p className="muted">Добавете името, телефона и цветовете. Излизат в края на видеото.</p>
                    )}
                    {props.multi && !client && loaded.agencyId === null && props.agencies && props.agencies.length > 0 && (
                      <p className="field-hint" style={{ marginTop: 8 }}>
                        Изберете клиент, за да е видеото с неговата марка.
                      </p>
                    )}
                  </section>

                  <section className="card" id="video">
                    <div className="card-head">
                      <h2>Ново видео</h2>
                      <span className="muted">9:16, 1080×1920</span>
                    </div>
                    <div className="stack">
                      {props.usage &&
                        (counted ? (
                          <p className="field-hint">Още видеа за този имот са безплатни, докато снимките са същите. {usageLine(props.usage)}.</p>
                        ) : blocked ? (
                          <LimitBox usage={props.usage} plan={props.plan} billing={props.billing} onPlan={props.onPlan} onBought={props.onBought} />
                        ) : onCredit(props.usage) ? (
                          <p className="field-hint">
                            Имотите по плана за месеца са използвани: видеото ще използва 1 от купените имоти (остават {props.usage.credits}). Още видеа за
                            същия имот после са безплатни.
                          </p>
                        ) : (
                          <p className="field-hint">{usageLine(props.usage)}. Още видеа за същия имот са безплатни, докато снимките са същите.</p>
                        ))}
                      {!rendering && job?.status !== "done" && (
                        <VideoPreview api={api} agency={brand} agencyId={loaded.agencyId} propertyId={id} property={fromForm(form)} lang={lang} compact />
                      )}
                      {!rendering && job?.status !== "done" && (
                        <p className="muted">
                          {Math.min(photos.length, MAX_VIDEO_PHOTOS)} снимки, {words ? `около ${estSec} сек.` : "без текст още"}
                        </p>
                      )}
                      <button type="button" className="cta big" onClick={makeVideo} disabled={rendering || blocked}>
                        {rendering ? "Създаваме…" : job?.status === "done" ? "Създай още едно" : "Създай видео"}
                      </button>
                      {error && <div className="banner crit">{error}</div>}
                      {rendering && (
                        <>
                          <div className="progress">
                            <div />
                          </div>
                          <p className="muted">{statusText[job!.status]}</p>
                          <p className="field-hint">Можете да продължите с друг имот: ще Ви кажем, когато видеото е готово.</p>
                        </>
                      )}
                      {job?.status === "error" && <div className="banner crit">Видеото не беше създадено: {job.error}</div>}
                      {job?.status === "done" && job.videoUrl && (
                        <div className="result stack">
                          <video className="result-video" src={job.videoUrl} controls playsInline />
                          <p className="ok">Готово: {job.durationSec?.toFixed(0)} сек.</p>
                          {job.warnings.map((w) => (
                            <div key={w} className="banner warn">
                              {w}
                            </div>
                          ))}
                          <a className="btn primary big" href={job.downloadUrl ?? job.videoUrl}>
                            Изтегли 9:16 (Reels, Stories, TikTok)
                          </a>
                          {job.feedUrl && (
                            <a className="btn big" href={job.feedUrl}>
                              Изтегли 4:5 (публикация във Facebook, Instagram)
                            </a>
                          )}
                          {job.listingUrl && (
                            <a className="btn big" href={job.listingUrl} title="Квадратно, без телефон, сайт и надписи: условията на alo.bg не позволяват контакти и рекламни надписи във видеото на обявата">
                              Изтегли за alo.bg (без контакти и надписи)
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </section>

                </div>
              </div>
              {postTo("video", { ready: !!latest, why: "Направете видео за имота, за да го публикувате." }, (n) => (
                <VideoGet
                  channel={n}
                  text={texts[n] ?? ""}
                  fileName={`${fileBase}-${n === "facebook" ? "4x5" : n === "instagram" ? "reel" : "tiktok"}.mp4`}
                  onShared={() => logEvent("share", `видео в ${PLATFORM_NAME[n]}`)}
                  video={latest}
                  format={n === "facebook" ? "feed" : "story"}
                  label={n === "facebook" ? "Видео 4:5 за публикация" : n === "instagram" ? "Reel" : "Видео за TikTok"}
                  onMake={() => go("promo", "video")}
                />
              ))}
              </div>
            )}
            {bannerTab && (
              <div className="stack-l">
                <BannerCard
                  key={bannerTab.kind}
                  form={form}
                  photos={photos}
                  brand={brand}
                  claim={claim}
                  tag={props.usage?.free === true}
                  fixedKind={bannerTab.kind}
                  initialOldPrice={life.oldPrice}
                  initialFormat="post"
                  onMade={(t) => logEvent("banner", t)}
                  onMedia={setBannerMedia}
                />
                {postTo("banner", bannerMedia)}
              </div>
            )}
            {channel === "carousel" && (
              <div className="stack-l">
                <CarouselCard
                  shareText={texts[network === "tiktok" ? "facebook" : network] ?? ""}
                  form={form}
                  photos={photos}
                  brand={brand}
                  claim={claim}
                  tag={props.usage?.free === true}
                  onMade={(t) => logEvent("carousel", t)}
                  onMedia={setCarouselMedia}
                />
                {postTo("carousel", carouselMedia)}
              </div>
            )}
            {channel === "portals" && (
              <div className="stack-l">
                <AloCard api={api} propertyId={id} onPlan={props.onPlan} onBrand={() => props.onOpenBrand(null)} onDetails={() => go("details")} />
                <ChannelText key="portal" kind="portal" value={texts.portal ?? ""} priceEur={form.priceEur} canWrite={canWrite} onChange={(v) => setText("portal", v)} write={() => writeText("portal")} onCopied={() => logEvent("text", "обява за сайт, копиран")} />
                <VideoGet channel="portals" text={texts.portal ?? ""} fileName={`${fileBase}-obyava.mp4`} onShared={() => logEvent("share", "видео в сайт за обяви")} video={latest} format="listing" label="Видео към обявата" onMake={() => go("promo", "video")} />
                {doneVideos.length > 0 && (
                  <details className="card howto">
                    <summary>Как да го добавите към обявата</summary>
                    <ol>
                      <li>
                        <strong>alo.bg:</strong> редактирайте обявата и качете файла като видео (до 30 сек.), или го качете в YouTube и поставете линка – показва се
                        в галерията със снимки. Това видео е без телефон, сайт и надписи: условията на alo.bg не ги позволяват във видеото, контактите са в полетата на обявата.
                      </li>
                      <li>
                        <strong>imot.bg:</strong> добавете видеото към обявата. imot.bg избира най-добрите обяви с видео и ги публикува в своите Facebook, TikTok,
                        Instagram и YouTube.
                      </li>
                      <li>
                        <strong>Reels / TikTok / Stories:</strong> форматът е вертикален и е готов за качване.
                      </li>
                    </ol>
                  </details>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {comparing !== null && photos.length > 0 && (
        <PhotoCompare photos={photos} start={comparing} onSave={saveImproved} onRestore={restore} onClose={closeCompare} />
      )}
      {viewing !== null && (
        <Lightbox
          images={photos.filter((p) => p.url).map((p) => ({ src: p.url!, alt: `Снимка ${photos.indexOf(p) + 1}` }))}
          start={photos.filter((p) => p.url).indexOf(photos[viewing])}
          onClose={() => setViewing(null)}
        />
      )}
      {tab === "page" && (
        <div className="layout single">
          <div>
            <PageCard id={id} api={api} hasPhotos={photos.length > 0} hasVideo={doneVideos.length > 0} onEvent={(t) => logEvent("page", t)} />
          </div>
        </div>
      )}
      {tab === "history" && (
        <div className="layout single">
          <div>
            <History log={life.log} videos={videos} createdAt={loaded.createdAt ?? null} />
          </div>
        </div>
      )}
    </>
  );
}
