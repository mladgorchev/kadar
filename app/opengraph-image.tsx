import { ogImage, OG_ALT, OG_SIZE } from "@/lib/og";
import { FREE_START } from "@/lib/plans";

export const alt = OG_ALT;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogImage({ kicker: "За брокери на имоти", title: "AI асистент за обявите на имоти", note: `Първите ${FREE_START} имота са безплатни` });
}
