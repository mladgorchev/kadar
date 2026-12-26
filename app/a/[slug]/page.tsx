import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { SITE } from "@/lib/seo";
import { agentPath, fontCss, getAgencySite, sitePath } from "@/lib/sites";
import { Avatar, Icon, PropCard, PublicFoot } from "../../i/ui";
import { Listings } from "./Listings";
import "../../i/page.css";

export const dynamic = "force-dynamic";

const load = cache((slug: string) => getAgencySite({ slug }).catch(() => null));

type Props = { params: Promise<{ slug: string }> };

/** The first paragraph, cut at a sentence end near 200 characters: the line under the name and the Google description. */
const firstSentence = (s: string) => {
  const p = s.split(/\n/)[0].replace(/\s+/g, " ").trim();
  if (p.length <= 220) return p;
  const cut = p.slice(0, 220);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return end > 60 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const site = await load(slug);
  if (!site) return { title: "Страницата не е намерена", robots: { index: false } };
  const where = site.cities.slice(0, 3).join(", ");
  const title = `${site.name}${where ? ` – имоти в ${where}` : " – имоти"}`;
  const desc = site.settings.about ? firstSentence(site.settings.about) : `${plural(site.active.length, "имот", "имота")} с видео, снимки и заявка за оглед.`;
  const cover = site.active[0];
  return {
    title: { absolute: title },
    description: desc,
    alternates: { canonical: sitePath(site.slug) },
    robots: site.settings.index ? undefined : { index: false, follow: false },
    openGraph: { title, description: desc, type: "website", images: cover ? [{ url: `/api/pages/${cover.code}/photo/0` }] : [] },
    twitter: { card: "summary_large_image", title, description: desc },
  };
}

