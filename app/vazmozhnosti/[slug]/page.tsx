import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "../../landing.css";
import { APP_NAME } from "@/lib/brand";
import { TRIAL_DAYS } from "@/lib/plans";
import { FEATURES, featureBySlug, posterOf } from "@/lib/features";
import { SIGNUP_URL, SiteFooter, SiteHeader } from "@/components/Site";
import { LazyVideo } from "@/components/LazyVideo";
import { breadcrumbs, faqPage, JsonLd, organization, pageMeta, SITE, software, webPage, website } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return FEATURES.map((f) => ({ slug: f.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const f = featureBySlug((await params).slug);
  if (!f) return {};
  return pageMeta({ title: f.metaTitle, description: f.description, path: `/vazmozhnosti/${f.slug}`, shareTitle: f.title });
}

/** One feature: what it does, a clip of the app, how it works, what the agency gets, questions, other features. */
export default async function FeaturePage({ params }: { params: Promise<{ slug: string }> }) {
  const f = featureBySlug((await params).slug);
  if (!f) notFound();
  const path = `/vazmozhnosti/${f.slug}`;
  const others = FEATURES.filter((x) => x.slug !== f.slug);
  return (
    <div className="sx">
      <JsonLd
        graph={[
          organization(),
          website(),
          software(),
          { ...webPage(path, f.metaTitle, f.description), about: { "@id": `${SITE}/#software` } },
          faqPage(`${SITE}${path}`, f.faq),
          breadcrumbs([
            { name: APP_NAME, path: "/" },
            { name: "Възможности", path: "/vazmozhnosti" },
            { name: f.nav, path },
          ]),
        ]}
      />
      <SiteHeader active="features" />
      <main>
        <section className="sx-page-head fx-head">
          <div className="sx-wrap">
            <nav className="fx-crumbs" aria-label="Път">
              <a href="/vazmozhnosti">Възможности</a> <span aria-hidden="true">/</span> <span>{f.nav}</span>
            </nav>
            <p className="sx-eyebrow">{f.eyebrow}</p>
            <h1>{f.title}</h1>
            <p className="sx-lead">{f.lead}</p>
            <div className="sx-actions">
              <a className="btn cta sx-big" href={SIGNUP_URL}>Пробвайте безплатно</a>
              <a className="btn sx-big sx-ghost" href="/ceni">Цени</a>
            </div>
          </div>
        </section>

        <section className="fx-stage">
          <div className="sx-wrap">
            <figure className="fx-figure">
              <LazyVideo src={f.clip.src} poster={posterOf(f.clip)} label={f.clip.label} />
              <figcaption>{f.clip.caption}</figcaption>
            </figure>
          </div>
        </section>

        <section className="sx-section">
          <div className="sx-wrap">
            <p className="sx-eyebrow dark">Как работи</p>
            <h2 className="sx-h2">Три стъпки</h2>
            <ol className="sx-steps">
              {f.steps.map((s, i) => (
                <li key={s.t}>
                  <span className="sx-step-n">{i + 1}</span>
                  <h3>{s.t}</h3>
                  <p>{s.d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="sx-section">
          <div className="sx-wrap">
            <p className="sx-eyebrow dark">Какво печелите</p>
            <h2 className="sx-h2">Защо агенциите го ползват</h2>
            <div className="fx-benefits">
              {f.benefits.map((b) => (
                <div className="fx-benefit" key={b.t}>
                  <h3>{b.t}</h3>
                  <p>{b.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {f.extra && (
          <section className="sx-section">
            <div className="sx-wrap fx-grid">
              <div className="fx-text">
                <h2 className="sx-h2">{f.extra.title}</h2>
                <p>{f.extra.text}</p>
              </div>
              <div className="fx-media">
                {f.extra.clip ? (
                  <figure className="fx-figure small">
                    <LazyVideo src={f.extra.clip.src} poster={posterOf(f.extra.clip)} label={f.extra.clip.label} />
                    <figcaption>{f.extra.clip.caption}</figcaption>
                  </figure>
                ) : f.extra.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="fx-shot" src={f.extra.image.src} alt={f.extra.image.alt} loading="lazy" />
                ) : null}
              </div>
            </div>
          </section>
        )}

        <section className="sx-section">
          <div className="sx-wrap narrow">
            <p className="sx-eyebrow dark">Въпроси</p>
            <h2 className="sx-h2">Често задавани въпроси</h2>
            {f.faq.map((q) => (
              <details className="sx-faq" key={q.q}>
                <summary>{q.q}</summary>
                <p>{q.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="sx-section">
          <div className="sx-wrap">
            <h2 className="sx-h2">Още в {APP_NAME}</h2>
            <div className="fx-cards">
              {others.map((o) => (
                <a className="fx-card" key={o.slug} href={`/vazmozhnosti/${o.slug}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={posterOf(o.clip)} alt="" loading="lazy" />
                  <span className="fx-card-t">{o.nav}</span>
                  <span className="fx-card-d">{o.card}</span>
                </a>
              ))}
            </div>
          </div>
        </section>

        <section className="sx-cta">
          <div className="sx-wrap narrow center">
            <h2>Пробвайте с Ваша обява</h2>
            <p>Опитайте {TRIAL_DAYS} дни безплатно, с всичко. Регистрацията отнема минута, без карта.</p>
            <div className="sx-actions center">
              <a className="btn cta sx-big" href={SIGNUP_URL}>Започнете безплатно</a>
              <a className="btn sx-big sx-ghost-light" href="/vazmozhnosti">Всички възможности</a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
