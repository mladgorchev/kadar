import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "../../landing.css";
import "../blog.css";
import { APP_NAME } from "@/lib/brand";
import { dateBg, getPost, getPosts } from "@/lib/blog";
import { FREE_START } from "@/lib/plans";
import { SIGNUP_URL, SiteFooter, SiteHeader } from "@/components/Site";

export const dynamicParams = false;

export async function generateStaticParams() {
  return (await getPosts()).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = await getPost((await params).slug);
  if (!post) return {};
  return {
    title: `${post.title} – ${APP_NAME}`,
    description: post.description,
    openGraph: { title: post.title, description: post.description, type: "article", publishedTime: post.date },
  };
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const post = await getPost((await params).slug);
  if (!post) notFound();
  return (
    <div className="sx">
      <SiteHeader active="blog" />
      <main>
        <article className="bl-article">
          <div className="sx-wrap narrow">
            <a className="bl-back" href="/blog">← Блог</a>
            <h1>{post.title}</h1>
            <div className="bl-meta">{dateBg(post.date)} · {post.minutes} мин. четене</div>
            <div className="bl-body" dangerouslySetInnerHTML={{ __html: post.html }} />
          </div>
        </article>
        <section className="sx-cta">
          <div className="sx-wrap narrow center">
            <h2>Видео за обявата Ви за минута</h2>
            <p>Първите {FREE_START} имота са безплатни. Без карта.</p>
            <div className="sx-actions center">
              <a className="btn cta sx-big" href={SIGNUP_URL}>Създайте първото видео</a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
