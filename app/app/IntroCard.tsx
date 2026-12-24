"use client";

import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/client-auth";

interface Intro {
  file: string;
  consentAt: string;
  on: boolean;
  url: string | null;
}

const MAX_SEC = 10;
const LINES = ["Здравейте, аз съм Мария от Морски Имоти. Вижте този имот.", "Здравейте! Мария Иванова, Морски Имоти. Ето един имот, който си заслужава."];

/**
 * „Видео интро“ in Профил: the person records 5–10 seconds of themself on the phone or computer (or uploads a clip),
 * agrees that it shows in their videos, and it plays before the videos of the properties they handle (lib/intro.ts).
 */
export function IntroCard() {
  const [intro, setIntro] = useState<Intro | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<"idle" | "camera" | "count" | "rec" | "review" | "upload">("idle");
  const [count, setCount] = useState(3);
  const [left, setLeft] = useState(MAX_SEC);
  const [take, setTake] = useState<{ blob: Blob; url: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const live = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    apiFetch("/api/intro")
      .then((r) => r.json())
      .then((d) => setIntro(d.intro ?? null))
      .catch(() => {})
      .finally(() => setLoaded(true));
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopCamera = () => {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };

  const openCamera = async () => {
    setError("");
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1080 }, height: { ideal: 1920 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      stream.current = s;
      setMode("camera");
      requestAnimationFrame(() => {
        if (live.current) {
          live.current.srcObject = s;
          live.current.play().catch(() => {});
        }
      });
    } catch {
      setError("Нямаме достъп до камерата. Разрешете камерата и микрофона в браузъра или качете готово видео.");
    }
  };

  const start = () => {
    setCount(3);
    setMode("count");
    let n = 3;
    timer.current = window.setInterval(() => {
      n -= 1;
      if (n > 0) return setCount(n);
      window.clearInterval(timer.current!);
      record();
    }, 1000);
  };

  const record = () => {
    const s = stream.current;
    if (!s) return;
    const type = ["video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
    const r = new MediaRecorder(s, { mimeType: type || undefined, videoBitsPerSecond: 3_000_000 });
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => {
      const blob = new Blob(chunks, { type: (r.mimeType || "video/webm").split(";")[0] });
      setTake({ blob, url: URL.createObjectURL(blob) });
      stopCamera();
      setMode("review");
    };
    rec.current = r;
    r.start(250);
    setMode("rec");
    setLeft(MAX_SEC);
    const t0 = Date.now();
    timer.current = window.setInterval(() => {
      const l = MAX_SEC - Math.floor((Date.now() - t0) / 1000);
      setLeft(l);
      if (l <= 0) stopRec();
    }, 250);
  };

  const stopRec = () => {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
    if (rec.current?.state === "recording") rec.current.stop();
  };

  const pickFile = (f: File | undefined) => {
    setError("");
    if (!f) return;
    if (!/^video\/(mp4|webm|quicktime)$/.test(f.type)) return setError("Видеото трябва да е MP4, WebM или MOV.");
    if (f.size > 50 * 1024 * 1024) return setError("Видеото е твърде голямо (до 50 MB). Запишете по-кратко, до 10 секунди.");
    setTake({ blob: f, url: URL.createObjectURL(f) });
    setMode("review");
  };

  const discard = () => {
    if (take) URL.revokeObjectURL(take.url);
    setTake(null);
    setConsent(false);
    setMode("idle");
  };

  const save = async () => {
    if (!take) return;
    if (!consent) return setError("Потвърдете, че това сте Вие и сте съгласни.");
    setBusy(true);
    setError("");
    try {
      const r = await apiFetch("/api/intro", { method: "POST", body: JSON.stringify({ type: take.blob.type, size: take.blob.size, consent: true }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Не успяхме да качим видеото.");
      const up = await fetch(d.url, { method: "PUT", headers: { "content-type": take.blob.type, "x-upsert": "false" }, body: take.blob });
      if (!up.ok) throw new Error("Качването прекъсна. Опитайте отново.");
      const c = await apiFetch("/api/intro", { method: "POST", body: JSON.stringify({ confirm: d.file }) });
      const cd = await c.json();
      if (!c.ok) throw new Error(cd.error || "Не успяхме да запазим видеото.");
      setIntro(cd.intro);
      discard();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (on: boolean) => {
    const r = await apiFetch("/api/intro", { method: "PATCH", body: JSON.stringify({ on }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.intro) setIntro({ ...d.intro, url: intro?.url ?? null });
  };

  const remove = async () => {
    if (!confirm("Да изтрием ли интрото? Новите видеа ще са без него.")) return;
    await apiFetch("/api/intro", { method: "DELETE" });
    setIntro(null);
  };

  if (!loaded) return null;
  const busyCam = mode === "camera" || mode === "count" || mode === "rec";

  return (
    <section className="card intro-card" id="intro">
      <div className="card-head">
        <h2>Видео интро</h2>
        {intro && <span className={intro.on ? "intro-state on" : "intro-state"}>{intro.on ? "Включено" : "Изключено"}</span>}
      </div>
      <p className="muted">
        Запишете 5–10 секунди, в които се представяте. Те се пускат в началото на видеата за имотите, по които работите, с Вашето име и агенцията отдолу. Хората
        виждат с кого ще говорят и Ви се обаждат по-лесно.
      </p>
      {error && <div className="banner crit">{error}</div>}

      {mode === "idle" && intro && (
        <div className="intro-have">
          {intro.url && <video src={intro.url} controls playsInline preload="metadata" className="intro-video" />}
          <div className="stack">
            <label className="check">
              <input type="checkbox" checked={intro.on} onChange={(e) => toggle(e.target.checked)} />
              <span>Пускай го преди видеата за моите имоти</span>
            </label>
            <p className="field-hint">Не се слага във видеото за сайтовете за обяви. Записано на {new Date(intro.consentAt).toLocaleDateString("bg-BG")}</p>
            <div className="row">
              <button type="button" className="primary" onClick={openCamera}>
                Запиши ново
              </button>
              <label className="btn">
                Качи видео
                <input type="file" accept="video/mp4,video/webm,video/quicktime" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
              </label>
              <button type="button" className="link-btn danger-link" onClick={remove}>
                Изтрий
              </button>
            </div>
          </div>
        </div>
      )}

      {mode === "idle" && !intro && (
        <div className="stack">
          <div className="intro-lines">
            <span className="field-hint">Например:</span>
            {LINES.map((l) => (
              <q key={l}>{l}</q>
            ))}
          </div>
          <p className="field-hint">
            Съвети: вертикално, на светло, лицето в горната половина, тихо място. Говорете за себе си и агенцията, без да назовавате имот: същото интро е за
            всички Ви имоти.
          </p>
          <div className="row">
            <button type="button" className="primary" onClick={openCamera}>
              Запиши с камерата
            </button>
            <label className="btn">
              Качи видео
              <input type="file" accept="video/mp4,video/webm,video/quicktime" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
            </label>
          </div>
        </div>
      )}

      {busyCam && (
        <div className="intro-cam">
          <video ref={live} muted playsInline className="intro-video mirror" />
          {mode === "count" && <div className="intro-count">{count}</div>}
          {mode === "rec" && <div className="intro-rec">● {left} s</div>}
          <div className="row">
            {mode === "camera" && (
              <button type="button" className="primary" onClick={start}>
                Започни запис
              </button>
            )}
            {mode === "rec" && (
              <button type="button" className="primary" onClick={stopRec}>
                Спри
              </button>
            )}
            {mode !== "rec" && (
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setMode("idle");
                }}
              >
                Отказ
              </button>
            )}
          </div>
        </div>
      )}

      {mode === "review" && take && (
        <div className="intro-have">
          <video src={take.url} controls playsInline className="intro-video" />
          <div className="stack">
            <label className="check">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>Това съм аз и съм съгласен/съгласна записът да се показва в началото на видеата за моите имоти. Мога да го изтрия по всяко време.</span>
            </label>
            <div className="row">
              <button type="button" className="primary" onClick={save} disabled={busy || !consent}>
                {busy ? "Качваме…" : "Запази интрото"}
              </button>
              <button type="button" onClick={discard} disabled={busy}>
                Запиши отново
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
