import type { Metadata } from "next";
import "../landing.css";
import { APP_NAME } from "@/lib/brand";
import { EXTRA_LINE, PLAN_CARDS, PRICE_FAQ, TRIAL_LINE } from "@/lib/plan-cards";
import { CREDIT_PACKS, PAID_PLANS, PROPERTY_VIDEOS_CAP, PROPERTY_VIDEOS_DAYS, TRIAL_DAYS, TRIAL_PROPERTIES } from "@/lib/plans";
import { CONTACT_EMAIL, SIGNUP_URL, SiteFooter, SiteHeader } from "@/components/Site";
import { breadcrumbs, faqPage, JsonLd, organization, pageMeta, SITE, software, webPage, website } from "@/lib/seo";

const DESCRIPTION = `Видео, банери и текстове за обявите Ви, с AI асистент: ${TRIAL_DAYS} дни безплатно, после от ${PAID_PLANS.start.priceEur} € на месец или ${CREDIT_PACKS.one.eur} € на имот. Плащате за имотите, не за всяко видео или банер.`;
export const metadata: Metadata = pageMeta({ title: `Цени – ${APP_NAME}`, description: DESCRIPTION, path: "/ceni", shareTitle: `Цени на ${APP_NAME}` });

// After signing up, paid plans open the plan page in the app.
const planUrl = SIGNUP_URL.includes("next=") ? SIGNUP_URL.replace("next=/app", `next=${encodeURIComponent("/app?view=plan")}`) : "/app?view=plan";

/** What each plan includes, side by side. */
const SAME = `безплатни, до ${PROPERTY_VIDEOS_CAP} за ${PROPERTY_VIDEOS_DAYS} дни`;
const P = PAID_PLANS;
const ROWS: { label: string; start: string; agent: string; agency: string }[] = [
  { label: "Нови имоти на месец", start: `${P.start.limit}`, agent: `${P.agent.limit}`, agency: `${P.agency.limit}` },
  { label: "Още имоти, ако свършат", start: `${CREDIT_PACKS.one.eur} € за 1, ${CREDIT_PACKS.five.eur} € за 5`, agent: `${CREDIT_PACKS.one.eur} € за 1, ${CREDIT_PACKS.five.eur} € за 5`, agency: `${CREDIT_PACKS.one.eur} € за 1, ${CREDIT_PACKS.five.eur} € за 5` },
  { label: "Видеа за същия имот", start: SAME, agent: SAME, agency: SAME },
  { label: "Видео, банери, карусел, страница на имота", start: "✓", agent: "✓", agency: "✓" },
  { label: "Вашето лого, цветове и видео интро", start: "✓", agent: "✓", agency: "✓" },
  { label: "Публикуване във Facebook, Instagram, TikTok", start: "✓", agent: "✓", agency: "✓" },
  { label: "Календар за публикациите", start: "✓", agent: "✓", agency: "✓" },
  { label: "Хора в екипа", start: "1", agent: `${P.agent.people}`, agency: `до ${P.agency.people}` },
  { label: "Телефонът на агента по имота", start: "—", agent: "✓", agency: "✓" },
  { label: "Заявките за оглед по имейл", start: "на Вас", agent: "на Вас", agency: "на целия екип" },
  { label: "При плащане за година", start: `${P.start.yearEur} €`, agent: `${P.agent.yearEur} €`, agency: `${P.agency.yearEur} €` },
];

export default function Prices() {
  return (
    <div className="sx">
      <JsonLd
        graph={[
          organization(),
          website(),
          software(),
          { ...webPage("/ceni", `Цени – ${APP_NAME}`, DESCRIPTION), about: { "@id": `${SITE}/#software` } },
          faqPage(`${SITE}/ceni`, PRICE_FAQ),
          breadcrumbs([{ name: APP_NAME, path: "/" }, { name: "Цени", path: "/ceni" }]),
        ]}
      />
      <SiteHeader active="prices" />
      <main>
        <section className="sx-page-head">
          <div className="sx-wrap">
            <p className="sx-eyebrow">Цени</p>
            <h1>Плащате за имотите, не за всяко видео или банер</h1>
            <p className="sx-lead">
              Имотът се брои, когато направите първото видео, банер или карусел за него. После всичко за същия имот (нови видеа,
              банери, карусел, текстове) е безплатно.
            </p>
          </div>
        </section>

        <section className="sx-section" style={{ paddingTop: 8 }}>
          <div className="sx-wrap">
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
                  {p.yearPrice && <p className="sx-price-for">или {p.yearPrice} на месец при плащане за година</p>}
                  {(p.key === "start" || p.key === "agent" || p.key === "agency") && (
                    <a className={`btn ${p.key === "agent" ? "cta" : "primary"}`} href={planUrl}>Изберете {p.name}</a>
                  )}
                  {p.key === "large" &&
                    (CONTACT_EMAIL ? (
                      <a className="btn sx-ghost" href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`${APP_NAME}: голяма агенция`)}`}>Пишете ни</a>
                    ) : (
                      <span className="btn sx-ghost" aria-disabled="true">Пишете ни</span>
                    ))}
                </div>
              ))}
            </div>
            <p className="sx-fine">
              <strong>{TRIAL_LINE}</strong> {EXTRA_LINE} Без абонамент: имот по имот, по {CREDIT_PACKS.one.eur} €. Цените са в евро, без ДДС, за фирми.
              Плащане с карта, фактура по имейл. Спирате по всяко време.
            </p>
            <div className="sx-actions center">
              <a className="btn cta sx-big" href={SIGNUP_URL}>Опитайте {TRIAL_DAYS} дни безплатно</a>
            </div>
          </div>
        </section>

        <section className="sx-section alt">
          <div className="sx-wrap">
            <h2 className="sx-h2">Какво включва всеки план</h2>
            <div className="sx-compare-wrap">
              <table className="sx-compare">
                <thead>
                  <tr>
                    <th />
                    <th>{P.start.label}</th>
                    <th className="hl">{P.agent.label}</th>
                    <th>{P.agency.label}</th>
                  </tr>
                </thead>
                <tbody>
                  {ROWS.map((r) => (
                    <tr key={r.label}>
                      <th scope="row">{r.label}</th>
                      <td>{r.start}</td>
                      <td className="hl">{r.agent}</td>
                      <td>{r.agency}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="sx-section">
          <div className="sx-wrap narrow">
            <h2 className="sx-h2">Въпроси за цените</h2>
            {PRICE_FAQ.map((f) => (
              <details className="sx-faq" key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="sx-cta">
          <div className="sx-wrap narrow center">
            <h2>Опитайте {TRIAL_DAYS} дни безплатно</h2>
            <p>До {TRIAL_PROPERTIES} имота, всичко включено, без карта. После изберете план или плащайте имот по имот.</p>
            <div className="sx-actions center">
              <a className="btn cta sx-big" href={SIGNUP_URL}>Започнете безплатно</a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
