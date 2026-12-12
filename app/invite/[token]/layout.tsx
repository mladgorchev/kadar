import type { Metadata } from "next";
import "../../admin.css";

const APP = process.env.NEXT_PUBLIC_APP_NAME || "Ogledom";

export const metadata: Metadata = { title: `Покана – ${APP}`, robots: { index: false } };

export default function InviteLayout({ children }: { children: React.ReactNode }) {
  return children;
}
