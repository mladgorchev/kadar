import { ogImage, OG_ALT, OG_SIZE } from "@/lib/og";
import { PAID_PLANS, TRIAL_DAYS } from "@/lib/plans";

export const alt = OG_ALT;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogImage({ kicker: "Цени", title: `Плащате за имотите, не за всяко видео. От ${PAID_PLANS.start.priceEur} € на месец`, note: `${TRIAL_DAYS} дни безплатно, без карта` });
}
