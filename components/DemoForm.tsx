"use client";

import { useEffect, useRef, useState } from "react";

type Step = "form" | "reading" | "queued" | "voice" | "rendering" | "done" | "error" | "gone";

const STEPS: { key: Step; label: string }[] = [
  { key: "reading", label: "Четем обявата и снимките" },
  { key: "voice", label: "Пишем текста и записваме гласа" },
  { key: "rendering", label: "Правим видеото" },
];
const ORDER: Step[] = ["reading", "queued", "voice", "rendering", "done"];

/**
 * „Пробно видео“: the link to the visitor's own alo.bg listing and an email; the video is made while they watch
 * (about a minute) and the link is also emailed. Opened with ?v=<id> (the emailed link) it shows that video.
 */
export function DemoForm({ signupUrl }: { signupUrl: string }) {
  const [url, setUrl] = useState("");
  const [email, setEmail] = useState("");
  const [own, setOwn] = useState(false);
  const [trap, setTrap] = useState("");
  const [step, setStep] = useState<Step>("form");
  const [error, setError] = useState("");
  const [used, setUsed] = useState(false);
  const [play, setPlay] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const poll = (id: string, tries = 0) => {
    fetch(`/api/demo/${id}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Видеото не е намерено.");
        if (j.status === "done" && j.play) {
          setPlay(j.play);
          setStep("done");
        } else if (j.status === "error") {
          setError(j.error || "Видеото не се получи.");
          setStep("error");
        } else if (j.status === "gone") {
          setStep("gone");
        } else {
          setStep(j.status === "uploading" ? "queued" : j.status);
          if (tries < 160) timer.current = setTimeout(() => poll(id, tries + 1), 3000);
          else {
            setError("Отнема повече от обичайното. Ще получите линка на имейла си, когато е готово.");
            setStep("error");
          }
        }
      })
      .catch((e) => {
        setError((e as Error).message);
        setStep("error");
      });
  };

  useEffect(() => {
    const v = new URLSearchParams(location.search).get("v");
    if (v && /^[0-9a-f-]{36}$/.test(v)) {
      setStep("queued");
      poll(v);
      setTimeout(() => box.current?.scrollIntoView({ block: "center" }), 50);
    }
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setUsed(false);
    if (!own) return setError("Потвърдете, че обявата е Ваша или на агенцията Ви.");
    setStep("reading");
    try {
      const r = await fetch("/api/demo", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url, email, own, website: trap }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setUsed(j.code === "used" || j.code === "cap");
        throw new Error(j.error || "Не успяхме да направим видеото.");
      }
      history.replaceState(null, "", `${location.pathname}?v=${j.id}${location.hash}`);
      setStep("queued");
      poll(j.id);
    } catch (err) {
      setError((err as Error).message);
      setStep("form");
    }
  };

  if (step === "done" && play) {
    return (
      <div className="demo-box demo-done" ref={box}>
        <video className="demo-video" src={play} controls playsInline autoPlay muted loop />
        <div className="demo-after">
          <h3>Готово! Пуснете звука 🔊</h3>
          <p>
            Това е видеото от Вашата обява, с глас и субтитри. В Огледом на мястото на „Вашата агенция“ и „Вашият телефон“ излизат Вашето лого, цветове и
            телефон, без надписа „Създадено с Огледом“ в платените планове.
          </p>
          <p>От същата обява правите и банер „Нова оферта“, карусел за Instagram и страница на имота за заявки за оглед.</p>
          <div className="sx-actions">
            <a className="btn cta sx-big" href={signupUrl}>
              Направете го с Вашето лого
            </a>
          </div>
          <p className="sx-note">Линкът на тази страница работи 7 дни.</p>
        </div>
      </div>
    );
  }

  if (step !== "form" && step !== "error" && step !== "gone") {
    const at = ORDER.indexOf(step === "queued" ? "reading" : step);
    return (
      <div className="demo-box demo-wait" ref={box} aria-live="polite">
        <p className="demo-wait-t">Правим видеото: около минута</p>
        <ol className="demo-steps">
          {STEPS.map((s) => {
            const i = ORDER.indexOf(s.key);
            const state = step === "queued" && s.key === "reading" ? "now" : i < at ? "ok" : i === at ? "now" : "";
            return (
              <li key={s.key} className={state}>
                <span className="demo-dot" aria-hidden="true">
                  {state === "ok" ? "✓" : ""}
                </span>
                {s.label}
              </li>
            );
          })}
        </ol>
        <p className="sx-note">Може да затворите страницата: ще пратим линка на имейла Ви.</p>
      </div>
    );
  }

  return (
    <div ref={box}>
      <form className="demo-box demo-form" onSubmit={submit}>
        {step === "gone" && <p className="demo-err">Това пробно видео вече е изтрито (пазим ги 7 дни). Направете ново с друг имейл или се регистрирайте.</p>}
        <label>
          <span>Линк към Ваша обява в alo.bg</span>
          <input
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.alo.bg/…"
            inputMode="url"
            autoComplete="off"
          />
        </label>
        <label>
          <span>Имейл, на който да пратим видеото</span>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ime@agencia.bg" autoComplete="email" />
        </label>
        <label className="demo-trap" aria-hidden="true">
          Уебсайт
          <input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
        </label>
        <label className="demo-check">
          <input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} />
          <span>Обявата е моя или на агенцията, в която работя.</span>
        </label>
        {error && (
          <p className="demo-err" role="alert">
            {error}
            {used && (
              <>
                {" "}
                <a href={signupUrl}>Регистрация →</a>
              </>
            )}
          </p>
        )}
        <button type="submit" className="btn cta sx-big">
          Направи видео безплатно
        </button>
        <p className="sx-note">
          Без регистрация и без карта. Едно пробно видео на имейл. Пращаме Ви линка и може да Ви пишем веднъж, за да питаме как Ви се струва; без бюлетини.
          Видеото се изтрива след 7 дни. imot.bg не позволява автоматично четене, затова засега само alo.bg.
        </p>
      </form>
    </div>
  );
}
