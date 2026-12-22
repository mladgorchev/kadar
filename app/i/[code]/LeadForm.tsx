"use client";

import { useRef, useState } from "react";

/** „Заявете оглед“: name, phone, an optional message. A hidden field and the time taken keep simple bots out. */
export function LeadForm({ code, agency }: { code: string; agency: string }) {
  const started = useRef(Date.now());
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState("sending");
    setError("");
    try {
      const res = await fetch(`/api/pages/${code}/lead`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: f.get("name"),
          phone: f.get("phone"),
          message: f.get("message"),
          consent: f.get("consent") === "on",
          website: f.get("website"),
          ms: Date.now() - started.current,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Заявката не беше изпратена.");
      setState("sent");
    } catch (err) {
      setError((err as Error).message);
      setState("idle");
    }
  };

  if (state === "sent") {
    return (
      <p className="pp-sent" role="status">
        Благодарим! {agency ? `„${agency}“` : "Агенцията"} ще Ви се обади за оглед.
      </p>
    );
  }
  return (
    <form className="pp-form" onSubmit={submit}>
      <label>
        <span>Име</span>
        <input name="name" required maxLength={80} autoComplete="name" />
      </label>
      <label>
        <span>Телефон</span>
        <input name="phone" required maxLength={40} type="tel" inputMode="tel" autoComplete="tel" />
      </label>
      <label>
        <span>Съобщение (по желание)</span>
        <textarea name="message" maxLength={600} rows={3} placeholder="Кога Ви е удобно за оглед?" />
      </label>
      <label className="pp-trap" aria-hidden="true">
        <span>Уебсайт</span>
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      <label className="pp-check">
        <input type="checkbox" name="consent" required />
        <span>
          Съгласен/на съм {agency ? `„${agency}“` : "агенцията"} да ми се обади за този имот. Името и телефонът ми се изпращат на агенцията.{" "}
          <a href="/poveritelnost#11-заявки-за-оглед" target="_blank" rel="noopener">
            Поверителност
          </a>
        </span>
      </label>
      {error && (
        <p className="pp-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="pp-btn" disabled={state === "sending"}>
        {state === "sending" ? "Изпращаме…" : "Изпрати заявка"}
      </button>
    </form>
  );
}
