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
  title: `${APP} – AI асистент за обявите на имоти`,
  description: SITE_DESCRIPTION,
  path: "/",
  shareTitle: `${APP}: видео, банери и текстове за всяка обява, с AI асистент`,
});

const tel = PHONE.replace(/[^\d+]/g, "");
const viberNumber = tel.startsWith("+") ? tel : tel.startsWith("0") ? `+359${tel.slice(1)}` : tel;

const WHERE = ["alo.bg", "imot.bg", "Facebook", "Instagram", "TikTok", "YouTube Shorts", "Viber"];

/** „Един център“: where a property goes from Огледом, and how. Keep each line true to the app. */
const HUB = [
  { name: "Facebook, Instagram, TikTok", how: "Публикува", note: "видео, банер или карусел, сега или по график" },
  { name: "alo.bg", how: "1 бутон", note: "обявата с данните, снимките и текста" },
  { name: "Страница на имота", how: "1 бутон", note: "линк и QR код със „Заявете оглед“" },
  { name: "Сайт на агенцията", how: "Сам", note: "всички публикувани имоти и брокерите" },
  { name: "imot.bg и другите сайтове", how: "Копирай", note: "готов текст и видео без контакти" },
  { name: "Viber и WhatsApp", how: "Сподели", note: "видеото или линка към страницата" },
];

const AUDIENCE = [
  {
    tags: ["1 линк", "Минути"],
    title: "За брокери",
    text: "Поставете линка към обявата и кажете какво Ви трябва. Видео, банер и текст са готови за минути, без монтаж и без програми.",
    tone: "green",
    visual: "listing",
  },
  {
    tags: ["Екип", "Няколко марки"],
    title: "За агенции",
    text: "Един акаунт за целия екип, с асистента за всеки брокер. Логото, цветовете и телефонът на агенцията са във всяко видео и банер.",
    tone: "sand",
    visual: "team",
  },
  {
    tags: ["4:5 и 9:16", "Хаштагове"],
    title: "За социалните мрежи",
    text: "Видео, банери и карусел във форматите за Facebook, Instagram и TikTok, с готов текст. В платените планове публикувате направо от Огледом.",
    tone: "sand",
    visual: "social",
  },
] as const;

const STEPS = [
  { n: 1, title: "Добавете имота", text: "Поставете линк към обявата в alo.bg и данните и снимките се попълват сами. Или качете снимките от телефона и въведете цената и площта." },
  { n: 2, title: "Кажете какво да направим", text: "Например „оправи снимките, видео и банер Нова оферта“. Помощникът показва стъпките; махате каквото не искате и натискате „Направи“." },
  { n: 3, title: "Публикувайте навсякъде", text: "Видео с глас и субтитри, банери и текстове с Вашето лого: във Facebook, Instagram и TikTok, в alo.bg с един бутон, на страницата на имота и в сайта на агенцията." },
];

const FEATURES = [
  { t: "Помощник, който Ви разбира", d: "Пишете като на колега: „намали цената на 139 000 и направи банер“. Асистентът вижда само данните за имота, никога адреса, и не публикува нищо без Вашето „Направи“." },
  { t: "По-добри снимки, по Ваш избор", d: "Светлина, цветове и острота за всяка снимка поотделно, със сравнение преди и след. Нищо не се добавя и не се маха; оригиналът се пази." },
  { t: "Видео с глас и субтитри", d: "Истинските снимки с плавно движение, глас на български или английски, субтитри дума по дума и цената от първата секунда." },
  { t: "Банери и карусел в цветовете Ви", d: "„Нова оферта“, „Намалена цена“, „Продаден“ и други, плюс карусел от снимките, с логото и телефона на агенцията." },
  { t: "Текст за всяко място", d: "Описание за imot.bg и alo.bg и публикации за Facebook, Instagram и TikTok с хаштагове, готови за копиране или публикуване." },
  { t: "Един бутон за alo.bg", d: "Данните от „Детайли“, снимките и текстът отиват в профила на агенцията в alo.bg. Цената и снимките се обновяват, продаденият имот излиза сам." },
  { t: "Сайт на агенцията", d: "ogledom.bg/a/агенция с всички публикувани имоти, филтри, брокерите със снимка и „Наскоро продадени“. Без отделен сайт и програмист." },
  { t: "Страница на имота и заявки", d: "Един линк и QR код със снимките, видеото и форма „Заявете оглед“. Заявките идват в Огледом, за да се обадите веднага." },
];

