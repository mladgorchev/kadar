import type { Metadata } from "next";
import "./landing.css";
import { DemoForm } from "@/components/DemoForm";
import { APP_NAME } from "@/lib/brand";
import { EXTRA_LINE, PLAN_CARDS, TRIAL_LINE } from "@/lib/plan-cards";
import { CREDIT_PACKS, PAID_PLANS, PROPERTY_VIDEOS_CAP, PROPERTY_VIDEOS_DAYS, TRIAL_DAYS } from "@/lib/plans";
import { faqPage, JsonLd, organization, pageMeta, SITE, SITE_DESCRIPTION, software, webPage, website } from "@/lib/seo";
import { Arrow, CONTACT_EMAIL, SIGNUP_URL, SiteFooter, SiteHeader } from "@/components/Site";
import { DemoVideo } from "./DemoVideo";

const APP = APP_NAME;
// The phone and the sample video come from env vars, so they can change without code.
const PHONE = process.env.CONTACT_PHONE?.trim() ?? "";
const DEMO = process.env.DEMO_VIDEO_URL?.trim() ?? "";

export const metadata: Metadata = pageMeta({
  title: `${APP} – видео за обявата на имота за една минута`,
  description: SITE_DESCRIPTION,
  path: "/",
  shareTitle: `${APP}: AI асистент за рекламата на имоти – видео за обявата за една минута`,
});

const tel = PHONE.replace(/[^\d+]/g, "");
const viberNumber = tel.startsWith("+") ? tel : tel.startsWith("0") ? `+359${tel.slice(1)}` : tel;

const STEPS = [
  {
    n: 1,
    title: "Поставете линка",
    text: "Към обявата в alo.bg, и снимките и данните се попълват сами. Или качете снимките от телефона и въведете цената и площта.",
  },
  { n: 2, title: "Огледом прави видеото", text: "Пише текста, записва глас на български и добавя субтитри, цената и Вашето лого. Обикновено за около минута." },
  { n: 3, title: "Публикувайте", text: "Във Facebook, Instagram и TikTok направо от Огледом, или го изтеглете за alo.bg, imot.bg и Viber." },
];

/** „Освен видеото“: the rest of the app, in one short list. The full list is on /vazmozhnosti. */
const FEATURES = [
  { t: "Публикуване по график", d: "Facebook, Instagram и TikTok направо от Огледом, сега или по график, по един пост на ден." },
  {
    t: "Банери „Продаден“ и „Нова цена“",
    d: "„Нова оферта“, „Намалена цена“, „Продаден“ и други, плюс карусел от снимките, с логото и телефона на агенцията.",
  },
  { t: "Помощник, който Ви разбира", d: "Пишете като на колега: „намали цената на 139 000 и направи банер“. Виждате стъпките и натискате „Направи“." },
  { t: "По-добри снимки", d: "Светлина, цветове и острота за всяка снимка, със сравнение преди и след. Оригиналът се пази." },
  { t: "Текст за всяко място", d: "Описание за alo.bg и imot.bg и публикации с хаштагове, готови за копиране." },
  { t: "Страница на имота и заявки", d: "Линк и QR код със снимките, видеото и „Заявете оглед“. Заявките идват в Огледом." },
];

const FAQ = [
  {
    q: "Колко струва?",
    a: `${TRIAL_DAYS} дни безплатно, с всичко. После планове от ${PAID_PLANS.start.priceEur} € на месец (${PAID_PLANS.start.limit} имота) или имот по имот за ${CREDIT_PACKS.one.eur} €, без абонамент.`,
  },
  {
    q: "Какво ми трябва?",
    a: "Снимките на имота и основните данни: цена, площ, квартал. Ако обявата е в alo.bg, стига и линкът към нея. Нищо не се инсталира: работи в браузъра и на телефона.",
  },
  {
    q: "Какво прави Помощникът?",
    a: "Превръща молбата Ви в стъпки: смяна на статус и цена, подобряване на снимките, видео, банер, текст или публикуване. Виждате стъпките, махате каквото не искате и натискате „Направи“. Асистентът не вижда адреса на имота и не публикува нищо без Вас.",
  },
  {
    q: "Къде мога да го използвам?",
    a: "Видеото е вертикално (9:16, и 4:5 за Facebook), около 20–30 секунди: за обявата в alo.bg и imot.bg, Reels, TikTok, Stories и Viber. Банерите и каруселът са за публикации и Stories.",
  },
  {
    q: "Има ли банери за продаден имот?",
    a: "Да. За всеки имот правите банер „Нова оферта“, „Ексклузивно“, „Намалена цена“, „Ден на отворените врати“, „Резервиран“, „Продаден“ или „Отдаден“ за публикация или Story, с Вашето лого и телефон, и готов текст към него. Имотът се брои към плана веднъж, с първото видео, банер или карусел; после банерите за него са безплатни.",
  },
  {
    q: "Променяте ли снимките?",
    a: "Само ако искате, и само светлината, цветовете и остротата: за всяка снимка виждате преди и след и решавате дали да я запазите. Нищо не се добавя и не се маха от имота, без генерирани кадри, и оригиналът винаги може да се върне.",
  },
  {
    q: "Мога ли да направя няколко видеа за един имот?",
    a: `Да, до ${PROPERTY_VIDEOS_CAP} за ${PROPERTY_VIDEOS_DAYS} дни, и те не се броят отново: например с нова цена, по-добри снимки или на английски.`,
  },
];

