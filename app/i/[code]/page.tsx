import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { formatPrice, formatSize, placeLine } from "@/lib/format";
import { agentPath, fontCss, getAgencySite, sitePath } from "@/lib/sites";
import { countView, getPublicPage, tourEmbed } from "@/lib/pages";
import { propertyTitle } from "@/lib/properties";
import { Gallery, ReadMore, ShareButton } from "./Gallery";
import { Avatar, Icon, type IconName, PropCard, PublicFoot, statusLabel } from "../ui";
import { LeadForm } from "./LeadForm";
import "../page.css";

export const dynamic = "force-dynamic";

const load = cache((code: string) => getPublicPage(code).catch(() => null));

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const page = await load(code);
  if (!page) return { title: "Страницата не е намерена", robots: { index: false } };
  const d = page.data;
  const title = propertyTitle(d);
  const place = placeLine(d);
  const price = page.settings.showPrice ? formatPrice(d.priceEur) : "";
  const desc = [place, formatSize(d.sizeM2), d.rooms, price].filter(Boolean).join(" · ");
  const full = [title, place].filter(Boolean).join(", ") + (page.agency?.name ? ` | ${page.agency.name}` : "");
  return {
    title: { absolute: full },
    description: desc,
    // Shared by link and QR code, not listed in search: the agency's own listing, not ours to index.
    robots: { index: false, follow: false },
    openGraph: { title: full, description: desc, type: "website", images: page.photos.length ? [{ url: `/api/pages/${code}/photo/0` }] : [] },
    twitter: { card: "summary_large_image", title: full, description: desc },
  };
}

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|viber|telegram|preview|headless/i;

