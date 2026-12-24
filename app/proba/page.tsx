import type { Metadata } from "next";
import "../landing.css";
import { APP_NAME } from "@/lib/brand";
import { SIGNUP_URL, SiteFooter, SiteHeader } from "@/components/Site";
import { DemoForm } from "@/components/DemoForm";
import { breadcrumbs, JsonLd, organization, pageMeta, webPage, website } from "@/lib/seo";

const DESCRIPTION = "Поставете линка към Ваша обява в alo.bg и вижте видеото с глас и субтитри на български след минута. Без регистрация.";
export const metadata: Metadata = pageMeta({ title: `Пробно видео от Ваша обява – ${APP_NAME}`, description: DESCRIPTION, path: "/proba", shareTitle: "Видео от Ваша обява за минута" });

/** „Пробно видео“ on its own page: the address the emailed link opens (/proba?v=<id>), and one to share. */
export default function Proba() {
  return (
    <div className="sx">
      <JsonLd
        graph={[
          organization(),
          website(),
          webPage("/proba", `Пробно видео – ${APP_NAME}`, DESCRIPTION),
          breadcrumbs([
            { name: APP_NAME, path: "/" },
            { name: "Пробно видео", path: "/proba" },
          ]),
        ]}
      />
      <SiteHeader />
      <main>
        <section className="sx-section demo-sec">
          <div className="sx-wrap demo-grid">
            <div>
              <p className="sx-eyebrow">Пробно видео</p>
              <h1 className="sx-h2">Видео от Ваша обява за една минута</h1>
              <p className="sx-lead">
                Поставете линка към Ваша обява в alo.bg. Огледом взима снимките и данните, пише текста, записва глас на български и прави
                вертикално видео за Reels, TikTok и Facebook. Без регистрация.
              </p>
              <ul className="demo-points">
                <li>Само истинските снимки и факти от обявата</li>
                <li>Глас и субтитри на български</li>
                <li>В приложението: с Вашето лого, цветове и телефон</li>
              </ul>
            </div>
            <DemoForm signupUrl={SIGNUP_URL} />
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
