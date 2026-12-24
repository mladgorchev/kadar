import { APP_NAME } from "./brand";
import { CREDIT_PACKS, PAID_PLANS, TRIAL_DAYS, TRIAL_PROPERTIES } from "./plans";

/** The public site's address, without a trailing slash. */
export const SITE = (process.env.SITE_URL || "https://ogledom.bg").replace(/\/$/, "");

export const SITE_DESCRIPTION =
  "AI асистент за брокери и агенции: видео с глас, банери, текстове и публикуване във Facebook, Instagram и TikTok за всяка обява, от истинските снимки и с Вашето лого.";

const CONTACT = process.env.CONTACT_EMAIL?.trim() || process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "";

/** Stable ids, so pages can point at the same organisation, site and product. */
export const IDS = {
  org: `${SITE}/#organization`,
  site: `${SITE}/#website`,
  app: `${SITE}/#software`,
};

export const organization = () => ({
  "@type": "Organization",
  "@id": IDS.org,
  name: APP_NAME,
  alternateName: "Ogledom",
  url: `${SITE}/`,
  logo: { "@type": "ImageObject", url: `${SITE}/icon-512.png`, width: 512, height: 512 },
  ...(CONTACT ? { email: CONTACT, contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: CONTACT, availableLanguage: ["bg", "en"] } } : {}),
});

export const website = () => ({
  "@type": "WebSite",
  "@id": IDS.site,
  url: `${SITE}/`,
  name: APP_NAME,
  alternateName: "Ogledom",
  description: SITE_DESCRIPTION,
  inLanguage: "bg",
  publisher: { "@id": IDS.org },
});

/** The product with its plans as offers. Prices are monthly and without VAT. */
export const software = () => ({
  "@type": "SoftwareApplication",
  "@id": IDS.app,
  name: APP_NAME,
  url: `${SITE}/`,
  description: SITE_DESCRIPTION,
  applicationCategory: "BusinessApplication",
  applicationSubCategory: "Видео за обяви за имоти",
  featureList: [
    "Вертикално видео 9:16 от снимките на имота",
    "Глас на български или английски",
    "Субтитри дума по дума",
    "Цена, площ, стаи и квартал на екрана",
    "Лого, цветове и телефон на агенцията",
    "Текст за публикуване с хаштагове",
    "Банери „Нова оферта“, „Намалена цена“, „Продаден“ и други",
  ],
  operatingSystem: "Web",
  inLanguage: "bg",
  image: `${SITE}/opengraph-image`,
  publisher: { "@id": IDS.org },
  offers: [
    { "@type": "Offer", name: "Пробен период", price: 0, priceCurrency: "EUR", url: `${SITE}/ceni`, description: `${TRIAL_DAYS} дни, до ${TRIAL_PROPERTIES} имота, всичко включено` },
    { "@type": "Offer", name: "Имот", price: CREDIT_PACKS.one.eur, priceCurrency: "EUR", url: `${SITE}/ceni`, description: "Един имот без абонамент" },
    ...Object.values(PAID_PLANS).map((p) => ({
      "@type": "Offer",
      name: p.label,
      price: p.priceEur,
      priceCurrency: "EUR",
      url: `${SITE}/ceni`,
      description: `До ${p.limit} имота на месец`,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: p.priceEur,
        priceCurrency: "EUR",
        valueAddedTaxIncluded: false,
        referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "MON" },
      },
    })),
  ],
});

export const faqPage = (url: string, items: { q: string; a: string }[]) => ({
  "@type": "FAQPage",
  "@id": `${url}#faq`,
  url,
  inLanguage: "bg",
  mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
});

export const breadcrumbs = (items: { name: string; path: string }[]) => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: `${SITE}${it.path}` })),
});

export const webPage = (path: string, name: string, description: string, type = "WebPage") => ({
  "@type": type,
  "@id": `${SITE}${path}#webpage`,
  url: `${SITE}${path}`,
  name,
  description,
  inLanguage: "bg",
  isPartOf: { "@id": IDS.site },
});

/** A <script type="application/ld+json"> with the given nodes in one @graph. */
export function JsonLd({ graph }: { graph: object[] }) {
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

/** Title, description, canonical address and share texts for a public page. */
export function pageMeta(o: { title: string; description: string; path: string; type?: "website" | "article"; published?: string; shareTitle?: string }) {
  const shareTitle = o.shareTitle ?? o.title;
  return {
    title: o.title,
    description: o.description,
    alternates: { canonical: o.path },
    openGraph: {
      title: shareTitle,
      description: o.description,
      url: o.path,
      siteName: APP_NAME,
      locale: "bg_BG",
      type: o.type ?? "website",
      ...(o.published ? { publishedTime: o.published } : {}),
    },
    twitter: { card: "summary_large_image" as const, title: shareTitle, description: o.description },
  };
}
