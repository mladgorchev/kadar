import { getPost, getPosts } from "@/lib/blog";
import { ogImage, OG_ALT, OG_SIZE } from "@/lib/og";

export const alt = OG_ALT;
export const size = OG_SIZE;
export const contentType = "image/png";

export async function generateStaticParams() {
  return (await getPosts()).map((p) => ({ slug: p.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const post = await getPost((await params).slug);
  return ogImage({ kicker: "Блог", title: post?.title ?? "Блог", art: post?.art });
}
