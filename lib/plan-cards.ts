import { APP_NAME } from "./brand";
import { FREE_MONTHLY, FREE_START, PAID_PLANS, PROPERTY_VIDEOS_CAP, PROPERTY_VIDEOS_DAYS } from "./plans";

/** The plans as people see them: the plan page in the app, the home page and /ceni use the same text. */
export interface PlanCard {
  key: "free" | "agent" | "agency" | "large";
  name: string;
  price: string;
  per: string;
  /** Who it's for, one line. */
  for: string;
  points: string[];
}

export const PLAN_CARDS: PlanCard[] = [
  {
    key: "free",
    name: "Безплатен",
    price: "€0",
    per: "",
    for: "За да опитате",
    points: [`${FREE_START} имота за начало`, `после ${FREE_MONTHLY} нов имот на месец`, `надпис „Създадено с ${APP_NAME}“ в края`],
  },
  {
    key: "agent",
    name: PAID_PLANS.agent.label,
    price: `€${PAID_PLANS.agent.priceEur}`,
    per: "на месец",
    for: "За брокер с няколко обяви",
    points: [`до ${PAID_PLANS.agent.limit} нови имота на месец`, "без надпис", "всичко от безплатния план"],
  },
  {
    key: "agency",
    name: PAID_PLANS.agency.label,
    price: `€${PAID_PLANS.agency.priceEur}`,
    per: "на месец",
    for: "За агенция с екип",
    points: [`до ${PAID_PLANS.agency.limit} нови имота на месец`, "без надпис", "всичко от безплатния план"],
  },
  {
    key: "large",
    name: "Голяма агенция",
    price: "от €99",
    per: "на месец",
    for: "За големи агенции",
    points: ["200 и повече имота на месец", "по договаряне"],
  },
];

/** Questions about prices: on /ceni. */
export const PRICE_FAQ: { q: string; a: string }[] = [
  { q: "Какво значи „имот“?", a: `Плащате за имотите, не за видеата. Имотът се брои, когато направите първото видео за него. Още видеа за същия имот (нова цена, по-добри снимки, английска версия) са безплатни, до ${PROPERTY_VIDEOS_CAP} за ${PROPERTY_VIDEOS_DAYS} дни. Ако смените повечето снимки, видеото се брои като нов имот. Градът и кварталът не се сменят след първото видео.` },
  { q: "Кога започва новият месец?", a: "При платен план: от датата, на която сте се абонирали. При безплатния: от 1-во число на месеца." },
  { q: "Цените с ДДС ли са?", a: "Цените са без ДДС и са за фирми. При плащането въвеждате името на фирмата, адреса и ЕИК/ДДС номера; те излизат във фактурата." },
  { q: "Как плащам?", a: "С карта, всеки месец. Фактурата за всяко плащане идва по имейл." },
  { q: "Мога ли да спра по всяко време?", a: "Да. Спирате с един бутон в „План и плащане“; планът остава до края на платения месец и после става безплатен." },
  { q: "Мога ли да сменя плана?", a: "Да, по всяко време от „План и плащане“. Разликата се изчислява пропорционално." },
  { q: "Имате ли отстъпка за първите клиенти?", a: "Да: първите 20 агенции получават плана „Агент“ за €12 на месец, докато са с нас. Пишете ни за кода." },
];
