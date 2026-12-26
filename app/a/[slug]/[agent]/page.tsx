import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { agentPath, fontCss, getAgencySite, sitePath } from "@/lib/sites";
import { Avatar, Icon, PropCard, PublicFoot } from "../../../i/ui";
import "../../../i/page.css";

export const dynamic = "force-dynamic";

const load = cache(async (slug: string, key: string) => {
  if (!/^[0-9a-f]{8}$/.test(key)) return null;
  const site = await getAgencySite({ slug }).catch(() => null);
  const agent = site?.agents.find((a) => a.key === key);
  return site && agent ? { site, agent } : null;
});

type Props = { params: Promise<{ slug: string; agent: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, agent } = await params;
  const r = await load(slug, agent);
  if (!r) return { title: "Страницата не е намерена", robots: { index: false } };
  const title = `${r.agent.name} – брокер в ${r.site.name}`;
  const desc = `${r.agent.count} ${r.agent.count === 1 ? "имот" : "имота"} с видео и снимки. Телефон: ${r.agent.phone}.`;
  return {
    title: { absolute: title },
    description: desc,
    alternates: { canonical: agentPath(r.site.slug, r.agent.key) },
    robots: r.site.settings.index ? undefined : { index: false, follow: false },
    openGraph: { title, description: desc, type: "profile" },
  };
}

export default async function AgentPage({ params }: Props) {
  const { slug, agent } = await params;
  const r = await load(slug, agent);
  if (!r) notFound();
  const { site, agent: p } = r;
  const font = fontCss(site.font);
  const tel = p.phone.replace(/[^\d+]/g, "");
  const cards = site.active.filter((c) => c.agentId === p.id);
  const done = site.closed.filter((c) => c.agentId === p.id);
  const style = {
    "--pp-brand": site.brandColor,
    "--pp-accent": site.accentColor || site.brandColor,
    "--pp-head": `"pp-head", var(--font), system-ui, sans-serif`,
    "--pp-head-weight": font.weight,
  } as React.CSSProperties;

  return (
    <div className="pp" style={style}>
      <style>{font.face}</style>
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
            <a className="pp-top-link" href={sitePath(site.slug)}>
              Всички имоти
            </a>
            {tel && (
              <a className="pp-btn pp-call-top" href={`tel:${tel}`}>
                <Icon name="phone" size={17} /> {p.phone}
              </a>
            )}
          </nav>
        </div>
      </header>
      <main className="pp-wrap">
        <a className="ap-back" href={sitePath(site.slug)}>
          ← {site.name}
        </a>
        <section className="ap-hero">
          <Avatar id={p.id} name={p.name} photo={p.photo} size={132} />
          <div>
            <h1>{p.name}</h1>
            <p>Брокер в {site.name}</p>
            <div className="ag-cta">
              {tel && (
                <a className="pp-btn" href={`tel:${tel}`}>
                  <Icon name="phone" size={17} /> {p.phone}
                </a>
              )}
            </div>
          </div>
        </section>
        <section className="ag-section">
          <div className="ag-head">
            <div>
              <h2>Имоти на {p.name.split(" ")[0]}</h2>
              <p>
                {cards.length} {cards.length === 1 ? "имот" : "имота"} в момента
              </p>
            </div>
          </div>
          <div className="pc-grid">
            {cards.map((c, i) => (
              <PropCard key={c.code} c={c} eager={i < 3} />
            ))}
          </div>
        </section>
        {done.length > 0 && (
          <section className="ag-section">
            <div className="ag-head">
              <h2>Наскоро продадени и отдадени</h2>
            </div>
            <div className="pc-grid pc-closed">
              {done.map((c) => (
                <PropCard key={c.code} c={c} />
              ))}
            </div>
          </section>
        )}
      </main>
      <PublicFoot name={site.name} phone={site.phone} site={sitePath(site.slug)} />
      {tel && (
        <nav className="pp-bar" aria-label="Контакт">
          <div className="pp-bar-price">
            <strong>{p.name}</strong>
            <span>{site.name}</span>
          </div>
          <a className="pp-btn" href={`tel:${tel}`}>
            <Icon name="phone" size={17} /> Обадете се
          </a>
        </nav>
      )}
    </div>
  );
}
