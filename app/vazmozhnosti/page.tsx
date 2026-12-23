import type { Metadata } from "next";
import "../landing.css";
import { APP_NAME } from "@/lib/brand";
import { FREE_START } from "@/lib/plans";
import { BANNER_KINDS } from "@/lib/banner";
import { SIGNUP_URL, SiteFooter, SiteHeader } from "@/components/Site";
import { LazyVideo } from "@/components/LazyVideo";
import { breadcrumbs, JsonLd, organization, pageMeta, SITE, software, webPage, website } from "@/lib/seo";

const DESCRIPTION =
  "Видео за обявата с глас и субтитри, по-светли снимки, банери „Продаден“ и „Намалена цена“, AI помощник, страница на имота със заявки за оглед и публикуване във Facebook, Instagram и TikTok.";
export const metadata: Metadata = pageMeta({ title: `Възможности – ${APP_NAME}`, description: DESCRIPTION, path: "/vazmozhnosti", shareTitle: `Какво прави ${APP_NAME}` });

type Media =
  | { kind: "phone"; video: string; label: string }
  | { kind: "wide"; video: string; label: string }
  | { kind: "image"; src: string; alt: string };

interface Feature {
  id: string;
  eyebrow: string;
  title: string;
  text: string;
  points: string[];
  media: Media;
}

const v = (name: string) => ({ video: `/marketing/${name}.mp4` });

const FEATURES: Feature[] = [
  {
    id: "video",
    eyebrow: "Видео",
    title: "Видео за обявата за около минута",
    text: "Поставете линка към обявата или качете снимките. Огледом прави вертикално видео с глас на български, субтитри, цената и данните на екрана и Вашето лого накрая.",
    points: [
      "Готово за Reels, TikTok и Stories, без монтаж",
      "Копие 4:5 за фийда и квадратно копие без контакти за alo.bg",
      "Цената, квадратурата и етажът идват от обявата",
    ],
    media: { kind: "phone", ...v("ogledom-short-kak-raboti"), label: "Пример: как се прави видео в Огледом" },
  },
  {
    id: "izgled",
    eyebrow: "Вашата марка",
    title: "Три изгледа, във Вашите цветове",
    text: "Класически, Минимален или Премиум: изберете веднъж в „Марка“. Всички видеа на агенцията излизат в един стил, с Вашите цветове, шрифт и лого.",
    points: ["Купувачите разпознават постовете Ви още преди да видят името", "Текстът и лентите влизат плавно, редът след ред", "Премиум за скъпите имоти и новото строителство"],
    media: { kind: "wide", ...v("ogledom-tri-izgleda"), label: "Трите изгледа на видеото един до друг" },
  },
  {
    id: "snimki",
    eyebrow: "Снимки",
    title: "По-светли и по-ясни снимки",
    text: "Всяка снимка поотделно: светлина, цвят и острота, с преди и след. Вие решавате коя версия да остане.",
    points: ["Нищо не се добавя и не се маха от стаята", "Оригиналите се пазят", "Тъмните и жълтеникави снимки от телефона изглеждат като от фотограф"],
    media: { kind: "phone", ...v("ogledom-snimki-predi-i-sled"), label: "Снимка преди и след подобряване" },
  },
  {
    id: "baneri",
    eyebrow: "Банери",
    title: "Банери за всеки момент на имота",
    text: `${BANNER_KINDS.map((k) => `„${k.label}“`).join(", ")}: с Вашата снимка, цена и лого, готови за Facebook и Instagram.`,
    points: ["„Намалена цена“ показва старата цена зачертана", "Постът „Продаден“ показва, че имотите Ви се продават, и носи нови продавачи", "Карусел от снимките за Instagram"],
    media: { kind: "phone", ...v("ogledom-short-baner"), label: "Пример: банер „Продаден“" },
  },
  {
    id: "pomoshtnik",
    eyebrow: "AI помощник",
    title: "Кажете какво искате, Помощникът го прави",
    text: "„Продаден е: направи банер и го пусни във Facebook.“ Помощникът показва стъпките и ги изпълнява, когато натиснете „Направи“. Предлага и следващата стъпка според това къде е имотът.",
    points: ["Едно изречение вместо пет менюта", "Нищо не се публикува без Ваше „Направи“", "Поставете линк към обява и имотът се създава сам"],
    media: { kind: "phone", ...v("ogledom-pomoshtnik"), label: "Пример: Помощникът прави банер и пост" },
  },
  {
    id: "stranica",
    eyebrow: "Страница на имота",
    title: "Страница на имота със заявки за оглед",
    text: "Всеки имот може да има своя страница: снимки, видео, 3D тур и форма за оглед. Купувачът оставя телефон и заявката идва при Вас.",
    points: ["Линк и QR код за витрината, Viber и Facebook", "Заявките за оглед на едно място", "Без адрес: показвате квартала, не входа"],
    media: { kind: "image", src: "/blog/img/ogl-stranica.webp", alt: "Страница на имот в Огледом" },
  },
  {
    id: "publikuvane",
    eyebrow: "Текстове и публикуване",
    title: "Текстове и публикуване от едно място",
    text: "Текстове за Facebook, Instagram и TikTok с хаштагове и описание за сайтовете за обяви. Свържете профилите и публикувайте веднага или в избран час.",
    points: ["Текстът за сайтовете за обяви е без телефони, както изискват", "Виждате гледанията и харесванията на всеки пост", "Екип: поканете колеги, а марките на няколко агенции са на едно място"],
    media: { kind: "image", src: "/blog/img/ogl-video.webp", alt: "Видеото и публикуването на имот в Огледом" },
  },
];

