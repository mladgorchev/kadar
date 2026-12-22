import { ogImage, OG_ALT, OG_SIZE } from "@/lib/og";
import { FREE_START, PAID_PLANS } from "@/lib/plans";

export const alt = OG_ALT;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogImage({ kicker: "Цени", title: `Плащате за имотите, не за всяко видео. От €${PAID_PLANS.agent.priceEur} на месец`, note: `${FREE_START} имота безплатно, без карта` });
}
