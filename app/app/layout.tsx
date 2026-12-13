import type { Metadata } from "next";
import "../admin.css";
import { APP_NAME } from "@/lib/brand";

const APP = APP_NAME;

export const metadata: Metadata = {
  title: `Създай видео – ${APP}`,
  robots: { index: false },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return children;
}
