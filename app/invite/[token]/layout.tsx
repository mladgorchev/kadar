import type { Metadata } from "next";
import "../../admin.css";
import { APP_NAME } from "@/lib/brand";

const APP = APP_NAME;

export const metadata: Metadata = { title: `Покана – ${APP}`, robots: { index: false } };

export default function InviteLayout({ children }: { children: React.ReactNode }) {
  return children;
}
