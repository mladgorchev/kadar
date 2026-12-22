import type { Metadata } from "next";
import "../landing.css";
import { APP_NAME } from "@/lib/brand";
import { PLAN_CARDS, PRICE_FAQ } from "@/lib/plan-cards";
import { FREE_START, PAID_PLANS, PROPERTY_VIDEOS_CAP, PROPERTY_VIDEOS_DAYS } from "@/lib/plans";
import { CONTACT_EMAIL, SIGNUP_URL, SiteFooter, SiteHeader } from "@/components/Site";
import { breadcrumbs, faqPage, JsonLd, organization, pageMeta, SITE, software, webPage, website } from "@/lib/seo";

const DESCRIPTION = `Видео, банери и текстове за обявите Ви, с AI асистент: ${FREE_START} имота безплатно, после от €${PAID_PLANS.agent.priceEur} на месец. Плащате за имотите, не за всяко видео или банер.`;
export const metadata: Metadata = pageMeta({ title: `Цени – ${APP_NAME}`, description: DESCRIPTION, path: "/ceni", shareTitle: `Цени на ${APP_NAME}` });

// After signing up, paid plans open the plan page in the app.
const planUrl = SIGNUP_URL.includes("next=") ? SIGNUP_URL.replace("next=/app", `next=${encodeURIComponent("/app?view=plan")}`) : "/app?view=plan";

/** What each plan includes, side by side. */
const SAME = `безплатни, до ${PROPERTY_VIDEOS_CAP} за ${PROPERTY_VIDEOS_DAYS} дни`;
const ROWS: { label: string; free: string; agent: string; agency: string }[] = [
  { label: "Нови имоти", free: `${FREE_START} за начало, после 1 на месец`, agent: `${PAID_PLANS.agent.limit} на месец`, agency: `${PAID_PLANS.agency.limit} на месец` },
  { label: "Видеа за същия имот", free: SAME, agent: SAME, agency: SAME },
  { label: "Глас, субтитри, цена на екрана", free: "✓", agent: "✓", agency: "✓" },
  { label: "Вашето лого, цветове и шрифт", free: "✓", agent: "✓", agency: "✓" },
  { label: "Български и английски", free: "✓", agent: "✓", agency: "✓" },
  { label: "Текст с хаштагове за социалните мрежи", free: "✓", agent: "✓", agency: "✓" },
  { label: `Надпис „Създадено с ${APP_NAME}“`, free: "да", agent: "не", agency: "не" },
  { label: "Екип (покани колеги)", free: "✓", agent: "✓", agency: "✓" },
  { label: "Марки на няколко агенции", free: "✓", agent: "✓", agency: "✓" },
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
                  {p.key === "free" && <a className="btn sx-ghost" href={SIGNUP_URL}>Започнете безплатно</a>}
                  {(p.key === "agent" || p.key === "agency") && (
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
            <p className="sx-fine">Цените са в евро, без ДДС, за фирми. Плащане с карта всеки месец, фактура по имейл. Спирате по всяко време.</p>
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
                    <th>Безплатен</th>
                    <th className="hl">{PAID_PLANS.agent.label}</th>
                    <th>{PAID_PLANS.agency.label}</th>
                  </tr>
                </thead>
                <tbody>
                  {ROWS.map((r) => (
                    <tr key={r.label}>
                      <th scope="row">{r.label}</th>
                      <td>{r.free}</td>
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
            <h2>Опитайте с {FREE_START} имота</h2>
            <p>Без карта. Ако Ви харесва, изберете план по-късно.</p>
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
