import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { APP_NAME } from "@/lib/brand";
import { getLegal } from "@/lib/legal";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const d = await getLegal("poveritelnost");
  return pageMeta({ title: `${d.title} – ${APP_NAME}`, description: d.description, path: "/poveritelnost" });
}

export default function Page() {
  return <LegalPage slug="poveritelnost" />;
}