export default function Landing() {
  return (
    <div className="sx">
      <JsonLd
        graph={[
          organization(),
          website(),
          software(),
          { ...webPage("/", `${APP} – видео за обявата на имота за една минута`, SITE_DESCRIPTION), about: { "@id": `${SITE}/#software` } },
          faqPage(`${SITE}/`, FAQ),
        ]}
      />
      <SiteHeader active="home" />

      <main>
        {/* Hero: the promise and the free try, side by side with a real video */}
        <section className="sx-hero" id="proba">
          <div className="sx-wrap sx-hero-grid">
            <div className="sx-hero-text">
              <p className="sx-eyebrow">AI асистент за рекламата на имоти</p>
              <h1>
                Видео за обявата Ви
                <span> за една минута.</span>
              </h1>
              <p className="sx-lead">
                С глас на български, субтитри, цената и Вашето лого, готово за Facebook, Instagram и TikTok. Пробвайте с линк към Ваша обява в alo.bg, без
                регистрация.
              </p>
            </div>
            <div className="sx-hero-media" id="example">
              <Phone />
              <span className="sx-float f1">Глас на български</span>
              <span className="sx-float f2">Вашето лого</span>
              <span className="sx-float f3">Публикувано ✓</span>
            </div>
            <div className="sx-hero-try">
              <div className="sx-hero-form">
                <DemoForm signupUrl={SIGNUP_URL} />
              </div>
              <p className="sx-note">
                Или <a href={SIGNUP_URL}>започнете {TRIAL_DAYS} дни безплатно</a> с Вашите снимки, без карта · <a href="/ceni">Цени</a>
              </p>
            </div>
          </div>
        </section>

        {/* How */}
        <section className="sx-section alt" id="how">
          <div className="sx-wrap">
            <p className="sx-eyebrow dark">Как работи</p>
            <h2 className="sx-h2">От линка до готово видео</h2>
            <ol className="sx-steps">
              {STEPS.map((s) => (
                <li key={s.n}>
                  <span className="sx-step-n">{s.n}</span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* The rest of the app, short */}
        <section className="sx-section" id="features">
          <div className="sx-wrap">
            <p className="sx-eyebrow dark">Освен видеото</p>
            <h2 className="sx-h2">Всичко за рекламата на имота</h2>
            <div className="sx-features">
              {FEATURES.map((f) => (
                <div className="sx-feature" key={f.t}>
                  <span className="sx-check" aria-hidden="true">
                    <svg viewBox="0 0 20 20" width="16" height="16">
                      <path d="m5 10.5 3.2 3.2L15 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <div>
                    <h3>{f.t}</h3>
                    <p>{f.d}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="sx-more-link">
              <a href="/vazmozhnosti">Вижте всички възможности с примери →</a>
            </p>
          </div>
        </section>

        {/* Prices */}
        <section className="sx-section alt" id="prices">
          <div className="sx-wrap">
            <div className="sx-head-row">
              <div>
                <p className="sx-eyebrow dark">Цени</p>
                <h2 className="sx-h2">Плащате за имотите, не за всяко видео или банер</h2>
              </div>
              <a className="sx-more" href="/ceni">
                Всичко за цените <Arrow />
              </a>
            </div>
            <div className="sx-prices">
              {PLAN_CARDS.map((p) => (
                <div key={p.key} className={`sx-price${p.key === "agent" ? " featured" : ""}`}>
                  <h3>{p.name}</h3>
                  <p className="sx-price-for">{p.for}</p>
                  <div className="sx-price-n">
                    <strong>{p.price}</strong> <span>{p.per}</span>
                  </div>
                  <ul>
                    {p.points.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="sx-fine">
              {TRIAL_LINE} {EXTRA_LINE} Цените са в евро, без ДДС. Още видеа за един и същи имот са безплатни.
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section className="sx-section" id="faq">
          <div className="sx-wrap narrow">
            <p className="sx-eyebrow dark">Въпроси</p>
            <h2 className="sx-h2">Често задавани въпроси</h2>
            {FAQ.map((f) => (
              <details className="sx-faq" key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Call to action */}
        <section className="sx-cta" id="contact">
          <div className="sx-wrap narrow center">
            <h2>Опитайте {TRIAL_DAYS} дни безплатно</h2>
            <p>Регистрацията отнема минута. Не е нужна карта.</p>
            <div className="sx-actions center">
              <a className="btn cta sx-big" href={SIGNUP_URL}>
                Започнете безплатно
              </a>
              {CONTACT_EMAIL && (
                <a className="btn sx-big sx-ghost-light" href={`mailto:${CONTACT_EMAIL}`}>
                  Пишете ни
                </a>
              )}
              {PHONE && (
                <a className="btn sx-big sx-ghost-light" href={`viber://chat?number=${encodeURIComponent(viberNumber)}`}>
                  Viber
                </a>
              )}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

/** Phone frame with the example video (DEMO_VIDEO_URL overrides it). */
function Phone() {
  return (
    <div className="sx-phone">
      <DemoVideo src={DEMO || "/demo/lazur.mp4"} poster={DEMO ? "" : "/demo/lazur-poster.webp"} />
    </div>
  );
}