export default async function PropertyPublicPage({ params }: Props) {
  const { code } = await params;
  const page = await load(code);
  if (!page) notFound();
  const ua = (await headers()).get("user-agent") ?? "";
  if (!BOT.test(ua)) await countView(code).catch(() => {});

  const d = page.data;
  const a = page.agency;
  const brand = a?.brandColor || "#1e5aa8";
  const accent = a?.accentColor || brand;
  const font = fontCss(a?.font ?? "default");
  const title = propertyTitle(d);
  const place = placeLine(d);
  const showPrice = page.settings.showPrice;
  const rent = d.deal === "rent";
  const price = showPrice && d.priceEur ? formatPrice(d.priceEur) + (rent ? " / месец" : "") : "";
  const status = d.status ?? "active";
  const label = statusLabel(status, d.type);
  const oldPrice = status === "reduced" && showPrice && d.oldPrice ? formatPrice(d.oldPrice) : "";
  const closed = status === "sold" || status === "rented";
  const perM2 = showPrice && !rent && d.priceEur && d.sizeM2 ? formatPrice(d.priceEur / d.sizeM2) : "";
  const facts: { icon: IconName; label: string; value: string }[] = [
    { icon: "area" as const, label: "Площ", value: formatSize(d.sizeM2) },
    { icon: "rooms" as const, label: "Стаи", value: d.rooms.trim() },
    { icon: "floor" as const, label: "Етаж", value: d.floor.trim() },
    { icon: "build" as const, label: "Строителство", value: d.construction.trim() },
    { icon: "euro" as const, label: "Цена на м²", value: perM2 },
  ].filter((f) => f.value);
  const tour = page.settings.tourUrl;
  const embed = tour ? tourEmbed(tour) : null;
  const video = page.settings.showVideo && page.videoJobId ? `/api/pages/${code}/video` : null;
  const phone = a?.phone.trim() ?? "";
  const tel = phone.replace(/[^\d+]/g, "");
  const paragraphs = d.description
    .split(/\n\s*\n|\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const site = page.siteSlug ? sitePath(page.siteSlug) : null;
  // „Още имоти“: up to three other properties of the agency, when its page is on.
  const more = page.agencyId && site ? await getAgencySite({ agencyId: page.agencyId }).catch(() => null) : null;
  const others = (more?.active ?? []).filter((c) => c.code !== code).slice(0, 3);
  const agentLink = site && page.agentId && more?.agents.some((x) => x.id === page.agentId) ? agentPath(page.siteSlug!, page.agentId.slice(0, 8)) : null;
  const who = a?.agent || a?.name || "";
  const style = {
    "--pp-brand": brand,
    "--pp-accent": accent,
    "--pp-head": `"pp-head", var(--font), system-ui, sans-serif`,
    "--pp-head-weight": font.weight,
  } as React.CSSProperties;

  return (
    <div className="pp" style={style}>
      <style>{font.face}</style>
      <header className="pp-top">
        <div className="pp-wrap pp-top-in">
          <a className="pp-brandlink" href={site ?? undefined}>
            {a?.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="pp-logo" src={a.logo} alt={a.name || "Лого"} />
            ) : (
              <span className="pp-name">{a?.name || ""}</span>
            )}
          </a>
          <nav className="pp-top-nav">
            {site && (
              <a className="pp-top-link" href={site}>
                Всички имоти
              </a>
            )}
            {tel && (
              <a className="pp-btn pp-call-top" href={`tel:${tel}`}>
                <Icon name="phone" size={17} /> {phone}
              </a>
            )}
          </nav>
        </div>
      </header>

      <main className="pp-wrap">
        <div className="pp-titlebar">
          <div>
            <h1>{title}</h1>
            <p className="pp-sub">
              {place && (
                <span>
                  <Icon name="pin" size={16} /> {place}
                </span>
              )}
              {page.ref && <span>№ {page.ref}</span>}
            </p>
          </div>
          <ShareButton title={title} />
        </div>

        <Gallery code={code} count={page.photos.length} title={title} label={label} status={status} video={!!video} />

        <div className="pp-cols">
          <div className="pp-main">
            <section className="pp-section pp-overview">
              <h2>
                {[d.type.trim() || "Имот", place ? `в ${place}` : ""]
                  .filter(Boolean)
                  .join(" ")
                  .replace(/^./, (c) => c.toUpperCase())}
              </h2>
              {facts.length > 0 && (
                <ul className="pp-facts">
                  {facts.map((f) => (
                    <li key={f.label}>
                      <Icon name={f.icon} size={22} />
                      <span>
                        <small>{f.label}</small>
                        <strong>{f.value}</strong>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {who && (
              <section className="pp-section pp-host">
                {a?.agent && page.agentId ? (
                  <Avatar id={page.agentId} name={a.agent} photo={page.agentPhoto} size={52} />
                ) : a?.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="pp-host-logo" src={a.logo} alt="" />
                ) : null}
                <div>
                  <strong>{a?.agent ? `Брокер: ${a.agent}` : `Предлага ${a?.name}`}</strong>
                  <span>{a?.agent ? a?.name : "Агенция за недвижими имоти"}</span>
                </div>
              </section>
            )}

            {paragraphs.length > 0 && (
              <section className="pp-section">
                <h2>За имота</h2>
                <ReadMore paragraphs={paragraphs} />
              </section>
            )}

            {video && (
              <section className="pp-section" id="video">
                <h2>Видео</h2>
                <div className="pp-video-wrap">
                  <video
                    className="pp-video"
                    src={video}
                    controls
                    playsInline
                    preload="metadata"
                    poster={page.photos.length ? `/api/pages/${code}/photo/0` : undefined}
                  />
                </div>
              </section>
            )}

            {tour && (
              <section className="pp-section">
                <h2>3D разходка</h2>
                {embed && (
                  <div className="pp-tour">
                    <iframe
                      src={embed}
                      title={`3D разходка: ${title}`}
                      allow="fullscreen; xr-spatial-tracking; gyroscope; accelerometer"
                      allowFullScreen
                      loading="lazy"
                    />
                  </div>
                )}
                <a className="pp-btn pp-ghost" href={tour} target="_blank" rel="noopener noreferrer nofollow">
                  <Icon name="cube" size={18} /> {embed ? "Отвори на цял екран" : "Разгледайте имота в 3D"}
                </a>
              </section>
            )}

            {place && (
              <section className="pp-section">
                <h2>Къде се намира</h2>
                <p className="pp-where">
                  <Icon name="pin" size={20} /> {place}
                </p>
                <p className="pp-muted">Точният адрес се казва при оглед.</p>
              </section>
            )}

            {who && (
              <section className="pp-section pp-agent">
                <h2>{a?.agent ? "Вашият брокер" : "Агенцията"}</h2>
                <div className="pp-agent-card">
                  {a?.agent && page.agentId ? (
                    <Avatar id={page.agentId} name={a.agent} photo={page.agentPhoto} size={84} />
                  ) : a?.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="pp-agent-logo" src={a.logo} alt="" />
                  ) : null}
                  <div className="pp-agent-info">
                    <strong>{who}</strong>
                    {a?.agent && <span>{a.name}</span>}
                    <div className="pp-agent-actions">
                      {tel && (
                        <a className="pp-btn" href={`tel:${tel}`}>
                          <Icon name="phone" size={17} /> {phone}
                        </a>
                      )}
                      {(agentLink || site) && (
                        <a className="pp-btn pp-ghost" href={agentLink ?? site!}>
                          {agentLink ? "Всички имоти на брокера" : "Всички имоти на агенцията"}
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}
          </div>

          <aside className="pp-side" id="ogled">
            <section className="pp-book">
              {price ? (
                <p className="pp-book-price">
                  <strong>{price}</strong>
                  {oldPrice && <s>{oldPrice}</s>}
                </p>
              ) : (
                <p className="pp-book-price">
                  <strong className="pp-ask">Цена при запитване</strong>
                </p>
              )}
              {perM2 && <p className="pp-book-sub">{perM2} на м²</p>}
              <h2>{closed ? "Търсите подобен имот?" : "Заявете оглед"}</h2>
              <p className="pp-muted">
                {closed
                  ? `Този имот вече е ${status === "sold" ? "продаден" : "отдаден"}. Оставете телефон и ${a?.name ? `„${a.name}“` : "агенцията"} ще Ви предложи подобни.`
                  : `Оставете телефон и ${a?.agent || (a?.name ? `„${a.name}“` : "агенцията")} ще Ви се обади.`}
              </p>
              <LeadForm code={code} agency={a?.name ?? ""} />
              {tel && (
                <a className="pp-book-call" href={`tel:${tel}`}>
                  или се обадете: <strong>{phone}</strong>
                </a>
              )}
            </section>
          </aside>
        </div>

        {others.length > 0 && (
          <section className="pp-more-list">
            <div className="pp-more-head">
              <h2>Още имоти от {a?.name}</h2>
              <a href={site!}>
                Всички {more!.active.length} <Icon name="arrow" size={16} />
              </a>
            </div>
            <div className="pc-grid">
              {others.map((c) => (
                <PropCard key={c.code} c={c} />
              ))}
            </div>
          </section>
        )}
      </main>

      <PublicFoot name={a?.name ?? ""} phone={a?.phone ?? ""} site={site} />

      {/* Phones: the price and the request stay in reach. */}
      <nav className="pp-bar" aria-label="Контакт">
        <div className="pp-bar-price">
          {price ? <strong>{price}</strong> : <strong>{title}</strong>}
          {place && <span>{place}</span>}
        </div>
        {tel && (
          <a className="pp-round" href={`tel:${tel}`} aria-label={`Обадете се: ${phone}`}>
            <Icon name="phone" size={20} />
          </a>
        )}
        <a className="pp-btn" href="#ogled">
          {closed ? "Подобни имоти" : "Заявете оглед"}
        </a>
      </nav>
    </div>
  );
}
