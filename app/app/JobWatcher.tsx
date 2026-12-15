"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/client-auth";

/**
 * Tells the agent when a video is ready, wherever they are in the app: a card in the corner of the
 * screen with a link to the property, "✓" in the tab title while the tab is in the background, and a
 * browser notification if they allowed it (asked once, when they start their first video).
 *
 * Videos being made are kept in localStorage, so the watch survives moving between pages and reloading.
 * It only runs while the app is open in a tab: a browser that's closed gets nothing.
 */
const KEY = "ogledom-watch";
const EVENT = "ogledom-watch";
const POLL_MS = 3000;
const GIVE_UP_MS = 30 * 60 * 1000;

interface Watched {
  id: string;
  propertyId: string;
  label: string;
  since: number;
}

interface Toast {
  id: string;
  propertyId: string;
  label: string;
  ok: boolean;
  error?: string;
}

function read(): Watched[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(list) ? list.filter((w) => w && typeof w.id === "string" && Date.now() - w.since < GIVE_UP_MS) : [];
  } catch {
    return [];
  }
}

function write(list: Watched[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
}

/** Start watching a video that's being made. */
export function watchJob(job: { id: string; propertyId: string; label: string }) {
  write([...read().filter((w) => w.id !== job.id), { ...job, since: Date.now() }]);
  window.dispatchEvent(new Event(EVENT));
}

/** Ask once for browser notifications. Call it from a click, or the browser ignores the request. */
export function askToNotify() {
  if (typeof Notification === "undefined" || Notification.permission !== "default") return;
  Notification.requestPermission().catch(() => {});
}

/** A short name for a property in the card and the notification. */
export function propertyLabel(p: { title: string; type: string; neighbourhood: string; city: string }): string {
  if (p.title.trim()) return p.title.trim();
  const where = [p.neighbourhood, p.city].map((s) => s.trim()).filter(Boolean).join(", ");
  const what = p.type.trim();
  return [what && what[0].toUpperCase() + what.slice(1), where].filter(Boolean).join(", ") || "Имотът";
}

export function JobWatcher(props: {
  /** The property open on screen: its own page already shows the result, so no card for it. */
  currentPropertyId: string | null;
  onOpen: (propertyId: string) => void;
  /** A video finished: the list, the videos and the usage need reloading. */
  onFinished: () => void;
}) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const latest = useRef(props);
  latest.current = props;
  const baseTitle = useRef<string | null>(null);

  const markTitle = useCallback(() => {
    if (!document.hidden) return;
    if (baseTitle.current === null) baseTitle.current = document.title;
    document.title = `✓ Видеото е готово – ${baseTitle.current}`;
  }, []);

  useEffect(() => {
    const back = () => {
      if (!document.hidden && baseTitle.current !== null) {
        document.title = baseTitle.current;
        baseTitle.current = null;
      }
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;

    const finish = (w: Watched, ok: boolean, error?: string) => {
      write(read().filter((x) => x.id !== w.id));
      const { currentPropertyId, onFinished, onOpen } = latest.current;
      onFinished();
      const onScreen = currentPropertyId === w.propertyId && !document.hidden;
      if (!onScreen) setToasts((t) => [...t.filter((x) => x.id !== w.id), { id: w.id, propertyId: w.propertyId, label: w.label, ok, error }]);
      if (document.hidden) {
        if (ok) markTitle();
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          try {
            const n = new Notification(ok ? "Видеото е готово" : "Видеото не беше създадено", {
              body: w.label,
              icon: "/icon-192.png",
              tag: w.id, // one per video, even with the app open in two tabs
            });
            n.onclick = () => {
              window.focus();
              onOpen(w.propertyId);
              setToasts((t) => t.filter((x) => x.id !== w.id));
              n.close();
            };
          } catch {}
        }
      }
    };

    const tick = async () => {
      timer = null;
      const list = read();
      write(list); // drops the ones we gave up on
      await Promise.all(
        list.map(async (w) => {
          try {
            const res = await apiFetch(`/api/jobs/${w.id}`);
            if (res.status === 404) return write(read().filter((x) => x.id !== w.id));
            if (!res.ok) return;
            const j = (await res.json()) as { status: string; error: string | null };
            if (j.status === "done") finish(w, true);
            else if (j.status === "error") finish(w, false, j.error ?? undefined);
          } catch {}
        }),
      );
      if (!stopped && read().length) timer = setTimeout(tick, POLL_MS);
    };

    const kick = () => {
      if (!timer && !stopped) timer = setTimeout(tick, 500);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) kick();
    };
    kick();
    window.addEventListener(EVENT, kick);
    window.addEventListener("storage", onStorage);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener(EVENT, kick);
      window.removeEventListener("storage", onStorage);
    };
  }, [markTitle]);

  if (!toasts.length) return null;
  const close = (id: string) => setToasts((t) => t.filter((x) => x.id !== id));
  return (
    <div className="job-toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`job-toast${t.ok ? "" : " bad"}`} role="status">
          <span className="job-toast-icon" aria-hidden="true">{t.ok ? "✓" : "!"}</span>
          <div className="job-toast-text">
            <strong>{t.ok ? "Видеото е готово" : "Видеото не беше създадено"}</strong>
            <span>{t.label}</span>
          </div>
          <button
            type="button"
            className="job-toast-open"
            onClick={() => {
              close(t.id);
              props.onOpen(t.propertyId);
            }}
          >
            {t.ok ? "Виж" : "Отвори"}
          </button>
          <button type="button" className="job-toast-close" aria-label="Затвори" onClick={() => close(t.id)}>×</button>
        </div>
      ))}
    </div>
  );
}

/** After opening a property from a "video ready" card: scroll to its list of videos once the page has drawn it. */
export function revealVideos() {
  const until = Date.now() + 5000;
  const tick = () => {
    const el = document.getElementById("videos");
    if (el && el.querySelector("table")) return el.scrollIntoView({ behavior: "smooth", block: "start" });
    if (Date.now() < until) setTimeout(tick, 150);
  };
  setTimeout(tick, 150);
}
