import type { Metadata } from "next";
import "../landing.css";
import { APP_NAME } from "@/lib/brand";
import { TRIAL_DAYS } from "@/lib/plans";
import { FEATURES, posterOf } from "@/lib/features";
import { SIGNUP_URL, SiteFooter, SiteHeader } from "@/components/Site";
import { LazyVideo } from "@/components/LazyVideo";
import { breadcrumbs, JsonLd, organization, pageMeta, SITE, software, webPage, website } from "@/lib/seo";

const DESCRIPTION =
  "Видео за обявата с глас и субтитри, по-светли снимки, банери „Продаден“ и „Намалена цена“, карусел, AI помощник и страница на имота със заявки за оглед.";
export const metadata: Metadata = pageMeta({ title: `Възможности – ${APP_NAME}`, description: DESCRIPTION, path: "/vazmozhnosti", shareTitle: `Какво прави ${APP_NAME}` });

/** The overview: one card per feature page, and the Помощник clip as the picture of how it all fits together. */
export default function Features() {
  const pom = FEATURES.find((f) => f.slug === "ai-pomoshtnik")!;
  return (
    <div className="sx">
      <JsonLd
        graph={[
          organization(),
          website(),
          software(),
          { ...webPage("/vazmozhnosti", `Възможности – ${APP_NAME}`, DESCRIPTION), about: { "@id": `${SITE}/#software` } },
          {
            "@type": "ItemList",
            "@id": `${SITE}/vazmozhnosti#list`,
            itemListElement: FEATURES.map((f, i) => ({ "@type": "ListItem", position: i + 1, name: f.eyebrow, url: `${SITE}/vazmozhnosti/${f.slug}` })),
          },
          breadcrumbs([
            { name: APP_NAME, path: "/" },
            { name: "Възможности", path: "/vazmozhnosti" },
          ]),
        ]}
      />
      <SiteHeader active="features" />
      <main>
        <section className="sx-page-head fx-head">
          <div className="sx-wrap">
            <p className="sx-eyebrow">Възможности</p>
            <h1>Всичко за обявата на едно място</h1>
            <p className="sx-lead">
              От снимките на обявата: видео, по-светли снимки, банери, карусел и страница на имота, с Вашето лого. AI помощникът ги прави по
              Ваша дума, а Вие решавате какво да се публикува.
            </p>
          </div>
        </section>

        <section className="sx-section" style={{ paddingTop: 8 }}>
          <div className="sx-wrap">
            <div className="fx-cards big">
              {FEATURES.map((f) => (
                <a className="fx-card" key={f.slug} href={`/vazmozhnosti/${f.slug}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={posterOf(f.clip)} alt="" loading="lazy" />
                  <span className="fx-card-t">{f.eyebrow}</span>
                  <span className="fx-card-d">{f.card}</span>
                  <span className="fx-card-more">Вижте как работи →</span>
                </a>
              ))}
            </div>
          </div>
        </section>

        <section className="sx-section">
          <div className="sx-wrap fx-grid">
            <div className="fx-text">
              <p className="sx-eyebrow dark">Всичко заедно</p>
              <h2 className="sx-h2">Едно изречение вместо пет менюта</h2>
              <p>
                „Продаден е: направи банер.“ Помощникът сменя статуса, прави банера в цветовете Ви и предлага следващата стъпка: да го пусне
                във Facebook и Instagram. Нищо не се публикува без Вашето „Направи“.
              </p>
              <p>
                <a className="sx-more-link" href="/vazmozhnosti/ai-pomoshtnik">За AI помощника →</a>
              </p>
            </div>
            <div className="fx-media">
              <figure className="fx-figure small">
                <LazyVideo src={pom.clip.src} poster={posterOf(pom.clip)} label={pom.clip.label} />
                <figcaption>{pom.clip.caption}</figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section className="sx-cta">
          <div className="sx-wrap narrow center">
            <h2>Пробвайте с Ваша обява</h2>
            <p>Опитайте {TRIAL_DAYS} дни безплатно, с всичко. Регистрацията отнема минута, без карта.</p>
            <div className="sx-actions center">
              <a className="btn cta sx-big" href={SIGNUP_URL}>Започнете безплатно</a>
              <a className="btn sx-big sx-ghost-light" href="/ceni">Цени</a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
