import type { Metadata, Viewport } from "next";
import "./globals.css";

const APP = process.env.NEXT_PUBLIC_APP_NAME || "Ogledom";

export const metadata: Metadata = {
  title: `${APP} – видео за обявата за минута`,
  description: "Качете снимките на имота и получете кратко видео с глас и субтитри за imot.bg, alo.bg и социалните мрежи.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bg">
      <body>{children}</body>
    </html>
  );
}
