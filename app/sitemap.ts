import type { MetadataRoute } from "next";
import { getPosts } from "@/lib/blog";
import { FEATURES } from "@/lib/features";

import { SITE } from "@/lib/seo";

// Re-checked every hour, so a scheduled post is listed on its day.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await getPosts();
  return [
    { url: `${SITE}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE}/vazmozhnosti`, changeFrequency: "monthly", priority: 0.8 },
    ...FEATURES.map((f) => ({ url: `${SITE}/vazmozhnosti/${f.slug}`, changeFrequency: "monthly" as const, priority: 0.7 })),
    { url: `${SITE}/proba`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE}/ceni`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE}/blog`, changeFrequency: "weekly", priority: 0.6 },
    ...posts.map((p) => ({ url: `${SITE}/blog/${p.slug}`, lastModified: p.date, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}