function FeatureMedia({ m }: { m: Media }) {
  if (m.kind === "image")
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img className="fx-shot" src={m.src} alt={m.alt} loading="lazy" />
    );
  const poster = m.video.replace("/marketing/", "/marketing/poster/").replace(".mp4", ".jpg");
  if (m.kind === "wide") return <LazyVideo className="fx-wide" src={m.video} poster={poster} label={m.label} />;
  return (
    <div className="sx-phone fx-phone">
      <LazyVideo src={m.video} poster={poster} label={m.label} />
    </div>
  );
}

export default function Features() {
  return (
    <div className="sx">
      <JsonLd
        graph={[
          organization(),
          website(),
          software(),
          { ...webPage("/vazmozhnosti", `Възможности – ${APP_NAME}`, DESCRIPTION), about: { "@id": `${SITE}/#software` } },
          breadcrumbs([{ name: APP_NAME, path: "/" }, { name: "Възможности", path: "/vazmozhnosti" }]),
        ]}
      />
      <SiteHeader active="features" />
      <main>
        <section className="sx-page-head">
          <div className="sx-wrap">
            <p className="sx-eyebrow">Възможности</p>
            <h1>Всичко за обявата на едно място</h1>
            <p className="sx-lead">
              От снимките на обявата: видео, по-светли снимки, банери, текстове и страница на имота, с Вашето лого. AI помощникът ги
              прави по Ваша дума, а Вие решавате какво да се публикува.
            </p>
            <nav className="fx-jump" aria-label="Към възможност">
              {FEATURES.map((f) => (
                <a key={f.id} href={`#${f.id}`}>{f.eyebrow}</a>
              ))}
            </nav>
          </div>
        </section>

        {FEATURES.map((f, i) => (
          <section key={f.id} id={f.id} className={`sx-section fx-row${i % 2 ? " flip" : ""}${f.media.kind === "wide" ? " wide" : ""}`}>
            <div className="sx-wrap fx-grid">
              <div className="fx-text">
                <p className="sx-eyebrow dark">{f.eyebrow}</p>
                <h2 className="sx-h2">{f.title}</h2>
                <p>{f.text}</p>
                <ul className="fx-points">
                  {f.points.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
              <div className="fx-media">
                <FeatureMedia m={f.media} />
              </div>
            </div>
          </section>
        ))}

        <section className="sx-cta">
          <div className="sx-wrap narrow center">
            <h2>Пробвайте с Ваша обява</h2>
            <p>Първите {FREE_START} имота са безплатни. Регистрацията отнема минута, без карта.</p>
            <div className="sx-actions center">
              <a className="btn cta sx-big" href={SIGNUP_URL}>Започнете безплатно</a>
              <a className="btn sx-big sx-ghost-light" href="/ceni">Цени</a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
