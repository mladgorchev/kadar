import type { PropertyData } from "./properties";

/**
 * One-button publishing to alo.bg through its import for agencies (alo.bg/import_specification.php, JSON schema
 * alo.bg/import_json_schema.php). Each agency gets a secret feed address with every property marked „в alo.bg“; the
 * agency gives that address to alo.bg once, and alo.bg adds or updates the listings by `out_id` (the property id).
 * A listing is valid 30 days; unchanged ones are only extended at each import.
 *
 * Rules kept here: only the agency's own properties; the photos as they are in Огледом (never banners, labels or
 * contacts in the media, alo.bg 7.13/7.14); the town and neighbourhood, never the street address.
 * Categories and their fields are copied from the official schema; nothing is guessed that alo.bg would reject:
 * what can't be read from the property is asked in the app (see `choicesFor`).
 */

export type AloDeal = "sale" | "rent";

/** Обзавеждане in the property details (alo.bg's values for apartments). */
export const FURNITURE = ["Обзаведен", "Частично обзаведен", "Необзаведен"];

/** The agent's choices for alo.bg, kept in properties.alo.fields. Keys are alo.bg field names plus deal/cat/region/location/section. */
export type AloFields = Record<string, string>;

export interface AloState {
  on: boolean;
  since: string | null;
  fields: AloFields;
}

export const parseAloState = (v: unknown): AloState => {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const f = (o.fields && typeof o.fields === "object" ? o.fields : {}) as Record<string, unknown>;
  const fields: AloFields = {};
  for (const [k, val] of Object.entries(f)) if (/^[a-z_]{2,24}$/.test(k) && typeof val === "string") fields[k] = val.slice(0, 120);
  return { on: o.on === true, since: typeof o.since === "string" ? o.since : null, fields };
};

/** A question the app asks when the property doesn't say: one of alo.bg's own values, or a number. */
export interface AloChoice {
  key: string;
  label: string;
  options?: string[];
  number?: { min: number; max: number; unit: string };
  required: boolean;
  /** alo.bg takes an array for this field (one value chosen here). */
  multi?: boolean;
}

interface Cat {
  id: number;
  label: string;
  deal: AloDeal;
  /** alo.bg's limits for `area` (м²), when the category has it. */
  area?: { min: number; max: number; required: boolean };
  choices: AloChoice[];
  /** The listing's name is required in this category. */
  needsName?: boolean;
}

const APT_TYPES = ["Едностаен апартамент", "Двустаен апартамент", "Тристаен апартамент", "Многостаен апартамент", "Мезонет", "Ателие/Студио", "Таван"];
const STAGES = ["В проект", "В строеж", "Готов (завършен)"];
const req = (key: string, label: string, options: string[], multi = false): AloChoice => ({ key, label, options, required: true, multi });
const opt = (key: string, label: string, options: string[]): AloChoice => ({ key, label, options, required: false });

