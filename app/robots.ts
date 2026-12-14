import type { MetadataRoute } from "next";

const SITE = (process.env.SITE_URL || "https://ogledom.bg").replace(/\/$/, "");

/** The app, sign-in and the API stay out of search results. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/app", "/api/", "/login", "/invite/"] },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
