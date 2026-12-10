/**
 * Read a property listing page and turn it into the form's fields plus its photo URLs.
 * Supported: alo.bg. imot.bg sits behind Cloudflare, which blocks server requests.
 *
 * Only facts shown on the listing are copied; anything missing stays empty for the agent to fill in.
 */

export interface ImportedListing {
  source: "alo.bg";
  url: string;
  id: string;
  property: {
    title: string;
    type: string;
    city: string;
    neighbourhood: string;
    priceEur: string;
    sizeM2: string;
    rooms: string;
    floor: string;
    construction: string;
    description: string;
  };
  photos: string[];
  /** Advertiser as shown on the listing ("Обява от"), to help when making a video for that agency. */
  advertiser: string;
  notes: string[];
}

export class ImportError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const UA = "Mozilla/5.0 (compatible; OgledomImport/1.0)";
const BGN_PER_EUR = 1.95583;

export function parseListingUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    throw new ImportError("Това не е линк. Копирайте адреса на обявата от браузъра.");
  }
  const host = u.hostname.replace(/^www\./, "").replace(/^m\./, "");
  if (host === "imot.bg") {
    throw new ImportError("imot.bg не позволява автоматично четене на обявите. Попълнете данните и качете снимките ръчно, или използвайте същата обява от alo.bg.");
  }
  if (host !== "alo.bg" || u.protocol !== "https:") {
    throw new ImportError("Засега може да се внася само от alo.bg. Попълнете данните ръчно.");
  }
  if (!/-\d{6,}\/?$/.test(u.pathname)) throw new ImportError("Това не прилича на линк към обява в alo.bg.");
  u.hostname = "www.alo.bg";
  u.search = "";
  u.hash = "";
  return u;
}

/** Only photos of this listing on alo.bg's own file server may be fetched through our proxy. */
export function isAllowedPhotoUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && u.hostname === "www.alo.bg" && /^\/user_files\/[\w\-/]+_big\.(jpe?g|png|webp)$/i.test(u.pathname);
  } catch {
    return false;
  }
}

export async function fetchWithRetry(url: string, init: RequestInit = {}, tries = 3): Promise<Response> {
  for (let i = 0; ; i++) {
    const res = await fetch(url, {
      ...init,
      headers: { "user-agent": UA, "accept-language": "bg,en;q=0.8", ...(init.headers ?? {}) },
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
    });
    if ((res.status === 429 || res.status >= 500) && i < tries - 1) {
      await new Promise((r) => setTimeout(r, 1200 * (i + 1)));
      continue;
    }
    return res;
  }
}

export async function importListing(raw: string): Promise<ImportedListing> {
  const url = parseListingUrl(raw);
  const res = await fetchWithRetry(url.toString());
  if (res.status === 404 || res.status === 410) throw new ImportError("Обявата не е намерена: може да е изтрита или продадена.", 404);
  if (!res.ok) throw new ImportError(`alo.bg отговори с грешка (${res.status}). Опитайте пак след малко.`, 502);
  const html = await res.text();
  return parseAlo(html, url.toString());
}

// ---------- alo.bg ----------

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

