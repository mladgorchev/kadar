import "@/app/landing.css";
import "@/app/blog/blog.css";
import { APP_NAME } from "@/lib/brand";
import { dateBg } from "@/lib/blog";
import { getLegal } from "@/lib/legal";
import { breadcrumbs, JsonLd, organization, webPage, website } from "@/lib/seo";
import { SiteFooter, SiteHeader } from "./Site";

/** Общи условия and Политика за поверителност: the blog's article layout, with the date of the last change. */
export async function LegalPage({ slug }: { slug: "usloviya" | "poveritelnost" }) {
  const doc = await getLegal(slug);
  return (
    <div className="sx">
      <JsonLd graph={[organization(), website(), webPage(`/${slug}`, `${doc.title} – ${APP_NAME}`, doc.description), breadcrumbs([{ name: APP_NAME, path: "/" }, { name: doc.title, path: `/${slug}` }])]} />
      <SiteHeader />
      <main>
        <article className="bl-article">
          <div className="sx-wrap narrow">
            <h1>{doc.title}</h1>
            {doc.updated && <div className="bl-meta">В сила от {dateBg(doc.updated)}</div>}
            <div className="bl-body" dangerouslySetInnerHTML={{ __html: doc.html }} />
          </div>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
