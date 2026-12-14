import { ogImage, OG_ALT, OG_SIZE } from "@/lib/og";

export const alt = OG_ALT;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogImage({ kicker: "Блог", title: "Съвети за брокери: видео, снимки и обяви, които се гледат" });
}