const text = (s: string) => decode(s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ")).replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
const oneLine = (s: string) => text(s).replace(/\s+/g, " ").trim();

/** Lower-case the first letter unless the value starts with an abbreviation like ЕПК. */
const lc = (s: string) => (/^[А-ЯA-Z]{2,}(?![а-яa-z])/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

const ROOMS: Record<string, string> = {
  едностаен: "1-стаен",
  двустаен: "2-стаен",
  тристаен: "3-стаен",
  четиристаен: "4-стаен",
  многостаен: "многостаен",
};

export function parseAlo(html: string, url: string): ImportedListing {
  const id = /-(\d{6,})\/?$/.exec(new URL(url).pathname)?.[1] ?? "";
  const notes: string[] = [];

  const params = new Map<string, string>();
  const rawParams = new Map<string, string>();
  const rowRe = /ads-param-title[^>]*>([\s\S]*?)<\/div>\s*<div[^>]*ads-params-cell[^>]*>([\s\S]*?)<\/div>/g;
  for (const m of html.matchAll(rowRe)) {
    const k = oneLine(m[1]);
    if (k && !params.has(k) && !/^[-–]?$/.test(oneLine(m[2]))) {
      params.set(k, oneLine(m[2]));
      rawParams.set(k, m[2]);
    }
  }
  if (!params.size) throw new ImportError("Не успяхме да прочетем обявата. Попълнете данните ръчно.", 422);

  const title = oneLine(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "");

  // Price: euro since 2026; convert a leva price and say so.
  let priceEur = "";
  const priceRaw = params.get("Цена") ?? "";
  const priceNum = Number(/[\d\s.,]+/.exec(priceRaw.replace(/\s(?=\d{3}\b)/g, ""))?.[0].replace(/\s/g, "").replace(",", ".") ?? NaN);
  if (Number.isFinite(priceNum) && priceNum > 0) {
    if (/€|EUR|евро/i.test(priceRaw)) priceEur = String(Math.round(priceNum));
    else if (/лв|BGN/i.test(priceRaw)) {
      priceEur = String(Math.round(priceNum / BGN_PER_EUR));
      notes.push(`Цената в обявата е в лева (${priceRaw}); превърната е в евро. Проверете я.`);
    }
  }
  if (!priceEur) notes.push("Няма цена в обявата.");

  // "Южен, град Пловдив, област Пловдив Виж Южен на картата"
  const loc = (params.get("Местоположение") ?? "").replace(/\s*Виж .*$/, "");
  const parts = loc.split(",").map((s) => s.trim()).filter(Boolean);
  let city = "";
  let neighbourhood = "";
  for (const p of parts) {
    if (/^област /.test(p)) continue;
    const m = /^(град|гр\.)\s+(.+)$/.exec(p);
    if (m) city = m[2];
    else if (/^(село|с\.)\s+/.test(p)) city = p.replace(/^село\s+/, "с. ");
    else if (!neighbourhood) neighbourhood = p;
  }

  // Houses have no "Вид на имота"; fall back to the category in the breadcrumb.
  const category = /"position":3,"name":"([^"]+)"/.exec(html)?.[1] ?? "";
  const typeRaw = params.get("Вид на имота") ?? "";
  let type = typeRaw ? lc(typeRaw) : "";
  if (!type && /Къщи/.test(category)) type = /вила/i.test(title) && !/къща/i.test(title) ? "вила" : "къща";
  const roomWord = Object.keys(ROOMS).find((w) => type.startsWith(w));
  const roomsParam = params.get("Брой стаи") ?? params.get("Брой спални") ?? "";
  const rooms = roomWord ? ROOMS[roomWord] : roomsParam.replace(/\D+$/, "");

  const sizeM2 = /[\d.,]+/.exec(params.get("Квадратура") ?? params.get("Площ") ?? params.get("РЗП") ?? "")?.[0].replace(",", ".") ?? "";

  const floorNo = /-?\d+|партер|сутерен/i.exec(params.get("Номер на етажа") ?? "")?.[0] ?? "";
  const floorsTotal = /\d+/.exec(params.get("Етажност на сградата") ?? "")?.[0] ?? "";
  let floor = floorNo && floorsTotal ? `${floorNo} от ${floorsTotal}` : floorNo;
  const floorKind = params.get("Етаж") ?? "";
  if (!floor && floorKind) floor = lc(floorKind);

  const construction = lc(params.get("Вид строителство") ?? params.get("Строителство") ?? "");

  // Description: the facts in the table first, then the agent's own text.
  const facts: string[] = [];
  const year = /\d{4}/.exec(params.get("Година на строителство") ?? "")?.[0];
  if (year) facts.push(`Година на строителство: ${year}.`);
  const stage = params.get("Степен на завършеност");
  if (stage) facts.push(`Степен на завършеност: ${lc(stage)}.`);
  if (floorKind && floorNo) facts.push(`Етаж: ${lc(floorKind)}.`);
  const storeys = params.get("Етажност");
  if (storeys && !floorsTotal) facts.push(`${storeys}.`);
  const yard = /[\d.,\s]+/.exec(params.get("Двор") ?? "")?.[0].trim();
  if (yard) facts.push(`Двор: ${yard} кв.м.`);
  const features = [...(rawParams.get("Особености") ?? "").matchAll(/ads-params-multi[^>]*>([\s\S]*?)<\/span>/g)].map((m) => lc(oneLine(m[1]))).filter(Boolean);
  if (features.length) facts.push(`Особености: ${features.join(", ")}.`);
  const bodyHtml = /<div class="ubuntu[^"]*">\s*Описание\s*<\/div>\s*<p[^>]*>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "";
  const body = text(bodyHtml).replace(/\n{3,}/g, "\n\n");
  const description = [facts.join(" "), body].filter(Boolean).join("\n\n").slice(0, 1500);

  // Photos: this listing's full-size images, in page order.
  const seen = new Set<string>();
  const photos: string[] = [];
  const photoRe = new RegExp(`["'](?:https://www\\.alo\\.bg)?/?(user_files/[\\w\\-/]+/${id}_\\d+_big\\.(?:jpe?g|png|webp))`, "gi");
  for (const m of html.matchAll(photoRe)) {
    const abs = `https://www.alo.bg/${m[1]}`;
    if (!seen.has(abs)) {
      seen.add(abs);
      photos.push(abs);
    }
  }
  if (!photos.length) notes.push("В обявата няма снимки: качете ги ръчно.");

  return {
    source: "alo.bg",
    url,
    id,
    property: { title, type, city, neighbourhood, priceEur, sizeM2, rooms, floor, construction, description },
    photos,
    advertiser: params.get("Обява от") ?? "",
    notes,
  };
}
