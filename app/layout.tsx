import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import "./globals.css";
import { APP_NAME } from "@/lib/brand";

const onest = Onest({ subsets: ["latin", "cyrillic"], display: "swap", variable: "--font" });

const APP = APP_NAME;

export const metadata: Metadata = {
  title: `${APP} – видео за обявата за минута`,
  description: "Качете снимките на имота и получете кратко видео с глас и субтитри за imot.bg, alo.bg и социалните мрежи.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bg" className={onest.variable}>
      <body>{children}</body>
    </html>
  );
}
