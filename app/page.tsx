import type { Metadata } from "next";
import "./landing.css";
import { APP_NAME } from "@/lib/brand";
import { PLAN_CARDS } from "@/lib/plan-cards";
import { FREE_START, PROPERTY_VIDEOS_CAP, PROPERTY_VIDEOS_DAYS } from "@/lib/plans";
import { faqPage, JsonLd, organization, pageMeta, SITE, SITE_DESCRIPTION, software, webPage, website } from "@/lib/seo";
import { Arrow, CONTACT_EMAIL, SIGNUP_URL, SiteFooter, SiteHeader } from "@/components/Site";

const APP = APP_NAME;
// The phone and the sample video come from env vars, so they can change without code.
const PHONE = process.env.CONTACT_PHONE?.trim() ?? "";
const DEMO = process.env.DEMO_VIDEO_URL?.trim() ?? "";

export const metadata: Metadata = pageMeta({
  title: `${APP} – видео за всяка обява за имот`,
  description: SITE_DESCRIPTION,
  path: "/",
  shareTitle: `${APP}: видео за всяка обява за имот за минута`,
});

const tel = PHONE.replace(/[^\d+]/g, "");
const viberNumber = tel.startsWith("+") ? tel : tel.startsWith("0") ? `+359${tel.slice(1)}` : tel;

const WHERE = ["alo.bg", "imot.bg", "Facebook", "Instagram", "TikTok", "YouTube Shorts", "Viber"];

const AUDIENCE = [
  {
    tags: ["1 обява", "1 минута"],
    title: "За брокери",
    text: "Качете снимките или поставете линка към обявата, и след минута имате видео, готово за качване. Без монтаж и без програми.",
    tone: "green",
    visual: "listing",
  },
  {
    tags: ["Екип", "Няколко марки"],
    title: "За агенции",
    text: "Един акаунт за целия екип. Логото, цветовете и телефонът на агенцията са във всяко видео.",
    tone: "sand",
    visual: "team",
  },
  {
    tags: ["9:16", "Без звук"],
    title: "За социалните мрежи",
    text: "Вертикален формат за Reels, TikTok и Stories. Субтитрите се четат и когато звукът е спрян.",
    tone: "sand",
    visual: "social",
  },
] as const;

const STEPS = [
  { n: 1, title: "Добавете снимките", text: "Качете ги от телефона или компютъра и въведете цената и площта. Или поставете линк към обявата в alo.bg и всичко се попълва само." },
  { n: 2, title: "Проверете данните", text: "Пренаредете снимките, изберете корицата и проверете цената и квартала. Текстът за гласа се пише сам." },
  { n: 3, title: "Изтеглете видеото", text: "След около минута: вертикално видео с глас, субтитри и Вашето лого, плюс текст за публикуване." },
];

const FEATURES = [
  { t: "Само истинските снимки", d: "Анимираме снимките с плавно приближаване. Не добавяме и не „подобряваме“ нищо в имота." },
  { t: "Глас на български", d: "Кратък текст за имота, прочетен с естествен глас. Може и на английски за чужди купувачи." },
  { t: "Субтитри дума по дума", d: "Много хора гледат без звук. Субтитрите се появяват заедно с гласа." },
  { t: "Цена и данни на екрана", d: "Цена, площ, стаи, етаж и квартал още от първата секунда." },
  { t: "Вашата марка", d: "Лого, цветове, шрифт и телефон за оглед в края на всяко видео." },
  { t: "Текст и банери за публикуване", d: "Готово описание с хаштагове за всяко видео, и банер „Продаден“, „Отдаден“ или „Намалена цена“ в цветовете Ви." },
];

const FAQ = [
  { q: "Колко струва?", a: `Първите ${FREE_START} имота са безплатни, после по 1 на месец. Платените планове са от €19 на месец, без надпис в края на видеото.` },
  { q: "Какво ми трябва?", a: "Снимките на имота и основните данни: цена, площ, квартал. Ако обявата е в alo.bg, стига и линкът към нея. Нищо не се инсталира: работи в браузъра и на телефона." },
  { q: "Къде мога да го използвам?", a: "Видеото е вертикално (9:16), около 20–30 секунди: за обявата в alo.bg и imot.bg, Reels, TikTok, Stories и Viber." },
  { q: "Има ли банери за продаден имот?", a: "Да. За всеки имот с видео правите банер „Продаден“, „Отдаден“ или „Намалена цена“ за публикация или Story, с Вашето лого и телефон, и готов текст към него. Банерите не се броят към плана." },
  { q: "Променяте ли снимките?", a: "Не. Използваме само реалните снимки на имота, без генерирани или „подобрени“ кадри." },
  { q: "Мога ли да направя няколко видеа за един имот?", a: `Да, до ${PROPERTY_VIDEOS_CAP} за ${PROPERTY_VIDEOS_DAYS} дни, и те не се броят отново: например с нова цена, по-добри снимки или на английски.` },
];

