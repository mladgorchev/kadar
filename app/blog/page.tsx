import type { Metadata } from "next";
import "../landing.css";
import "./blog.css";
import { APP_NAME } from "@/lib/brand";
import { dateBg, getPosts } from "@/lib/blog";
import { Arrow, SiteFooter, SiteHeader } from "@/components/Site";

export const metadata: Metadata = {
  title: `Блог – ${APP_NAME}`,
  description: "Практични съвети за брокери: видео за обявите, снимки, текстове и социални мрежи.",
};

export default async function Blog() {
  const posts = await getPosts();
  return (
    <div className="sx">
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
