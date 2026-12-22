import type { Metadata } from "next";
import "../landing.css";
import "./blog.css";
import { APP_NAME } from "@/lib/brand";
import { dateBg, getPosts } from "@/lib/blog";
import { Arrow, SiteFooter, SiteHeader } from "@/components/Site";
import { breadcrumbs, IDS, JsonLd, organization, pageMeta, SITE, webPage, website } from "@/lib/seo";

const DESCRIPTION = "Практични съвети за брокери: видео за обявите, снимки, текстове и социални мрежи.";

// Re-checked every hour, so a scheduled post is listed on its day.
export const revalidate = 3600;

export const metadata: Metadata = pageMeta({ title: `Блог – ${APP_NAME}`, description: DESCRIPTION, path: "/blog", shareTitle: `Блогът на ${APP_NAME}` });

export default async function Blog() {
  const posts = await getPosts();
  return (
    <div className="sx">
      <JsonLd
        graph={[
          organization(),
          website(),
          {
            ...webPage("/blog", `Блог – ${APP_NAME}`, DESCRIPTION, "Blog"),
            publisher: { "@id": IDS.org },
            blogPost: posts.map((p) => ({ "@type": "BlogPosting", headline: p.title, description: p.description, datePublished: p.date, url: `${SITE}/blog/${p.slug}` })),
          },
          breadcrumbs([{ name: APP_NAME, path: "/" }, { name: "Блог", path: "/blog" }]),
        ]}
      />
      <SiteHeader active="blog" />
      <main>
        <section className="sx-page-head">
          <div className="sx-wrap">
            <p className="sx-eyebrow">Блог</p>
            <h1>Съвети за обявите Ви</h1>
            <p className="sx-lead">Как да покажете имота по-добре: видео, снимки, текстове и социални мрежи.</p>
          </div>
        </section>
        <section className="sx-section" style={{ paddingTop: 8 }}>
          <div className="sx-wrap">
            {posts.length === 0 && <p>Скоро.</p>}
            <div className="bl-list">
              {posts.map((p, i) => (
                <a key={p.slug} href={`/blog/${p.slug}`} className={`bl-card${i === 0 ? " first" : ""}`}>
                  {p.art && <img className="bl-art" src={p.art} alt="" width={800} height={500} loading={i < 2 ? "eager" : "lazy"} />}
                  <div className="bl-meta">{dateBg(p.date)} · {p.minutes} мин. четене</div>
                  <h2>{p.title}</h2>
                  <p>{p.description}</p>
                  <span className="bl-read">Прочетете <Arrow /></span>
                </a>
              ))}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
