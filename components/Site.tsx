import { Logo } from "./Logo";
import { HeaderAccount } from "./HeaderAccount";
import { MobileMenu } from "./MobileMenu";
import { APP_NAME } from "@/lib/brand";

/** Where "Опитайте безплатно" goes: sign-up with accounts, else straight to the app. */
export const SIGNUP_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ? "/login?mode=signup&next=/app" : "/app";
const LOGIN_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ? "/login" : "/app";
export const CONTACT_EMAIL = process.env.CONTACT_EMAIL?.trim() || process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "";

/** The public pages' top bar: logo, links, sign-in and the main action. */
export function SiteHeader({ active }: { active?: "home" | "features" | "prices" | "blog" }) {
  return (
    <header className="sx-header">
      <div className="sx-header-inner">
        <Logo name={APP_NAME} />
        <nav className="sx-nav" aria-label="Основно меню">
          <a href="/#how" className={active === "home" ? "on" : ""}>Как работи</a>
          <a href="/vazmozhnosti" className={active === "features" ? "on" : ""}>Възможности</a>
          <a href="/ceni" className={active === "prices" ? "on" : ""}>Цени</a>
          <a href="/blog" className={active === "blog" ? "on" : ""}>Блог</a>
        </nav>
        <HeaderAccount loginUrl={LOGIN_URL} signupUrl={SIGNUP_URL} />
        <MobileMenu active={active} loginUrl={LOGIN_URL} signupUrl={SIGNUP_URL} />
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="sx-footer">
      <div className="sx-footer-inner">
        <div className="sx-footer-brand">
          <Logo name={APP_NAME} />
          <p>AI асистент за обявите: видео, банери, текстове и публикуване, от истинските снимки и с Вашето лого.</p>
        </div>
        <nav className="sx-footer-links" aria-label="Връзки">
          <a href="/#how">Как работи</a>
          <a href="/vazmozhnosti">Възможности</a>
          <a href="/ceni">Цени</a>
          <a href="/blog">Блог</a>
          <a href="/blog/reklama-na-nedvizhimi-imoti">Реклама на имоти</a>
          <a href={LOGIN_URL}>Вход</a>
          {CONTACT_EMAIL && <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>}
        </nav>
      </div>
      <div className="sx-footer-bottom">
        <span>© {new Date().getFullYear()} {APP_NAME}</span>
        <nav className="sx-footer-legal" aria-label="Правна информация">
          <a href="/usloviya">Общи условия</a>
          <a href="/poveritelnost">Поверителност</a>
          <a href="/poveritelnost#7-бисквитки-и-данни-в-браузъра">Бисквитки</a>
        </nav>
      </div>
    </footer>
  );
}

/** A small round arrow, as on the cards. */
export function Arrow() {
  return (
    <span className="sx-arrow" aria-hidden="true">
      <svg viewBox="0 0 20 20" width="16" height="16"><path d="M5 10h10M11 6l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </span>
  );
}
