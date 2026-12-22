import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { CookieNotice } from "@/components/CookieNotice";
import "./globals.css";
import { APP_NAME } from "@/lib/brand";
import { SITE, SITE_DESCRIPTION } from "@/lib/seo";

const onest = Onest({ subsets: ["latin", "cyrillic"], display: "swap", variable: "--font" });

const APP = APP_NAME;

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: `${APP} – AI асистент за обявите на имоти`,
  description: SITE_DESCRIPTION,
  applicationName: APP,
  openGraph: { siteName: APP, locale: "bg_BG", type: "website" },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0e3b2c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bg" className={onest.variable}>
      <body>
        {children}
        <SiteAnalytics />
        <CookieNotice />
      </body>
    </html>
  );
}
