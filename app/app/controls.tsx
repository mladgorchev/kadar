"use client";

import { useEffect, useId, useRef, useState } from "react";
import { agencyPayload, json, NeedsCode, type AgencyState, type Api } from "./shared";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  hint?: string; // smaller text after the label
  style?: React.CSSProperties; // e.g. the option drawn in its own font
}

/**
 * A dropdown drawn by us instead of the browser's <select>, with a rounded button and a
 * rounded list. Keyboard: arrows move, Enter picks, Escape closes, typing a letter jumps to it.
 */
export function Select<T extends string>(props: {
  value: T;
  options: SelectOption<T>[];
  onChange: (v: T) => void;
  label?: string; // accessible name
  buttonStyle?: React.CSSProperties;
  disabled?: boolean;
}) {
  const { value, options, onChange } = props;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const show = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const pick = (i: number) => {
    onChange(options[i].value);
    setOpen(false);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "ArrowDown") setActive((a) => Math.min(options.length - 1, a + 1));
    else if (e.key === "ArrowUp") setActive((a) => Math.max(0, a - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(options.length - 1);
    else if (e.key === "Enter" || e.key === " ") pick(active);
    else if (e.key === "Escape" || e.key === "Tab") return setOpen(false);
    else if (e.key.length === 1) {
      const i = options.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (i >= 0) setActive(i);
      return;
    } else return;
    e.preventDefault();
  };

  return (
    <div className="dd" ref={wrap}>
      <button
        type="button"
        className="dd-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-label={props.label ? `${props.label}: ${current?.label}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
        disabled={props.disabled}
        style={props.buttonStyle}
      >
        <span className="dd-value" style={current?.style}>{current?.label}</span>
        <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6.5 8 3.5 3.5L13.5 8" />
        </svg>
      </button>
      {open && (
        <ul className="dd-list" role="listbox" id={id} ref={list} aria-label={props.label}>
          {options.map((o, i) => (
            <li
              key={o.value}
              data-i={i}
              role="option"
              aria-selected={o.value === value}
              className={`dd-opt${i === active ? " active" : ""}${o.value === value ? " sel" : ""}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(i)}
            >
              <span className="dd-label" style={o.style}>{o.label}</span>
              {o.hint && <span className="dd-hint">{o.hint}</span>}
              {i === active && (
                <span className="dd-enter" aria-hidden="true">
                  ↵ Enter
                </span>
              )}
              {o.value === value && i !== active && (
                <svg className="dd-check" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m5 10.5 3 3 7-7" />
                </svg>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A colour that can be left automatic ("" = automatic). */
export function ColorChoice(props: { label: string; value: string; onChange: (v: string) => void; auto?: string }) {
  const { value } = props;
  const shown = value || props.auto || "#888888";
  return (
    <div className="color-choice">
      <span className="color-choice-label">{props.label}</span>
      <div className="color-choice-row">
        <label className={`swatch-btn${value ? "" : " auto"}`} style={{ background: shown }} title="Изберете цвят">
          <input type="color" value={shown} onChange={(e) => props.onChange(e.target.value)} aria-label={props.label} />
        </label>
        {value ? (
          <>
            <code>{value}</code>
            <button type="button" className="plain" onClick={() => props.onChange("")}>Автоматично</button>
          </>
        ) : (
          <span className="muted">Автоматично</span>
        )}
      </div>
    </div>
  );
}

/**
 * The video as it will look: a frame during the slideshow and the end card, drawn on the server by the
 * same code as the video. Redrawn a moment after the branding changes.
 */
export function VideoPreview(props: {
  api: Api;
  agency: AgencyState;
  agencyId?: string | null;
  propertyId?: string | null;
  property?: Record<string, unknown>;
  lang?: "bg" | "en";
  compact?: boolean;
}) {
  const [imgs, setImgs] = useState<{ show: string; end: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"show" | "end">("show");
  const seq = useRef(0);
  const key = JSON.stringify([agencyPayload(props.agency), props.agency.logoDataUrl?.length, props.propertyId, props.property, props.lang]);

  useEffect(() => {
    const n = ++seq.current;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const res = await props.api(
          "/api/preview",
          json({
            agency: agencyPayload(props.agency),
            logo: props.agency.logoDataUrl,
            agencyId: props.agencyId,
            propertyId: props.propertyId,
            property: props.property,
            lang: props.lang ?? "bg",
          }),
        );
        const j = await res.json();
        if (n !== seq.current) return; // a newer change is on its way
        if (!res.ok) throw new Error(j.error || "Грешка");
        setImgs(j);
        setError("");
      } catch (e) {
        if (n === seq.current) setError(e instanceof NeedsCode ? e.message : "Прегледът не се зареди.");
      } finally {
        if (n === seq.current) setBusy(false);
      }
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const frame = (which: "show" | "end", label: string) => (
    <figure className="pv-frame">
      <div className={`pv-img${busy ? " busy" : ""}`}>
        {imgs ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imgs[which]} alt={label} />
        ) : (
          <div className="pv-empty" />
        )}
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );

  if (props.compact) {
    return (
      <div className="pv">
        <div className="pv-pair">
          {frame("show", "По време на видеото")}
          {frame("end", "Краят")}
        </div>
        {error && <p className="err">{error}</p>}
      </div>
    );
  }
  return (
    <div className="pv">
      <div className="seg" role="group" aria-label="Преглед" style={{ marginBottom: 10 }}>
        <button type="button" className={tab === "show" ? "on" : ""} onClick={() => setTab("show")}>По време на видеото</button>
        <button type="button" className={tab === "end" ? "on" : ""} onClick={() => setTab("end")}>Краят</button>
      </div>
      {frame(tab, tab === "show" ? "Цена, данни и субтитри върху снимката" : "Краят на видеото")}
      {error && <p className="err">{error}</p>}
    </div>
  );
}