export default function Landing() {
  return (
    <div className="sx">
      <JsonLd graph={[organization(), website(), software(), { ...webPage("/", `${APP} – видео за всяка обява за имот`, SITE_DESCRIPTION), about: { "@id": `${SITE}/#software` } }, faqPage(`${SITE}/`, FAQ)]} />
      <SiteHeader active="home" />

      <main>
        {/* Hero */}
        <section className="sx-hero">
          <div className="sx-wrap sx-hero-grid">
            <div>
              <p className="sx-eyebrow">За брокери и агенции за недвижими имоти</p>
              <h1>
                Видео за всяка обява.
                <span> Повече внимание в alo.bg, imot.bg и социалните мрежи.</span>
              </h1>
              <p className="sx-lead">
                Качете снимките на имота или поставете линка към обявата. След минута имате кратко вертикално видео
                от истинските снимки, с глас на български, субтитри, цена и Вашето лого.
              </p>
              <div className="sx-actions">
                <a className="btn cta sx-big" href={SIGNUP_URL}>Създайте първото видео</a>
                <a className="btn sx-big sx-ghost" href="/ceni">Вижте цените</a>
              </div>
              <p className="sx-note">{FREE_START} имота безплатно. Без карта.</p>
            </div>
            <div className="sx-hero-media" id="example">
              <Phone />
              <span className="sx-float f1">Глас на български</span>
              <span className="sx-float f2">Субтитри дума по дума</span>
              <span className="sx-float f3">9:16 · около 25 сек.</span>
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

        {/* Who it's for */}
        <section className="sx-section">
          <div className="sx-wrap">
            <p className="sx-eyebrow dark">Едно видео, много места</p>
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
            <h2 className="sx-h2">От снимките до видео за около минута</h2>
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
            <h2 className="sx-h2">Всичко, което обявата трябва да покаже</h2>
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
          </div>
        </section>

        {/* Prices */}
        <section className="sx-section alt" id="prices">
          <div className="sx-wrap">
            <div className="sx-head-row">
              <div>
                <p className="sx-eyebrow dark">Цени</p>
                <h2 className="sx-h2">Плащате за имотите, не за видеата</h2>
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
            <p className="sx-fine">Цените са в евро, без ДДС. Още видеа за един и същи имот са безплатни.</p>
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
            <h2>Първите {FREE_START} имота са безплатни</h2>
            <p>Регистрацията отнема минута. Не е нужна карта.</p>
            <div className="sx-actions center">
              <a className="btn cta sx-big" href={SIGNUP_URL}>Създайте първото видео</a>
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

/** Phone frame with the sample video, or an illustration of a video frame until one is set. */
function Phone() {
  return (
    <div className="sx-phone">
      {DEMO ? (
        <video src={DEMO} autoPlay muted loop playsInline controls />
      ) : (
        <div className="sx-mock" role="img" aria-label="Илюстрация на кадър от видео">
          <img className="sx-mock-photo" src="/demo/hero-room.webp" alt="" width={640} height={960} fetchPriority="high" />
          <div className="sx-mock-price">168 000 €</div>
          <div className="sx-mock-facts">
            92 м²  /  3-стаен  /  ет. 4
            <br />
            Лазур, Бургас
          </div>
          <div className="sx-mock-sub">
            светъл <b>апартамент</b>
          </div>
          <span className="sx-mock-tag">Пример</span>
          <a className="sx-mock-play" href={SIGNUP_URL} aria-label="Създайте първото видео">
            <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg>
          </a>
        </div>
      )}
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
          <span className="vis-lines"><b>Тристаен, Лазур</b><i>168 000 €</i></span>
          <span className="vis-badge">Видео ✓</span>
        </div>
        <div className="vis-row dim">
          <span className="vis-thumb t2" />
          <span className="vis-lines"><b>Двустаен, Център</b><i>129 000 €</i></span>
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
      <span className="vis-mini"><b>168 000 €</b><i /></span>
      <span className="vis-mini m2"><b>129 000 €</b><i /></span>
      <span className="vis-mini m3"><b>245 000 €</b><i /></span>
    </div>
  );
}
