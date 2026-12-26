"use client";

import { useEffect, useState } from "react";
import { apiFetch, browserSupabase } from "@/lib/client-auth";

/** A square JPEG of the face, about 600 px, made on the device. */
async function squareJpeg(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const out = 600;
  const c = document.createElement("canvas");
  c.width = c.height = out;
  const ctx = c.getContext("2d")!;
  // Centre crop, a little higher than the middle: faces sit in the upper part of portraits.
  const sx = (bmp.width - side) / 2;
  const sy = Math.max(0, (bmp.height - side) * 0.3);
  ctx.drawImage(bmp, sx, sy, side, side, 0, 0, out, out);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("no blob"))), "image/jpeg", 0.85));
}

/**
 * Профил → Снимка: shown next to the person's name on the agency page, their own page and the property pages where
 * they are the agent (when the agency shows the agent's contact).
 */
export function PhotoCard() {
  const [userId, setUserId] = useState<string | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    browserSupabase()
      ?.auth.getUser()
      .then(({ data }) => {
        setUserId(data.user?.id ?? null);
        const v = data.user?.user_metadata?.photo;
        setVersion(typeof v === "string" && v ? v : null);
      });
  }, []);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true);
    setError("");
    try {
      const jpeg = await squareJpeg(f);
      const r = await apiFetch("/api/profile/photo", { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: jpeg });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Снимката не беше качена.");
      setVersion(j.photo);
      await browserSupabase()?.auth.refreshSession();
    } catch (err) {
      setError((err as Error).message || "Снимката не може да се отвори. Опитайте с JPEG или PNG.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    await apiFetch("/api/profile/photo", { method: "DELETE" }).catch(() => {});
    await browserSupabase()?.auth.refreshSession();
    setVersion(null);
    setBusy(false);
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2>Снимка</h2>
      </div>
      <div className="photo-row">
        {version && userId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/people/${userId}/photo?v=${version}`} alt="Вашата снимка" />
        ) : (
          <span className="photo-empty">Без снимка</span>
        )}
        <div className="stack">
          <label className="btn file-btn">
            {busy ? "Качваме…" : version ? "Смени снимката" : "Качи снимка"}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} className="sr-only" disabled={busy} />
          </label>
          {version && (
            <button type="button" className="plain" onClick={remove} disabled={busy}>
              Махни снимката
            </button>
          )}
        </div>
      </div>
      {error && <p className="field-hint warn-text">{error}</p>}
      <p className="field-hint">
        Излиза до името Ви на страницата на агенцията, на Вашата страница и на имотите, по които работите, когато агенцията показва телефона на агента. Лице,
        гледащо към камерата, на светъл фон.
      </p>
    </section>
  );
}
