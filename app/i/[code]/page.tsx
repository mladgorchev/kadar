import { statusWord } from "@/lib/banner";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { APP_NAME } from "@/lib/brand";
import { BRAND_FONTS } from "@/lib/fonts";
import { formatPrice, formatSize, placeLine } from "@/lib/format";
import { countView, getPublicPage, tourEmbed } from "@/lib/pages";
import { propertyTitle } from "@/lib/properties";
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
  const fontKey = a?.font && a.font in BRAND_FONTS ? a.font : "default";
  const f = BRAND_FONTS[fontKey];
  const title = propertyTitle(d);
  const place = placeLine(d);
  const price = page.settings.showPrice ? formatPrice(d.priceEur) : "";
  // The property's status: a label on the photos; a cut price shows the old one; sold or let asks for similar ones.
  const status = d.status ?? "active";
  const label = status === "active" ? "" : statusWord(status, d.type).toLowerCase().replace(/^./, (c) => c.toUpperCase());
  const oldPrice = status === "reduced" && page.settings.showPrice && d.oldPrice ? formatPrice(d.oldPrice) : "";
  const closed = status === "sold" || status === "rented";
  const facts = [formatSize(d.sizeM2), d.rooms.trim(), d.floor.trim() ? `етаж ${d.floor.trim()}` : "", d.construction.trim()].filter(Boolean);
  const tour = page.settings.tourUrl;
  const embed = tour ? tourEmbed(tour) : null;
  const video = page.settings.showVideo && page.videoJobId ? `/api/pages/${code}/video` : null;
  const phone = a?.phone.trim() ?? "";
  const tel = phone.replace(/[^\d+]/g, "");
  const paragraphs = d.description.split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean);
  const style = {
    "--pp-brand": brand,
    "--pp-accent": accent,
    "--pp-head": `"pp-head", var(--font), system-ui, sans-serif`,
    "--pp-head-weight": f.bold ? 700 : 400,
  } as React.CSSProperties;

  return (
    <div className="pp" style={style}>
      <style>{`@font-face{font-family:"pp-head";src:url(/api/fonts/${f.file}) format("truetype");font-display:swap;}`}</style>
      <header className="pp-top">
        <div className="pp-wrap pp-top-in">
          {a?.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="pp-logo" src={a.logo} alt={a.name || "Лого"} />
          ) : (
            <span className="pp-name">{a?.name || ""}</span>
          )}
          {tel && (
            <a className="pp-btn pp-call-top" href={`tel:${tel}`}>
              {phone}
            </a>
          )}
        </div>
      </header>

      <main className="pp-wrap">
        {label && <p className={`pp-status pp-${status}`}>{label}</p>}
        {page.photos.length > 0 && (
          <section className="pp-gallery" aria-label="Снимки">
            {page.photos.map((_, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={`/api/pages/${code}/photo/${i}`} alt={`${title}: снимка ${i + 1} от ${page.photos.length}`} loading={i < 2 ? "eager" : "lazy"} />
            ))}
          </section>
        )}
        {page.photos.length > 1 && <p className="pp-hint">{page.photos.length} снимки · плъзнете настрани</p>}

        <section className="pp-head">
          <h1>{title}</h1>
          {place && <p className="pp-place">{place}</p>}
          {price && (
            <p className="pp-price-row">
              <span className="pp-price">{price}</span>
              {oldPrice && <s className="pp-old">{oldPrice}</s>}
            </p>
          )}
          {facts.length > 0 && (
            <ul className="pp-facts">
              {facts.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
          {page.ref && <p className="pp-ref">Реф. № {page.ref}</p>}
        </section>

        <div className="pp-cols">
          <div className="pp-main">
            {video && (
              <section className="pp-card">
                <h2>Видео</h2>
                <video className="pp-video" src={video} controls playsInline preload="metadata" poster={page.photos.length ? `/api/pages/${code}/photo/0` : undefined} />
              </section>
            )}
            {tour && (
              <section className="pp-card">
                <h2>3D разходка</h2>
                {embed ? (
                  <div className="pp-tour">
                    <iframe src={embed} title={`3D разходка: ${title}`} allow="fullscreen; xr-spatial-tracking; gyroscope; accelerometer" allowFullScreen loading="lazy" />
                  </div>
                ) : null}
                <a className="pp-btn pp-ghost" href={tour} target="_blank" rel="noopener noreferrer nofollow">
                  {embed ? "Отвори на цял екран" : "Разгледайте имота в 3D"}
                </a>
              </section>
            )}
            {paragraphs.length > 0 && (
              <section className="pp-card">
                <h2>За имота</h2>
                {paragraphs.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </section>
            )}
          </div>

          <aside className="pp-side" id="ogled">
            <section className="pp-card pp-lead">
              <h2>{closed ? "Търсите подобен имот?" : "Заявете оглед"}</h2>
              <p className="pp-muted">
                {closed
                  ? `Този имот вече е ${status === "sold" ? "продаден" : "отдаден"}. Оставете телефон и ${a?.name ? `„${a.name}“` : "агенцията"} ще Ви предложи подобни.`
                  : `Оставете телефон и ${a?.name ? `„${a.name}“` : "агенцията"} ще Ви се обади.`}
              </p>
              <LeadForm code={code} agency={a?.name ?? ""} />
            </section>
            {(phone || a?.name) && (
              <section className="pp-card pp-contact">
                {a?.name && <p className="pp-contact-name">{a.name}</p>}
                {tel && (
                  <a className="pp-btn" href={`tel:${tel}`}>
                    Обадете се: {phone}
                  </a>
                )}
              </section>
            )}
          </aside>
        </div>
      </main>

      <footer className="pp-foot">
        <a href="/?utm_source=property_page&utm_medium=referral" rel="noopener">
          Страница, създадена с {APP_NAME}
        </a>
      </footer>

      {/* Phones: calling and asking for a viewing stay in reach. */}
      <nav className="pp-bar" aria-label="Контакт">
        {tel && (
          <a className="pp-btn pp-ghost" href={`tel:${tel}`}>
            Обадете се
          </a>
        )}
        <a className="pp-btn" href="#ogled">
          {closed ? "Подобни имоти" : "Заявете оглед"}
        </a>
      </nav>
    </div>
  );
}
