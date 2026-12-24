"use client";

import { useEffect, useState } from "react";

/**
 * The public pages' menu on phones (the link bar is hidden under 820 px): a button that opens the same links,
 * the free trial video and sign-in. Closes on a link, Escape or a tap outside.
 */
export function MobileMenu(props: { active?: string; loginUrl: string; signupUrl: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = "";
    };
  }, [open]);
  const links = [
    { href: "/#how", label: "Как работи", key: "home" },
    { href: "/vazmozhnosti", label: "Възможности", key: "features" },
    { href: "/ceni", label: "Цени", key: "prices" },
    { href: "/proba", label: "Пробно видео без регистрация", key: "proba" },
    { href: "/blog", label: "Блог", key: "blog" },
  ];
  return (
    <>
      <button
        type="button"
        className="sx-burger"
        aria-label={open ? "Затвори менюто" : "Меню"}
        aria-expanded={open}
        aria-controls="sx-mobile-menu"
        onClick={() => setOpen(!open)}
      >
        <span aria-hidden="true" className={open ? "x" : ""}>
          <i />
          <i />
          <i />
        </span>
      </button>
      {open && (
        <div className="sx-menu-back" onClick={() => setOpen(false)}>
          <nav id="sx-mobile-menu" className="sx-menu" aria-label="Меню" onClick={(e) => e.stopPropagation()}>
            {links.map((l) => (
              <a key={l.href} href={l.href} className={props.active === l.key ? "on" : ""} onClick={() => setOpen(false)}>
                {l.label}
              </a>
            ))}
            <div className="sx-menu-actions">
              <a className="btn sx-ghost" href={props.loginUrl}>
                Вход
              </a>
              <a className="btn cta" href={props.signupUrl}>
                Опитайте 7 дни безплатно
              </a>
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