const FAQ = [
  { q: "Колко струва?", a: `${TRIAL_DAYS} дни безплатно, с всичко. После планове от €${PAID_PLANS.start.priceEur} на месец (${PAID_PLANS.start.limit} имота) или имот по имот за €${CREDIT_PACKS.one.eur}, без абонамент.` },
  { q: "Какво ми трябва?", a: "Снимките на имота и основните данни: цена, площ, квартал. Ако обявата е в alo.bg, стига и линкът към нея. Нищо не се инсталира: работи в браузъра и на телефона." },
  { q: "Какво прави Помощникът?", a: "Превръща молбата Ви в стъпки: смяна на статус и цена, подобряване на снимките, видео, банер, текст или публикуване. Виждате стъпките, махате каквото не искате и натискате „Направи“. Асистентът не вижда адреса на имота и не публикува нищо без Вас." },
  { q: "Къде мога да го използвам?", a: "Видеото е вертикално (9:16, и 4:5 за Facebook), около 20–30 секунди: за обявата в alo.bg и imot.bg, Reels, TikTok, Stories и Viber. Банерите и каруселът са за публикации и Stories." },
  { q: "Има ли банери за продаден имот?", a: "Да. За всеки имот правите банер „Нова оферта“, „Ексклузивно“, „Намалена цена“, „Ден на отворените врати“, „Резервиран“, „Продаден“ или „Отдаден“ за публикация или Story, с Вашето лого и телефон, и готов текст към него. Имотът се брои към плана веднъж, с първото видео, банер или карусел; после банерите за него са безплатни." },
  { q: "Променяте ли снимките?", a: "Само ако искате, и само светлината, цветовете и остротата: за всяка снимка виждате преди и след и решавате дали да я запазите. Нищо не се добавя и не се маха от имота, без генерирани кадри, и оригиналът винаги може да се върне." },
  { q: "Мога ли да направя няколко видеа за един имот?", a: `Да, до ${PROPERTY_VIDEOS_CAP} за ${PROPERTY_VIDEOS_DAYS} дни, и те не се броят отново: например с нова цена, по-добри снимки или на английски.` },
];

