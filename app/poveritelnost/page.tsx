import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { APP_NAME } from "@/lib/brand";
import { getLegal } from "@/lib/legal";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const d = await getLegal("poveritelnost");
  // Not for search results: kept off the index and the sitemap.
  return { ...pageMeta({ title: `${d.title} – ${APP_NAME}`, description: d.description, path: "/poveritelnost" }), robots: { index: false, follow: true } };
}

export default function Page() {
  return <LegalPage slug="poveritelnost" />;
}