/** The property categories of alo.bg's import (schema of Dec 2026). */
export const ALO_CATS: Record<number, Cat> = {
  456: {
    id: 456,
    label: "Продажби » Апартаменти",
    deal: "sale",
    area: { min: 10, max: 600, required: true },
    choices: [
      req("type", "Вид на имота", APT_TYPES),
      req("construction_type", "Строителство", ["Тухла", "Панел", "ЕПК/ПК", "Гредоред"]),
      opt("construction_stage", "Степен на завършеност", STAGES),
    ],
  },
  457: {
    id: 457,
    label: "Продажби » Къщи, Вили",
    deal: "sale",
    area: { min: 20, max: 2500, required: true },
    choices: [
      opt("house_floor", "Етажност", ["Едноетажна къща", "Двуетажна къща", "Триетажна къща", "Етаж от къща", "Четириетажна и по-голяма"]),
      { key: "area_yard", label: "Двор (0, ако няма)", number: { min: 0, max: 100000, unit: "м²" }, required: false },
    ],
  },
  519: {
    id: 519,
    label: "Продажби » Магазини, Офиси, Кабинети, Салони",
    deal: "sale",
    area: { min: 1, max: 999999, required: true },
    choices: [
      req("suitable_for", "Подходящ за", ["Офис", "Магазин", "Кабинет", "Салон за красота", "Спорт", "Друго"], true),
      req("construction_type", "Строителство", ["Тухла", "Панел", "ЕПК/ПК", "Друго"]),
    ],
  },
  526: {
    id: 526,
    label: "Продажби » Парцели за застрояване",
    deal: "sale",
    area: { min: 10, max: 9999999, required: true },
    choices: [req("regulation", "Регулация", ["В регулация (УПИ)", "Пред регулация", "Не е в регулация"])],
  },
  531: {
    id: 531,
    label: "Продажби » Земеделска земя, градини, лозя, гора",
    deal: "sale",
    area: { min: 0, max: 9999999, required: true },
    choices: [req("type", "Вид", ["Земеделска земя", "Овощна градина", "Лозе", "Гора", "Пасище"])],
  },
  525: {
    id: 525,
    label: "Продажби » Гаражи, Паркоместа",
    deal: "sale",
    area: { min: 8, max: 1000, required: true },
    choices: [
      req("type", "Вид", ["Гараж (самостоятелен)", "Паркомясто", "Цял паркинг"]),
      req("construction_type", "Конструкция", ["Тухла", "Бетон/Панел", "Метален", "На открито/няма"]),
    ],
  },
  533: { id: 533, label: "Продажби » Други имоти", deal: "sale", choices: [], needsName: true },
  540: {
    id: 540,
    label: "Наеми » Апартаменти",
    deal: "rent",
    area: { min: 10, max: 999, required: true },
    choices: [req("type", "Вид квартира", APT_TYPES), req("furniture", "Обзавеждане", ["Обзаведен", "Частично обзаведен", "Необзаведен"])],
  },
  543: {
    id: 543,
    label: "Наеми » Къщи",
    deal: "rent",
    area: { min: 10, max: 9999, required: true },
    choices: [
      req("house_floors", "Етажност", ["Едноетажна къща", "Двуетажна къща", "Триетажна къща", "Етаж от къща", "Четириетажна и по-голяма"]),
      req("furniture", "Обзавеждане", ["Обзаведена", "Частично обзаведена", "Необзаведена"]),
    ],
  },
  542: {
    id: 542,
    label: "Наеми » Стаи",
    deal: "rent",
    choices: [req("type", "Вид", ["Стая", "Търси съквартирант/и"]), req("has_landlords", "Хазяи", ["Без хазаи", "С хазаи"])],
  },
  545: {
    id: 545,
    label: "Наеми » Магазини, Офиси, Кабинети, Салони",
    deal: "rent",
    area: { min: 1, max: 99999, required: true },
    choices: [req("suitable_for", "Подходящ за", ["Офис", "Магазин", "Кабинет", "Салон за красота", "Място в салон за красота", "Спорт", "Друго"], true)],
  },
  550: { id: 550, label: "Наеми » Гаражи, Паркоместа", deal: "rent", choices: [req("type", "Вид", ["Гараж (самостоятелен)", "Паркомясто", "Цял паркинг"])] },
};

export const catsFor = (deal: AloDeal) => Object.values(ALO_CATS).filter((c) => c.deal === deal);

/**
 * alo.bg's region is the district's main town. These are the 28 district towns; the exact spelling alo.bg expects is
 * in its list of locations, and the import report flags a name it doesn't know.
 */
export const ALO_REGIONS = [
  "Благоевград",
  "Бургас",
  "Варна",
  "Велико Търново",
  "Видин",
  "Враца",
  "Габрово",
  "Добрич",
  "Кърджали",
  "Кюстендил",
  "Ловеч",
  "Монтана",
  "Пазарджик",
  "Перник",
  "Плевен",
  "Пловдив",
  "Разград",
  "Русе",
  "Силистра",
  "Сливен",
  "Смолян",
  "София",
  "Стара Загора",
  "Търговище",
  "Хасково",
  "Шумен",
  "Ямбол",
];

const low = (s: string) => s.toLowerCase();

/** The district town: as given in Детайли, else the city when it is one. */
export const regionOf = (d: { region: string; city: string }) => d.region || (ALO_REGIONS.includes(d.city.trim()) ? d.city.trim() : "");