export default function Landing() {
  return (
    <div className="sx">
      <JsonLd graph={[organization(), website(), software(), { ...webPage("/", `${APP} – AI асистент за обявите на имоти`, SITE_DESCRIPTION), about: { "@id": `${SITE}/#software` } }, faqPage(`${SITE}/`, FAQ)]} />
      <SiteHeader active="home" />

      <main>
        {/* Hero */}
        <section className="sx-hero">
          <div className="sx-wrap sx-hero-grid">
            <div>
              <p className="sx-eyebrow">AI асистент за брокери и агенции за недвижими имоти</p>
              <h1>
                Кажете какво трябва на обявата.
                <span> Огледом го прави.</span>
              </h1>
              <p className="sx-lead">
                Видео с глас, банери, текстове и публикации от истинските снимки, с Вашето лого. Поставете линка към
                обявата и напишете например „оправи снимките, видео и банер Нова оферта“: асистентът показва стъпките, Вие одобрявате.
              </p>
              <div className="sx-actions">
                <a className="btn cta sx-big" href={SIGNUP_URL}>Започнете безплатно</a>
                <a className="btn sx-big sx-ghost" href="/ceni">Вижте цените</a>
              </div>
              <p className="sx-note">
                {TRIAL_DAYS} дни безплатно. Без карта. Или <a href="#proba">направете видео от Ваша обява без регистрация ↓</a>
              </p>
            </div>
            <div className="sx-hero-media" id="example">
              <Phone />
              <span className="sx-float f1">Видео с глас на български</span>
              <span className="sx-float f2">Банер „Нова оферта“</span>
              <span className="sx-float f3">Публикувано ✓</span>
            </div>
          </div>
        </section>

        {/* Where it goes */}
        <section className="sx-where" aria-label="Къде да публикувате видеото">
          <div className="sx-wrap sx-where-inner">
            <span className="sx-where-label">Готово за</span>
            <ul>
              {WHERE.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* One hub: the property is entered once and goes everywhere */}
        <section className="sx-section sx-hub-sec" id="edno-myasto">
          <div className="sx-wrap sx-hub-grid">
            <div>
              <p className="sx-eyebrow dark">Един център за всички имоти</p>
              <h2 className="sx-h2">Въвеждате имота веднъж. Огледом го пуска навсякъде.</h2>
              <p className="sx-lead">
                Снимките, цената, площта и описанието стоят на едно място. Оттам правите видеото и банерите, публикувате във Facebook, Instagram и
                TikTok, пращате обявата в alo.bg и споделяте страницата на имота, без да пишете едно и също в пет сайта.
              </p>
              <ul className="sx-hub-points">
                <li>
                  <strong>Цената се сменя на едно място.</strong> Кажете на Помощника „намали на 139 000 и направи банер“: обновява имота,
                  страницата, сайта на агенцията и обявата в alo.bg при следващия импорт.
                </li>
                <li>
                  <strong>Продаден? Едно изречение.</strong> „Продаден, направи банер“: статусът се сменя, банерът е готов, имотът излиза от
                  alo.bg и минава в „Наскоро продадени“ в сайта на агенцията.
                </li>
                <li>
                  <strong>Целият екип вижда всичко.</strong> Всеки имот, публикация и заявка за оглед са на едно място, не в телефона на
                  един брокер.
                </li>
              </ul>
            </div>
            <div className="sx-hub" aria-label="Къде отива имотът от Огледом">
              <div className="sx-hub-card">
                <span className="sx-hub-photo" aria-hidden="true" />
                <div>
                  <strong>Тристаен, Лазур</strong>
                  <span>€168 000 · 92 м² · 12 снимки</span>
                </div>
                <span className="sx-hub-tag">Въведен веднъж</span>
              </div>
              <ul className="sx-hub-list">
                {HUB.map((h) => (
                  <li key={h.name}>
                    <span className="sx-hub-dot" aria-hidden="true" />
                    <div>
                      <strong>{h.name}</strong>
                      <span>{h.note}</span>
                    </div>
                    <em>{h.how}</em>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Free try: a video from the visitor's own listing, without an account */}
        <section className="sx-section demo-sec" id="proba">
          <div className="sx-wrap demo-grid">
            <div>
              <p className="sx-eyebrow dark">Пробвайте без регистрация</p>
              <h2 className="sx-h2">Видео от Ваша обява за една минута</h2>
              <p className="sx-lead">
                Поставете линка към Ваша обява в alo.bg. Огледом взима снимките и данните, пише текста, записва глас на български и прави
                вертикално видео за Reels, TikTok и Facebook.
              </p>
              <ul className="demo-points">
                <li>Само истинските снимки и факти от обявата</li>
                <li>Глас и субтитри на български</li>
                <li>В приложението: с Вашето лого, цветове и телефон</li>
              </ul>
            </div>
            <DemoForm signupUrl={SIGNUP_URL} />
          </div>
        </section>

        {/* Who it's for */}
        <section className="sx-section">
          <div className="sx-wrap">
            <p className="sx-eyebrow dark">Един асистент, цялата реклама</p>
            <h2 className="sx-h2">Обявата Ви се вижда, а не се превърта</h2>
            <div className="sx-cards">
              {AUDIENCE.map((c) => (
                <article key={c.title} className={`sx-card tone-${c.tone}`}>
                  <div className="sx-card-top">
                    <div className="sx-tags">
                      {c.tags.map((t) => (
                        <span key={t}>{t}</span>
                      ))}
                    </div>
                    <h3>{c.title}</h3>
                    <p>{c.text}</p>
                  </div>
                  <div className={`sx-card-visual v-${c.visual}`} aria-hidden="true">
                    <Visual kind={c.visual} />
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How */}
        <section className="sx-section alt" id="how">
          <div className="sx-wrap">
            <p className="sx-eyebrow dark">Как работи</p>
            <h2 className="sx-h2">От обявата до готовата реклама за минути</h2>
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

        {/* Features */}
        <section className="sx-section" id="features">
          <div className="sx-wrap">
            <p className="sx-eyebrow dark">Какво получавате</p>
            <h2 className="sx-h2">Всичко за рекламата на имота, на едно място</h2>
            <div className="sx-features">
              {FEATURES.map((f) => (
                <div className="sx-feature" key={f.t}>
                  <span className="sx-check" aria-hidden="true">
                    <svg viewBox="0 0 20 20" width="16" height="16"><path d="m5 10.5 3.2 3.2L15 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                  <div>
                    <h3>{f.t}</h3>
                    <p>{f.d}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="sx-more-link"><a href="/vazmozhnosti">Вижте всички възможности с примери →</a></p>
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
              <a className="sx-more" href="/ceni">Всичко за цените <Arrow /></a>
            </div>
            <div className="sx-prices">
              {PLAN_CARDS.map((p) => (
                <div key={p.key} className={`sx-price${p.key === "agent" ? " featured" : ""}`}>
                  <h3>{p.name}</h3>
                  <p className="sx-price-for">{p.for}</p>
                  <div className="sx-price-n"><strong>{p.price}</strong> <span>{p.per}</span></div>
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
              <a className="btn cta sx-big" href={SIGNUP_URL}>Започнете безплатно</a>
              {CONTACT_EMAIL && <a className="btn sx-big sx-ghost-light" href={`mailto:${CONTACT_EMAIL}`}>Пишете ни</a>}
              {PHONE && <a className="btn sx-big sx-ghost-light" href={`viber://chat?number=${encodeURIComponent(viberNumber)}`}>Viber</a>}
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

/** The bottom of each audience card: a small drawing of what it's about. */
function Visual({ kind }: { kind: "listing" | "team" | "social" }) {
  if (kind === "listing")
    return (
      <div className="vis-listing">
        <div className="vis-row">
          <span className="vis-thumb" />
          <span className="vis-lines"><b>Тристаен, Лазур</b><i>€168 000</i></span>
          <span className="vis-badge">Видео ✓</span>
        </div>
        <div className="vis-row dim">
          <span className="vis-thumb t2" />
          <span className="vis-lines"><b>Двустаен, Център</b><i>€129 000</i></span>
          <span className="vis-badge">Видео ✓</span>
        </div>
      </div>
    );
  if (kind === "team")
    return (
      <div className="vis-team">
        <div className="vis-avatars"><span>МИ</span><span>ГП</span><span>ЕС</span><span>+2</span></div>
        <div className="vis-brands">
          <span><i style={{ background: "#1e5aa8" }} />Морски Имоти</span>
          <span><i style={{ background: "#b0412e" }} />Имоти Странджа</span>
        </div>
      </div>
    );
  return (
    <div className="vis-social">
      <span className="vis-mini"><b>€168 000</b><i /></span>
      <span className="vis-mini m2"><b>€129 000</b><i /></span>
      <span className="vis-mini m3"><b>€245 000</b><i /></span>
    </div>
  );
}