export default async function AgencyPage({ params }: Props) {
  const { slug } = await params;
  const site = await load(slug);
  if (!site) notFound();
  const font = fontCss(site.font);
  const tel = site.phone.replace(/[^\d+]/g, "");
  const about = site.settings.about
    .split(/\n\s*\n|\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const collage = site.active.slice(0, 3);
  const videos = site.active.filter((c) => c.video).length;
  const style = {
    "--pp-brand": site.brandColor,
    "--pp-accent": site.accentColor || site.brandColor,
    "--pp-head": `"pp-head", var(--font), system-ui, sans-serif`,
    "--pp-head-weight": font.weight,
  } as React.CSSProperties;
  const ld = {
    "@context": "https://schema.org",
    "@type": "RealEstateAgent",
    name: site.name,
    url: `${SITE}${sitePath(site.slug)}`,
    ...(site.phone ? { telephone: site.phone } : {}),
    ...(site.cities.length ? { areaServed: site.cities } : {}),
    ...(site.settings.about ? { description: firstSentence(site.settings.about) } : {}),
  };

  return (
    <div className="pp" style={style}>
      <style>{font.face}</style>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <header className="pp-top">
        <div className="pp-wrap pp-top-in">
          <a className="pp-brandlink" href={sitePath(site.slug)}>
            {site.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="pp-logo" src={site.logo} alt={site.name} />
            ) : (
              <span className="pp-name">{site.name}</span>
            )}
          </a>
          <nav className="pp-top-nav">
            <a className="pp-top-link" href="#imoti">
              Имоти
            </a>
            {site.agents.length > 0 && (
              <a className="pp-top-link" href="#ekip">
                Екип
              </a>
            )}
            {about.length > 0 && (
              <a className="pp-top-link" href="#za-nas">
                За нас
              </a>
            )}
            {tel && (
              <a className="pp-btn pp-call-top" href={`tel:${tel}`}>
                <Icon name="phone" size={17} /> {site.phone}
              </a>
            )}
          </nav>
        </div>
      </header>

      <main className="pp-wrap">
        <section className="ag-hero">
          <div>
            <p className="ag-kicker">Агенция за недвижими имоти{site.cities.length ? ` · ${site.cities.slice(0, 2).join(", ")}` : ""}</p>
            <h1>{site.name}</h1>
            <p className="ag-lead">{about.length ? firstSentence(site.settings.about) : "Имоти с видео, всички снимки и заявка за оглед с един клик."}</p>
            <ul className="ag-stats">
              <li>
                <strong>{site.active.length}</strong>
                <span>{site.active.length === 1 ? "имот" : "имота"} в момента</span>
              </li>
              {videos > 0 && (
                <li>
                  <strong>{videos}</strong>
                  <span>с видео</span>
                </li>
              )}
              {site.agents.length > 0 && (
                <li>
                  <strong>{site.agents.length}</strong>
                  <span>{site.agents.length === 1 ? "брокер" : "брокери"}</span>
                </li>
              )}
              {site.closed.length > 0 && (
                <li>
                  <strong>{site.closed.length}</strong>
                  <span>наскоро сделки</span>
                </li>
              )}
            </ul>
            <div className="ag-cta">
              <a className="pp-btn" href="#imoti">
                Вижте имотите
              </a>
              {tel && (
                <a className="pp-btn pp-ghost" href={`tel:${tel}`}>
                  <Icon name="phone" size={17} /> Обадете се
                </a>
              )}
            </div>
          </div>
          {collage.length > 0 && (
            <div className={`ag-collage n${collage.length}`}>
              {collage.map((c, i) => (
                <a key={c.code} href={`/i/${c.code}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/pages/${c.code}/photo/0`} alt={c.title} loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} />
                  <span className="ag-tag">{[c.price, c.place].filter(Boolean).join(" · ") || c.title}</span>
                </a>
              ))}
            </div>
          )}
        </section>

        <section className="ag-section" id="imoti">
          <div className="ag-head">
            <div>
              <h2>Имоти</h2>
              <p>{site.active.length ? `${plural(site.active.length, "имот", "имота")} за продажба и наем` : "В момента няма публикувани имоти."}</p>
            </div>
          </div>
          {site.active.length > 0 && <Listings cards={site.active} />}
        </section>

        {site.agents.length > 0 && (
          <section className="ag-section" id="ekip">
            <div className="ag-head">
              <div>
                <h2>Нашият екип</h2>
                <p>Обадете се директно на брокера, който води имота.</p>
              </div>
            </div>
            <div className="ag-team">
              {site.agents.map((p) => (
                <a key={p.id} className="ag-person" href={agentPath(site.slug, p.key)}>
                  <Avatar id={p.id} name={p.name} photo={p.photo} size={96} />
                  <strong>{p.name}</strong>
                  <span>{plural(p.count, "имот", "имота")}</span>
                  <span>{p.phone}</span>
                </a>
              ))}
            </div>
          </section>
        )}

        {site.closed.length > 0 && (
          <section className="ag-section">
            <div className="ag-head">
              <div>
                <h2>Наскоро продадени и отдадени</h2>
                <p>Сделки от последните три месеца.</p>
              </div>
            </div>
            <div className="pc-grid pc-closed">
              {site.closed.map((c) => (
                <PropCard key={c.code} c={c} />
              ))}
            </div>
          </section>
        )}

        {(about.length > 0 || tel) && (
          <section className="ag-section" id="za-nas">
            <div className="ag-about">
              <div className="ag-about-text">
                <div className="ag-head">
                  <h2>За нас</h2>
                </div>
                {about.length ? about.map((p, i) => <p key={i}>{p}</p>) : <p>{site.name} – агенция за недвижими имоти.</p>}
              </div>
              <aside className="ag-contact">
                {site.logo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="pp-logo" src={site.logo} alt="" />
                )}
                <strong>{site.name}</strong>
                {site.cities.length > 0 && <span className="pp-muted">{site.cities.join(", ")}</span>}
                {tel && (
                  <a className="pp-btn" href={`tel:${tel}`}>
                    <Icon name="phone" size={17} /> {site.phone}
                  </a>
                )}
              </aside>
            </div>
          </section>
        )}
      </main>

      <PublicFoot name={site.name} phone={site.phone} site={null} />
      {tel && (
        <nav className="pp-bar" aria-label="Контакт">
          <div className="pp-bar-price">
            <strong>{site.name}</strong>
            <span>{plural(site.active.length, "имот", "имота")}</span>
          </div>
          <a className="pp-btn" href={`tel:${tel}`}>
            <Icon name="phone" size={17} /> Обадете се
          </a>
        </nav>
      )}
    </div>
  );
}