/** Sale or rent, from the words of the listing; the agent can change it. */
export function guessDeal(d: PropertyData): AloDeal {
  if (d.deal) return d.deal;
  return /под наем|за наем|отдава|\bнаем\b/i.test(`${d.title} ${d.type} ${d.description.slice(0, 300)}`) ? "rent" : "sale";
}

/** alo.bg's category from the type and title; the agent can change it. */
export function guessCat(d: PropertyData, deal: AloDeal): number {
  const t = low(`${d.type} ${d.title}`);
  const kind = /гараж|паркомяст/.test(t)
    ? "garage"
    : /офис|магазин|кабинет|салон|търговск/.test(t)
      ? "shop"
      : /парцел|упи|терен/.test(t)
        ? "plot"
        : /земя|нива|лозе|гора|ливада|пасище|овощ/.test(t)
          ? "land"
          : /къща|вила/.test(t)
            ? "house"
            : /\bстая\b/.test(t) && deal === "rent"
              ? "room"
              : "apartment";
  const sale: Record<string, number> = { apartment: 456, house: 457, shop: 519, plot: 526, land: 531, garage: 525 };
  const rent: Record<string, number> = { apartment: 540, house: 543, shop: 545, garage: 550, room: 542 };
  return (deal === "sale" ? sale : rent)[kind] ?? (deal === "sale" ? 533 : 540);
}

/** What the property itself says for a choice, before the agent picks anything. */
function auto(d: PropertyData, cat: Cat, key: string): string {
  const t = low(`${d.type} ${d.title}`);
  const c = low(d.construction);
  if (key === "type" && (cat.id === 456 || cat.id === 540)) {
    if (/мезонет/.test(t)) return "Мезонет";
    if (/студио|ателие|гарсониера/.test(t)) return "Ателие/Студио";
    if (/таван/.test(t)) return "Таван";
    const r = low(d.rooms);
    const n = /едностаен|^1\b|\b1-ст/.test(r)
      ? 1
      : /двустаен|^2\b|\b2-ст/.test(r)
        ? 2
        : /тристаен|^3\b|\b3-ст/.test(r)
          ? 3
          : /многостаен|четиристаен|^[4-9]\b|\b[4-9]-ст/.test(r)
            ? 4
            : 0;
    return ["", "Едностаен апартамент", "Двустаен апартамент", "Тристаен апартамент", "Многостаен апартамент"][n];
  }
  if (key === "type" && (cat.id === 525 || cat.id === 550)) return /паркомяст/.test(t) ? "Паркомясто" : /гараж/.test(t) ? "Гараж (самостоятелен)" : "";
  if (key === "type" && cat.id === 542) return "Стая";
  if (key === "construction_type") {
    if (cat.id === 525) return /тухл/.test(c) ? "Тухла" : /панел|бетон/.test(c) ? "Бетон/Панел" : /метал/.test(c) ? "Метален" : "";
    return /тухл/.test(c) ? "Тухла" : /панел/.test(c) ? "Панел" : /епк|\bпк\b/.test(c) ? "ЕПК/ПК" : /гредоред/.test(c) && cat.id === 456 ? "Гредоред" : "";
  }
  if (key === "suitable_for")
    return /магазин/.test(t) ? "Магазин" : /кабинет/.test(t) ? "Кабинет" : /салон/.test(t) ? "Салон за красота" : /офис/.test(t) ? "Офис" : "";
  if (key === "furniture" && d.furniture) return cat.id === 543 ? d.furniture.replace(/н$/, "на") : d.furniture;
  if (key === "area_yard" && d.yard != null) return String(d.yard);
  if (key === "furniture" && cat.id === 540)
    return /частично обзаведен/i.test(d.description)
      ? "Частично обзаведен"
      : /необзаведен/i.test(d.description)
        ? "Необзаведен"
        : /обзаведен/i.test(d.description)
          ? "Обзаведен"
          : "";
  return "";
}

export interface AloPlan {
  deal: AloDeal;
  cat: number;
  catLabel: string;
  /** The questions for this category, each with the value that will be sent ("" when none yet). */
  choices: (AloChoice & { value: string })[];
  region: string;
  location: string;
  section: string;
  /** What still stops the listing (Bulgarian, for the agent). Empty = ready. */
  missing: string[];
}

