import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import "./landing.css";
import { APP_NAME } from "@/lib/brand";

const APP = APP_NAME;
// Contact details and the sample video come from env vars, so they can change without code.
const EMAIL = process.env.CONTACT_EMAIL?.trim() ?? "";
const PHONE = process.env.CONTACT_PHONE?.trim() ?? "";
const DEMO = process.env.DEMO_VIDEO_URL?.trim() ?? "";

export const metadata: Metadata = {
  title: `${APP} – видео за обявата ви за минута`,
  description:
    "Кратко вертикално видео за всяка обява: истинските снимки, глас на български, субтитри, цена и вашето лого. За alo.bg, imot.bg, Facebook, Instagram и TikTok.",
};

const mailto = EMAIL
  ? `mailto:${EMAIL}?subject=${encodeURIComponent("Безплатно видео за обява")}&body=${encodeURIComponent(
      "Здравейте,\n\nбих искал/а безплатно видео за тази обява:\n(поставете линка тук)\n\nАгенция:\nТелефон:\n",
    )}`
  : "";
const tel = PHONE.replace(/[^\d+]/g, "");
const viberNumber = tel.startsWith("+") ? tel : tel.startsWith("0") ? `+359${tel.slice(1)}` : tel;
const ctaHref = mailto || "#contact";

const STEPS = [
  { n: 1, title: "Поставете линка", text: "Линк към обявата в alo.bg, или качете снимките и въведете данните сами." },
  { n: 2, title: "Проверете данните", text: "Цена, площ, квартал, етаж и снимки се попълват сами. Пренаредете снимките, ако искате." },
  { n: 3, title: "Изтеглете видеото", text: "След около минута: вертикално видео с глас, субтитри и вашето лого, плюс текст за публикуване." },
];

const FEATURES = [
  { t: "Само истинските снимки", d: "Анимираме снимките с плавно приближаване. Не добавяме и не „подобряваме“ нищо в имота." },
  { t: "Глас на български", d: "Кратък текст за имота, прочетен с естествен глас. Може и на английски за чужди купувачи." },
  { t: "Субтитри дума по дума", d: "Повечето хора гледат без звук. Субтитрите се появяват заедно с гласа." },
  { t: "Цена и данни на екрана", d: "Цена, площ, стаи, етаж и квартал още от първата секунда." },
  { t: "Вашата марка", d: "Лого, цвят и телефон за оглед в края на всяко видео." },
  { t: "Текст с хаштагове", d: "Готово описание за Facebook, Instagram и TikTok, което се копира с едно докосване." },
];

const FAQ = [
  { q: "Колко струва?", a: "Първите видеа са безплатни. После ще има пакети и месечен абонамент; ще ги обявим тук." },
  { q: "Какво ми трябва?", a: "Линк към обява в alo.bg, или снимките на имота и основните данни. Нищо не се инсталира." },
  { q: "Къде мога да го използвам?", a: "Видеото е вертикално (9:16), до около 30 секунди: за обявата в alo.bg и imot.bg, Reels, TikTok, Stories и Viber." },
  { q: "Променяте ли снимките?", a: "Не. Използваме само реалните снимки на имота, без генерирани или „подобрени“ кадри." },
];

export default function Landing() {
  return (
    <div className="lp">
      <header className="site">
        <div className="site-inner">
          <Logo name={APP} />
          <nav className="lp-nav">
            <a href="#how">Как работи</a>
            <a href="#features">Какво получавате</a>
            <a href="#faq">Въпроси</a>
            <a className="btn" href={process.env.NEXT_PUBLIC_SUPABASE_URL ? "/login" : "/app"}>Вход</a>
          </nav>
        </div>
      </header>

      <section className="lp-hero">
        <div className="lp-hero-inner">
          <div className="lp-hero-text">
            <p className="lp-kicker">За брокери и агенции за недвижими имоти</p>
            <h1>Видео за обявата ви за минута</h1>
            <p className="lp-lead">
              Поставете линка към обявата. Получавате кратко вертикално видео от истинските снимки, с глас на български,
              субтитри, цена и вашето лого.
            </p>
            <div className="lp-actions">
              <a className="btn cta big" href={ctaHref}>Поискайте безплатно видео</a>
              <a className="btn ghost-light big" href="#example">Вижте пример</a>
            </div>
            <p className="lp-note">Първите видеа са безплатни. Без регистрация.</p>
          </div>
          <div className="lp-hero-media" id="example">
            <Phone />
          </div>
        </div>
      </section>

      <section className="lp-section" id="how">
        <div className="lp-inner">
          <h2>Как работи</h2>
          <div className="lp-steps">
            {STEPS.map((s) => (
              <div className="lp-step" key={s.n}>
                <span className="lp-step-n">{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-section alt" id="features">
        <div className="lp-inner">
          <h2>Какво получавате</h2>
          <div className="lp-grid">
            {FEATURES.map((f) => (
              <div className="lp-card" key={f.t}>
                <span className="lp-check" aria-hidden="true">
                  <svg viewBox="0 0 20 20" width="18" height="18"><path d="m5 10.5 3.2 3.2L15 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </span>
                <div>
                  <h3>{f.t}</h3>
                  <p>{f.d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-section" id="faq">
        <div className="lp-inner narrow">
          <h2>Често задавани въпроси</h2>
          {FAQ.map((f) => (
            <details className="lp-faq" key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="lp-contact" id="contact">
        <div className="lp-inner narrow center">
          <h2>Искате ли безплатно видео за ваша обява?</h2>
          <p>Пратете ни линк към обявата. Ще ви изпратим готовото видео, обикновено в същия ден.</p>
          {EMAIL || PHONE ? (
            <div className="lp-actions center">
              {EMAIL && <a className="btn cta big" href={mailto}>Пишете ни: {EMAIL}</a>}
              {PHONE && <a className="btn ghost-light big" href={`tel:${tel}`}>Обадете се: {PHONE}</a>}
              {PHONE && <a className="btn ghost-light big" href={`viber://chat?number=${encodeURIComponent(viberNumber)}`}>Viber</a>}
            </div>
          ) : (
            <p className="lp-note">Контактите ще бъдат добавени скоро.</p>
          )}
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-inner">
          <Logo name={APP} />
          <span>© {new Date().getFullYear()} {APP}</span>
        </div>
      </footer>
    </div>
  );
}

/** Phone frame with the sample video, or an illustration of a video frame until one is set. */
function Phone() {
  return (
    <div className="lp-phone">
      {DEMO ? (
        <video src={DEMO} autoPlay muted loop playsInline controls />
      ) : (
        <div className="lp-mock" role="img" aria-label="Илюстрация на кадър от видео">
          <div className="lp-mock-price">168 000 €</div>
          <div className="lp-mock-facts">
            91 м²  /  3-стаен  /  ет. 2
            <br />
            Южен, Пловдив
          </div>
          <div className="lp-mock-photo" />
          <div className="lp-mock-sub">
            тристаен <b>апартамент</b>
          </div>
          <span className="lp-mock-tag">Илюстрация</span>
        </div>
      )}
    </div>
  );
}
