import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "../../landing.css";
import "../blog.css";
import { APP_NAME } from "@/lib/brand";
import { dateBg, getPost, getPosts, isOut } from "@/lib/blog";
import { TRIAL_DAYS } from "@/lib/plans";
import { Arrow, SIGNUP_URL, SiteFooter, SiteHeader } from "@/components/Site";
import { breadcrumbs, IDS, JsonLd, organization, pageMeta, SITE, website } from "@/lib/seo";

export const dynamicParams = false;
// Re-checked every hour, so a scheduled post comes out on its day without a new deploy.
export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getPosts(true)).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = await getPost((await params).slug);
  if (!post || !isOut(post)) return {};
  return pageMeta({ title: `${post.title} – ${APP_NAME}`, description: post.description, path: `/blog/${post.slug}`, type: "article", published: post.date, shareTitle: post.title });
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const post = await getPost((await params).slug);
  if (!post || !isOut(post)) notFound();
  const more = (await getPosts()).filter((p) => p.slug !== post.slug).slice(0, 3);
  return (
    <div className="sx">
      <JsonLd
        graph={[
          organization(),
          website(),
          {
            "@type": "BlogPosting",
            "@id": `${SITE}/blog/${post.slug}#article`,
            headline: post.title,
            description: post.description,
            datePublished: post.date,
            dateModified: post.date,
            inLanguage: "bg",
            url: `${SITE}/blog/${post.slug}`,
            mainEntityOfPage: `${SITE}/blog/${post.slug}`,
            image: `${SITE}/blog/${post.slug}/opengraph-image`,
            wordCount: post.words,
            timeRequired: `PT${post.minutes}M`,
            author: { "@id": IDS.org },
            publisher: { "@id": IDS.org },
            isPartOf: { "@id": `${SITE}/blog#webpage` },
          },
          breadcrumbs([{ name: APP_NAME, path: "/" }, { name: "Блог", path: "/blog" }, { name: post.title, path: `/blog/${post.slug}` }]),
        ]}
      />
      <SiteHeader active="blog" />
      <main>
        <article className="bl-article">
          <div className="sx-wrap narrow">
            <a className="bl-back" href="/blog">← Блог</a>
            <h1>{post.title}</h1>
            <div className="bl-meta">{dateBg(post.date)} · {post.minutes} мин. четене</div>
            {post.art && <img className="bl-hero-art" src={post.art} alt="" width={800} height={500} fetchPriority="high" />}
            <div className="bl-body" dangerouslySetInnerHTML={{ __html: post.html }} />
          </div>
        </article>
        {more.length > 0 && (
          <section className="bl-more">
            <div className="sx-wrap">
              <h2>Още от блога</h2>
              <div className="bl-more-list">
                {more.map((p) => (
                  <a key={p.slug} href={`/blog/${p.slug}`} className="bl-card">
                    {p.art && <img className="bl-art" src={p.art} alt="" width={800} height={500} loading="lazy" />}
                    <div className="bl-meta">{p.minutes} мин. четене</div>
                    <h3>{p.title}</h3>
                    <span className="bl-read">Прочетете <Arrow /></span>
                  </a>
                ))}
              </div>
            </div>
          </section>
        )}
        <section className="sx-cta">
          <div className="sx-wrap narrow center">
            <h2>{post.cta?.title || "Видео, банери и текстове за обявата, с AI асистент"}</h2>
            <p>{post.cta?.text ? `${post.cta.text} ` : ""}Опитайте {TRIAL_DAYS} дни безплатно, с всичко. Без карта.</p>
            <div className="sx-actions center">
              <a className="btn cta sx-big" href={SIGNUP_URL}>Започнете безплатно</a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
