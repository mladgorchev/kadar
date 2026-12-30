import { CREDIT_PACKS, PAID_PLANS, PROPERTY_VIDEOS_CAP, PROPERTY_VIDEOS_DAYS, TRIAL_DAYS, TRIAL_PROPERTIES } from "./plans";

/** The plans as people see them: the plan page in the app, the home page and /ceni use the same text. */
export interface PlanCard {
  key: "start" | "agent" | "agency" | "large";
  name: string;
  price: string;
  /** The price a month when paid for a year, e.g. "15,83 €". */
  yearPrice?: string;
  per: string;
  /** Who it's for, one line. */
  for: string;
  points: string[];
}

const perMonth = (yearEur: number) => `${(yearEur / 12).toFixed(2).replace(".", ",").replace(/,00$/, "")} €`;
const ONE = CREDIT_PACKS.one.eur;
const FIVE = CREDIT_PACKS.five.eur;

export const TRIAL_LINE = `${TRIAL_DAYS} дни безплатно, до ${TRIAL_PROPERTIES} имота, всичко включено. Без карта.`;
export const EXTRA_LINE = `Свърши ли планът преди края на месеца: още 1 имот за ${ONE} € или 5 за ${FIVE} €, без срок.`;

export const PLAN_CARDS: PlanCard[] = [
  {
    key: "start",
    name: PAID_PLANS.start.label,
    price: `${PAID_PLANS.start.priceEur} €`,
    yearPrice: perMonth(PAID_PLANS.start.yearEur),
    per: "на месец",
    for: "За брокер, който започва",
    points: [
      `${PAID_PLANS.start.limit} нови имота на месец`,
      "видео, банери, карусел и страница за всеки имот",
      "публикуване във Facebook, Instagram и TikTok, календар",
      "1 човек",
    ],
  },
  {
    key: "agent",
    name: PAID_PLANS.agent.label,
    price: `${PAID_PLANS.agent.priceEur} €`,
    yearPrice: perMonth(PAID_PLANS.agent.yearEur),
    per: "на месец",
    for: "За активен брокер",
    points: [
      `${PAID_PLANS.agent.limit} нови имота на месец`,
      "всичко от „Старт“",
      `${PAID_PLANS.agent.people} души`,
      "телефонът и името на агента по имота във видеата и банерите",
    ],
  },
  {
    key: "agency",
    name: PAID_PLANS.agency.label,
    price: `${PAID_PLANS.agency.priceEur} €`,
    yearPrice: perMonth(PAID_PLANS.agency.yearEur),
    per: "на месец",
    for: "За агенция с екип",
    points: [
      `${PAID_PLANS.agency.limit} нови имота на месец`,
      "всичко от „Агент“",
      `до ${PAID_PLANS.agency.people} души`,
      "заявките за оглед по имейл на целия екип",
    ],
  },
  {
    key: "large",
    name: "Голяма агенция",
    price: "по договорка",
    per: "",
    for: "Повече от 40 имота или 10 души",
    points: ["колкото имота и хора Ви трябват", "цена според обема"],
  },
];

/** Questions about prices: on /ceni. */
export const PRICE_FAQ: { q: string; a: string }[] = [
  { q: "Как да опитам?", a: `Регистрирате се и имате ${TRIAL_DAYS} дни с всичко включено: до ${TRIAL_PROPERTIES} имота, публикуване, екип. Без карта. След това избирате план или купувате имот по имот. Направеното остава Ваше: видеата и банерите се отварят и свалят и без план.` },
  { q: "Какво значи „имот“?", a: `Плащате за имотите, не за всяко видео или банер. Имотът се брои, когато направите първото видео, банер или карусел за него. После всичко за същия имот е безплатно: още видеа (нова цена, по-добри снимки, английска версия, до ${PROPERTY_VIDEOS_CAP} за ${PROPERTY_VIDEOS_DAYS} дни), банери, карусели и текстове. Ако смените повечето снимки, имотът се брои отново. Градът и кварталът не се сменят след първия път.` },
  { q: "Какво става, ако имотите за месеца свършат?", a: `Купувате още с един бутон: 1 имот за ${ONE} € или 5 за ${FIVE} €. С план те влизат веднага и се плащат със следващата месечна фактура. Купените имоти нямат срок. Ако често купувате, по-големият план излиза по-изгодно и приложението ще Ви каже кога.` },
  { q: "Мога ли без абонамент?", a: `Да: след пробния период купувате имот по имот, по ${ONE} € (или 5 за ${FIVE} €). Публикуването направо в социалните мрежи и екипът са в плановете.` },
  { q: "Кога започва новият месец?", a: "От датата, на която сте се абонирали. При годишно плащане имотите пак са на месец, от същата дата всеки месец." },
  { q: "Има ли отстъпка за година?", a: "Да: при плащане за година плащате 10 месеца, 2 са безплатни." },
  { q: "Цените с ДДС ли са?", a: "Цените са без ДДС и са за фирми. При плащането въвеждате името на фирмата, адреса и ЕИК/ДДС номера; те излизат във фактурата." },
  { q: "Как плащам?", a: "С карта, всеки месец или за година. Фактурата за всяко плащане идва по имейл." },
  { q: "Мога ли да спра по всяко време?", a: "Да. Спирате с един бутон в „План и плащане“; планът остава до края на платения период." },
  { q: "Мога ли да сменя плана?", a: "Да, по всяко време от „План и плащане“. Разликата се изчислява пропорционално." },
  { q: "Имате ли отстъпка за първите клиенти?", a: "Да: първите 20 агенции получават 30% отстъпка от всеки план, докато са с нас. Пишете ни за кода." },
];
