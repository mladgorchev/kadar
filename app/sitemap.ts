import type { MetadataRoute } from "next";
import { getPosts } from "@/lib/blog";

import { SITE } from "@/lib/seo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await getPosts();
  return [
    { url: `${SITE}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE}/ceni`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE}/blog`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE}/usloviya`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE}/poveritelnost`, changeFrequency: "yearly", priority: 0.2 },
    ...posts.map((p) => ({ url: `${SITE}/blog/${p.slug}`, lastModified: p.date, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}