/** The category, the answers so far and what's missing, for the card in the app and for the feed. */
export function aloPlan(d: PropertyData, fields: AloFields, photos: number): AloPlan {
  // Deal, district and town come from Детайли only, so a change there is never hidden by an old answer here.
  const deal: AloDeal = guessDeal(d);
  const asked = Number(fields.cat);
  const cat = ALO_CATS[asked] && ALO_CATS[asked].deal === deal ? ALO_CATS[asked] : ALO_CATS[guessCat(d, deal)];
  const choices = cat.choices.map((c) => {
    const v = fields[c.key] ?? "";
    const okV = c.options ? (c.options.includes(v) ? v : "") : c.number && v !== "" && Number.isFinite(Number(v)) ? v : "";
    return { ...c, value: okV || auto(d, cat, c.key) };
  });
  const city = d.city.trim();
  const region = regionOf(d);
  const location = city;
  const section = fields.section ?? "";
  const missing: string[] = [];
  if (d.priceEur == null || d.priceEur <= 0) missing.push("Цена");
  if (!region) missing.push("Област");
  if (!location) missing.push("Град");
  if (cat.area?.required) {
    if (d.sizeM2 == null) missing.push("Площ");
    else if (d.sizeM2 < cat.area.min || d.sizeM2 > cat.area.max) missing.push(`Площ между ${cat.area.min} и ${cat.area.max} м² за тази категория`);
  }
  for (const c of choices) if (c.required && !c.value) missing.push(c.label);
  if (cat.needsName && !d.title.trim()) missing.push("Заглавие");
  if (!photos) missing.push("Снимки");
  return { deal, cat: cat.id, catLabel: cat.label, choices, region, location, section, missing };
}

/** Phone in alo.bg's form: 0885123456 or +359885123456, no spaces. */
export function aloPhone(p: string): string {
  const s = p.replace(/[^\d+]/g, "");
  return /^(0\d{8,9}|\+\d{9,14})$/.test(s) ? s : "";
}

/** The text for alo.bg: the portal text when written, else the description; never the street address. */
function aloText(d: PropertyData): string {
  let t = (d.texts.portal || d.description || "").trim();
  const addr = d.address.trim();
  if (addr.length >= 4) t = t.split(addr).join("");
  return t.slice(0, 8000);
}

/** One listing in alo.bg's import format, or null when something required is missing. */
export function aloAd(
  id: string,
  d: PropertyData,
  fields: AloFields,
  photoUrls: string[],
  phone: string,
): { ad: Record<string, unknown> | null; plan: AloPlan } {
  const plan = aloPlan(d, fields, photoUrls.length);
  if (plan.missing.length) return { ad: null, plan };
  const cat = ALO_CATS[plan.cat];
  const ad: Record<string, unknown> = {
    out_id: id,
    subcat_id: cat.id,
    region_name: plan.region,
    location_name: plan.location,
    section_name: plan.section || null,
  };
  const hood = d.neighbourhood.trim();
  if (!plan.section && hood) ad.section_string = hood.slice(0, 100);
  ad.price = d.priceEur;
  ad.currency = "EUR";
  ad.images = photoUrls.slice(0, 15);
  const name = d.title.trim();
  if (name) ad.name = name.slice(0, 100);
  const text = aloText(d);
  if (text) ad.desc = text;
  if (cat.area && d.sizeM2 != null) ad.area = d.sizeM2;
  for (const c of plan.choices) {
    if (!c.value) continue;
    ad[c.key] = c.multi ? [c.value] : c.number ? Number(c.value) : c.value;
  }
  if (cat.id === 526) ad.deal_type = "Продажба";
  if (cat.id === 456) {
    const fl = /^\s*(\d{1,2})\b/.exec(d.floor)?.[1];
    if (fl && Number(fl) >= 1 && Number(fl) <= 99) ad.floor_number = Number(fl);
    const yr = d.built ?? Number(/\b(18\d\d|19\d\d|20[0-4]\d|2050)\b/.exec(d.construction)?.[1] ?? 0);
    if (yr) ad.construction_year = yr;
  }
  const tel = aloPhone(phone);
  if (tel) ad.contacts = { phones: [tel] };
  return { ad, plan };
}
