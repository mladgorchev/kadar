# Ideas

Features for later, newest first. Each has what it is, why, and the rules it must keep.
Not built until the owner says so.

## Phone (and Viber/WhatsApp) through the whole video (seen 30 Dec 2026, not decided)

- **What:** a small line with the phone next to the price for the whole video, not only on the end card. As an
  option, a Viber or WhatsApp icon by the number.
- **Why:** most viewers stop before the end, so they never see the phone. A viral walkthrough of a prefab house
  (6.4K likes on Facebook) kept the price and a WhatsApp number on screen throughout. In Bulgaria most buyers
  write on Viber rather than call.
- **Rules:** small and in the agency's colours (one line, one icon, nothing blinking); discreet in Премиум. Social
  videos only: never in the version for listing sites (alo.bg rule 7.14, no contacts in media). The icon is off
  by default.
- **Test first:** ask in the calls: „Повече Ви звънят или Ви пишат по Viber?“ Build when an agent asks for it.

## Agent's own phone clips turned into a video (seen 30 Dec 2026, not decided)

- **What:** the agent uploads a few short walkthrough clips from the phone; Огледом adds the price, subtitles,
  voice and logo, without editing by hand.
- **Why:** real walkthroughs earn trust (the prefab-house video above). Most agents won't film, so it's an extra,
  not the main product.
- **Test first:** the question „Снимате ли видео на място?“ in the form and the calls. Build if 3–4 agencies
  answer „да, но нямаме време да го монтираме“.

## More listing sites after alo.bg (researched 26 Dec 2026, not decided)

Same pattern as alo.bg (a feed or API per agency, the property data from Детайли):
- **Realistimo** (realistimo.com): documented XML feed (realistimo.com/en/docs/import/xml/) plus REST (API key, POST
  /start, /latest-log, callback). Needs an agency_uid from Realistimo and broker ids set up during integration.
  Most ready to build.
- **bazar.bg**: has an „Импорт на обяви“ help page (bazar.bg/help/Импорт-на-обяви); format to be read first.
- **imoti.net**: firms may publish „чрез автоматичен импорт“, but no public spec; ask imoti.net for the format.
- **OLX.bg**: developer portal (developer.olx.bg) lets an account manage its own ads with an API key, but notes that
  real-estate categories can be excluded per country; ask OLX before building.
- **imot.bg, homes.bg, imoteka.bg**: no public import found; CRMs do publish to imot.bg, so ask about a partner import.
Never scrapers or unofficial APIs.

## Publish to alo.bg with one button (asked 26 Dec 2026; built 26 Dec 2026, see README)

alo.bg has an import for agencies (alo.bg/import_specification.php, schema at alo.bg/import_json_schema.php): a JSON
file or a URL with an array of listings; listings without errors are renewed for 30 days, unchanged ones are extended,
and listings missing from the feed may be archived; a status report is read through import_info_api. Plan: a button
„Публикувай в alo.bg“ on the property (like Facebook); Огледом keeps a feed URL per agency with the marked
properties; the agency adds that URL once in its alo.bg profile (or Огледом starts the import, if the API allows it);
the status of each listing shows in the app. Only the agency's own properties; original photos only (no banners,
labels or contacts in the media, alo.bg rules 7.13/7.14); town and neighbourhood, never the street address.
Still open: whether alo.bg re-reads the address by itself or the agency starts each import; whether a paid alo.bg
business account is needed; alo.bg's list of towns and neighbourhoods (import_specification.php?action=list_locations),
so the neighbourhood goes in alo.bg's own field instead of free text („Друг“ район); reading the import report
(import_info_api) to show each listing's status in the app.

## Listings on Огледом (asked 25 Dec 2026; step 1 built 26 Dec 2026)

Asked: let agents list properties on Огледом itself. Recommended order:
1. **An agency page** (built: ogledom.bg/a/<slug>, with agent pages and agent photos): logo, contacts and all its published property pages
   (/i/[code]) with their videos, opt-in. Many small agencies have no website of their own („живеят в порталите“):
   this gives them one for free and is a selling point in outreach. Sold or expired properties leave the page.
2. **A city catalogue** (e.g. ogledom.bg/imoti/plovdiv) only once there are enough agencies in a city to make it
   worth visiting; until then a half-empty portal hurts buyers and SEO (thin pages).
Not a full portal competing with alo.bg / imot.bg. Care: the same text as on the portals ranks below the
original (each page needs the video, a gallery and its own text); only the agent's own properties; prices and
availability must stay current (an agent confirms, or the page hides after 30 days without an update).

## The broker at the start of the video (asked 24 Dec 2026; step 1 built the same day)

AgentReels (Poland) and HeyGen start listing videos with the agent talking: an AI avatar made from a short recording,
with a cloned voice. Two ways for Огледом:

1. **A real intro, recorded once (built: „Видео интро“ in Профил, lib/intro.ts).** In Профил the broker records 5–8 seconds on the phone
   („Здравейте, аз съм Мария от Морски Имоти. Вижте този апартамент.“). It plays before every video of their
   properties (with „телефон на агента“, the agent on the property). Real person: no AI label, no extra cost per video,
   works in Bulgarian today. Can't say the property's name or price, so the words stay general.
2. **An AI avatar (later, a paid add-on).** HeyGen's API: a digital twin from about 15 s of recording; per-minute prices
   in 2026 range from about $0.60 (older engine) to about $4.83 (newest), so an 8-second intro is roughly $0.08–0.65.
   Says the property's own line. HeyGen lists Bulgarian for voices and lip-sync; a cloned Bulgarian voice is not yet tested.
   **Decided 24 Dec 2026:** Агенция plan only (the reason to move up from Агент). Waiting on the owner's quality test
   with their own digital twin in HeyGen's web app; build only if it sounds and looks natural. Then: a HeyGen API key
   (secure form), „AI интро“ next to „Видео интро“ in Профил (about 15 s recorded once, with consent), the property's
   own line from its texts, „Видео с AI аватар“ on screen, never in the listing-site copy.
   **Owner's test, 24 Dec:** the face and lips look OK; the Bulgarian pronunciation is a bit off, as with ElevenLabs.
   **Plan agreed:**
   - Pay-as-you-go API works: an avatar from one 15 s+ clip, and the agent approves once on HeyGen's own consent
     page (a link that works once, for 24 h). Uploading our own consent video is Enterprise only.
   - A guided recording in Профил: a face frame, look at the camera, light in front, quiet room, about 20 s, don't walk.
   - The agent appears as a round bubble in the corner over the property's real photos, saying its line. Not walking
     in front of the house with an AI background: it shows a scene that didn't happen, and AI full-body video looks fake.
   - Pronunciation: test HeyGen's voice clone, our ElevenLabs voice, and stress hints / a short list of fixed words.
   - Every person in an Агенция team makes their own avatar; each video uses the avatar of the property's agent
     (as „Видео интро“ does), else the recorded intro, else none. Only the person themself can make or delete it,
     never the owner for them. Leaving the team or deleting it removes it here and in HeyGen.
   - Asked 24 Dec: the whole voice-over in the agent's own cloned voice, as a choice („Глас: стандартен / моят“).
     Same consent and deletion rules; label „Гласът е създаден с AI“. Check the clone's Bulgarian over a full
     20–30 s text before offering it (a strange stress is more noticeable than in an 8 s intro).

Rules either way: only the broker themself, with their written consent kept on file, deletable at any time; never a
made-up „broker“. An AI avatar or cloned voice is a deepfake under the EU AI Act (Art. 50, in force since 2 Aug 2026):
the video must say so on screen („Видео с AI аватар“), and Meta's „AI info“ label applies. alo.bg 7.8 forbids
misleading AI media, so the listing-site copy stays without the intro.

## From the Polish competitor (AgentReels) and Otodom (built 24 Dec 2026)

Compared on 24 Dec 2026. Built: the free trial video from a listing link (/proba and #proba on the home page), the photo
check with a cover suggestion, the agent's own name and phone, and the posting calendar with „Следващ свободен ден“.
Not taken: AI avatars with a cloned voice, prepaid video packs, links to agencies' CRMs (only when customers ask),
LinkedIn and YouTube.

## Languages (asked 2026-12-22, not decided)

- **Recommended first: the buyer-facing side.** Voice, texts, the property page and its request form in
  English, Russian and German (maybe Ukrainian and Romanian), so Bulgarian agents can sell to foreign buyers,
  above all on the coast and in ski towns. The agent's app stays in Bulgarian. The video already has English.
- **Other East European markets later** (Romania first: the biggest, with a large agent market; then Greece,
  Serbia, North Macedonia). Each one needs more than translated screens: its own portal import (ours reads
  alo.bg), a native voice, local prices, VAT and invoices, support in the language, and articles for its search.
  Worth it once Огледом has paying agencies in Bulgaria.
- **The app's own screens in other languages:** only with a new market; build them through translation files
  then, not before.

## AI agent for real estate (discussed 2026-12-22; the site copy now leads with the assistant)

Position Огледом as an AI assistant for listings, with video as one of its skills. Not a general "do anything" AI:
an agent that finishes the jobs agents already do, with the agent's approval. In this order:

1. **Instant replies to buyers.** A request from a property page (or later Facebook/Instagram messages) gets an
   answer at once, any hour: the property's facts, two or three questions (budget, cash or loan, when) and viewing
   times to choose from. The agent sees the conversation and takes over. Facts only from the property's own data.
2. **The agent starts things by itself.** New property: photos to review, video, banner „Нова оферта“ and texts,
   waiting for approval. Status or price change: the matching banner and post. „Продаден“: the post. Later a
   per-job "do it without asking" switch.
3. **Weekly report for the owner** (views, requests, what was done): helps agents keep their sellers.
4. **Price guidance** from comparable listings, only with reliable data; never guessed.

Rules: nothing published without approval at the start; never the address in AI calls, videos or file names;
no posting to imot.bg or alo.bg by getting around their bot checks (a "copy everything for the portal" button
instead); no avatars of real agents (consent, fake-video risk, weak Bulgarian lip sync). AI costs must be covered
by the prices (the price decision is still open).

## Photo enhancement (asked 2026-12-22; light/colour built, the rest not decided)

- Built: light, colour and sharpness in the browser, one photo at a time with a before/after slider; the agent
  keeps each improved photo or not, and the original can always come back (no bulk improve).

- Still open, in-house: straightening verticals.
- With an outside AI image service (about €0.02–0.10 a photo): blue sky, declutter or remove an object, virtual staging.
- Rules if built: the original is always kept; edited photos are marked as edited, since showing a different sky or
  removed defects can mislead buyers (agencies label "виртуално обзавеждане" etc.); never remove fixed defects
  (cracks, damp, power lines). Paid plans only, or a monthly allowance.

## Everything for the listing (the direction)

General AI tools will soon make a nice image, and later a video, in a minute. Огледом's lasting value is the
workflow around a property: the agency's brand saved once, the listing imported, the team in one place, and
every piece of marketing for the property made and kept together. "Everything for marketing a listing, in one
place", not "a video maker". Build in this order:

### 1. More from the same property (quick wins)
- ~~**Text for the portals:** a title and longer description for imot.bg and alo.bg.~~ Built („Обява за сайт“).
- ~~**More banners:** „Нова оферта“, „Ексклузивно“, „Резервиран“, „Ден на отворените врати“.~~ Built.
- ~~**Every format:** the video in 4:5, a Story image (the banners' Story size) and a carousel.~~ Built.
- **Translations:** text and video in English, maybe Russian and German, for foreign buyers (the coast).

### 2. Public page for each property (built: link, QR code, „Заявете оглед“, 3D tour)
- **One link per property:** photos, video, details and the agent's contact, to send by Viber or put in a post.
- **QR code** for the window sign and printed leaflets.
- **„Заявете оглед“:** a buyer leaves a phone number and the agent is notified. Brings agents clients, the
  thing they pay for most willingly.
- **3D tour:** a field for a Matterport (or Kuula, 360°) link, embedded on the page, with a „3D разходка“ badge
  and a line in the post text. We don't make tours (that needs a scan on site); deeper Matterport integration
  only if many agents use it, as its developer access needs an agreement and a paid plan.
- **Rules:** the agent chooses what shows; no owner names or exact addresses. It's the first step to agent pages.

### 3. The property's life (built: statuses, history, tabs on the property page)
- **Statuses:** Нова → Намалена цена → Резервиран → Продаден. Each change makes the matching content: a new
  price makes a new video and the „Намалена цена“ banner.
- **History:** everything ever made for the property, in one place. This is what a general AI tool can't copy:
  Огледом remembers the property and the agency.

### 4. Winning the seller
- **Report for the owner:** what was done for their property and how many people opened its page, so the agent
  can show the seller they're working.
- **Presentation for winning a listing:** „Как ще рекламираме Вашия имот“, with a sample video from the
  seller's own photos. Helps agents win exclusive contracts.

### 5. Publishing straight to Facebook, Instagram and TikTok (in progress)
- **Tab:** „Реклама“ is renamed „Публикуване“; each channel gets a „Публикувай“ button.
- **First, quick (built):** „Сподели“ on each channel: on phones it copies the text and hands the video to the
  apps already installed; on computers it downloads the video, copies the text and opens the site.
- **Through a posting service, not our own Meta and TikTok apps:** the service already has Meta's and TikTok's
  approvals, so we skip business verification, app review and the TikTok audit. Start with **Zernio**: the first
  2 accounts are free with per-post analytics, then about $6 a month per connected account ($3 after 10). Each
  Facebook page, Instagram and TikTok is one account, so about 3 per agency. At 10–15 agencies, get a quote from
  bundle.social (no per-account charge, but no analytics on its free plan). Ayrshare: too expensive for us
  ($299–599 a month). The code keeps the service behind one file, so it can be swapped.
- **What it does:** the agency connects its accounts once; „Публикувай“ posts the video (Reels, TikTok), the
  carousel or a banner with the channel's text, now or at a set time.
- **Analytics:** for posts published through Огледом, likes, comments, views and shares per post, shown under
  each channel and in История; they feed the owner's report (step 4). Posts shared by hand can't be counted.
- **Cost:** a paid-plan feature, since each connected account costs us money.
- **Built:** connect, publish the video now or later, posts with views, likes, comments and shares. Next: carousels and banners, and a link from Zernio's webhooks instead of checking.
- **Setup:** the owner creates the Zernio account and adds its API key; we test on Огледом's own pages first.
- **Rules:** we post only what the agent chose, to accounts they connected; access removable any time; the
  privacy policy names the posting service before it goes live.

### 5b. Brand styles made by AI
- **What:** from the agency's logo and colours, AI proposes a few distinct looks for the video and banners
  (colours of each part, fonts, layout), so two agencies never look alike. The agent picks one and can adjust it.
- **From their website (if they want):** the agent pastes the agency's site address; we read the logo, colours
  and fonts from the page and fill in the brand. Only the public page they gave us; they confirm before saving.

### Site copy: everything for advertising a listing, with AI made for real estate
- **What:** change the home page, pricing and articles from "a video from photos" to "everything to advertise a
  property, in one place": video, banners, carousel, texts for each network, the property page with requests,
  and publishing.
- **The AI angle:** AI that knows real estate in Bulgaria: it writes each network's text and the portal listing
  from the property's facts only, never invents features, keeps prices and the address straight, and remembers
  the agency's brand and every property's history. A general AI tool starts from zero each time.
- **Wait for:** publishing (step 5), so the copy promises only what is built.

### 6. Later
- Agent pages and portfolio, photo improvements: see below.

### Not planned: copying listings from the portals
An aggregator built by scraping imot.bg and alo.bg: database rights, the portals' terms, copyright in photos and
texts, and personal data make it risky, and it would set the portals and agents against us. A listings search
can come later from agents' own property pages and agency feeds sent with their permission.

## Video layout, next pass

**Built 23 Dec 2026:** three layouts chosen in „Марка“ (Класически, Минимален, Премиум), with the
staggered text, sliding bands, self-drawing accent line and moving transitions below. Still open: room
labels, a per-property choice, and „в премиум стил“
in Помощник. Banners and the carousel got the same looks on 24 Dec 2026.

Measured from a stock "real estate reels" template preview (frames at 0.1 s). Take the timing and
the principles, never its look: Огледом keeps its own design. Waits until agents use the product.
The square / 4:5 frame with a gentle pan and sliding bands is already on the `video-layout` branch.

- **Transitions 0.5–0.6 s with motion,** not hard cuts: the next photo slides or wipes in from the
  top in about 0.6 s, the old text block slides out in about 0.4 s, the new text follows.
- **Text staggered:** first line, second line about 0.15 s later, each short line of detail another
  0.1–0.15 s; each part fades and rises in about 0.3–0.4 s with an ease-out. A thin accent line under
  the title grows slowly (about 1.5 s).
- **The first 1.5 s:** photo alone for 0.2 s, then the headline panel wipes in (0.4 s) and the price
  is on screen by about 1.4 s. Ours shows the price at once; animate it in, but stay that fast.
- **Layout:** photo on the top two-thirds, a solid brand-colour block below with the title and one or
  two short lines; or the photo full-bleed with text on a semi-transparent panel. Two brand colours
  plus white. Photos zoom slowly the whole time.
- **Pace:** that template holds each room 5–8 s because it has no voice. Ours is led by the voice,
  so 2.5–4 s per photo stays right; don't copy their slowness.
- **Room labels** („Хол“, „Кухня“, „Спалня“) on each photo make a video easy to follow without sound.
  We don't know the room of each photo: either the agent picks it, or an image model suggests it.
- **End card** held about 5 s: logo, name, phone, website.

## Video for listing sites (alo.bg, imot.bg)

alo.bg's terms (https://www.alo.bg/agreement.html, checked 23 Dec 2026) allow video in a listing, but:
7.14 no phone, e-mail, website, link or social profile in the title, text, photos or video (contacts only
in the site's own fields); 7.13 no added labels („Топ оферта“, „Хит“), frames, graphic elements or
effects that make the listing stand out; 7.8 no photos or video generated or substantially changed by AI
in a misleading way; 7.16 no logos or addresses of other listing sites. Our video ends with the phone
and logo, so it can't go there as it is.
- **What:** a second, clean version of each video for listing sites: the photos, gentle motion and
  maybe the voice, without the phone, website, price labels or badges. Download it next to the normal one.
- **Why:** 1 of 90 listings checked on alo.bg had a video; being the one with a video on the portal is
  the strongest promise we can make. Check imot.bg's own rules before saying it works there.
- The listing-site text no longer adds the phone (fixed 23 Dec 2026).
- **Built 23 Dec 2026:** every new video also makes `video-obyava.mp4` (1080×1080, photos, motion and
  voice; no phone, name card, price band, subtitles or end card). „Сайтове за обяви“ offers it.
  Still open: check imot.bg's rules, then write blog item 6.

## Positioning: the honest agent

Buyers and owners are often harsh about agents (Facebook groups that ban them, angry comments), mostly
after overpriced listings, fake or misleading photos and pushy calls. Don't argue with that; side with
it. Огледом makes the honest way the easy way: real photos only, light fixes shown before and after,
facts only from the listing, no shouting texts. Site and ads can say so, e.g. „Обяви, на които
купувачите вярват“. Also worth it: a page or post for owners on how to tell a good agent.

## Market research (23 Dec 2026)

**Market** (cite only primary figures when writing):
- Deals: 129 431 in Jan–Sep 2026 against 159 338 a year earlier (−18.8%, Registry Agency data via
  fakti.bg); Q3 alone −22.1%.
- Prices still rising: НСИ house price index Q2 2026 +15.5% a year, +4.5% on the quarter. Q3 is due
  from НСИ on 23 Dec 2026: check nsi.bg before quoting.
- Agents' own commentary (investor.bg, plovdiv24, primoplus, dbr.bg): selling takes longer (one says
  90–100 days instead of ~30), overpriced listings sit, buyers ask more and negotiate more.

**Listings** (90 apartment-for-sale listings, first results page on alo.bg in София, Пловдив, Варна
and Бургас; imot.bg refuses automated visits; Facebook and Instagram need a login, so not checked):
- Video: 1 of 90 has one, although alo.bg lets agents upload video. One builder offers a 3D tour.
- Texts are long (median 230 words), but 65 of 90 have 3+ words in capitals, 24 several „!“, 17 emoji.
- Only 1 mentions Facebook or Instagram; none mentions a price cut in the text.
- 10 sellers have 43 of the 90 visible listings; 14 are builders selling „без комисиона“.
- Limits: one portal, apartments only, first page (promoted listings weigh more).

**What it suggests:**
1. Lead with video for the listing: almost nobody has it, and in a slower market standing out matters.
   Make sure our MP4 can be uploaded to alo.bg (and imot.bg) and say so; write blog item 6.
2. The real pain is overpriced listings and owners who won't lower the price. The weekly owner report
   (see „AI agent for real estate“) and the „Намалена цена“ banner answer that; sell them that way.
3. Articles: market cooling (item 3, with the figures above), „Имотът не се продава: 7 причини“, how
   to talk to the owner about price.
4. Builders selling new flats directly are a segment worth a look (many units, ad budgets), but their
   photos are often renders: our rule is real photos only, so decide first.
5. Ask agents directly (5 calls): how long listings sit now, how they convince owners on price, why
   they don't post video, what they'd pay for.

## Blog: next articles

Every article leads to a tool that helps with what it's about; give each post its own closing box
(e.g. a „Продаден“ banner after a sold-property article) instead of always the video one. Spread the
dates a few days apart. No forecasts of our own and no legal topics (documents, taxes, notaries):
market figures only as context, cited and linked (НСИ, Капитал, БНР).
alo.bg and imot.bg publish listings but no advice articles, so practical „как да…“ topics are open;
market news belongs to the news sites, so take it from the agent's side.

Search phrases (checked with Google's suggestions, Dec 2026): titles follow what people type, e.g.
„реклама на недвижими имоти“ (the main guide, /blog/reklama-na-nedvizhimi-imoti, linked from the
footer and the other posts), „обява за продажба на имот“, „как да снимам с телефона“, „как да продам
апартамента си бързо“, „как да стана брокер на недвижими имоти“. Keep slugs when retitling. Don't aim
at the bare word „имоти“ (portals own it) or at „продаден имот“ (people mean tax there).

In order:
1. ~~**Продаден имот: как да го обявите във Facebook и Instagram** → „Продаден“ banner.~~ Written (out 26 Dec).
2. ~~**Намалена цена на имот: кога и как да я обявите** → „Намалена цена“ banner.~~ Written (out 30 Dec).
3. ~~**Пазарът на имоти се охлажда: как да продавате, когато сделките намаляват** → video.~~ Written (out 23 Dec).
4. **Как да станете брокер на недвижими имоти** (requirements only from official sources) → brand, video.
5. ~~**Как да продам апартамента си бързо** (for owners; they pick an agent) → video.~~ Written (out 3 Jan).
6. **Как да качите видео в обява в imot.bg и alo.bg** (check each site's current steps) → video. Wait for the „video for listing sites“ version below: our normal video breaks alo.bg's rules.

Written: „Имотът не се продава: 7 причини и какво да промените“ (out 7 Jan) → video. Later: „Евро и имоти: как да пишете цената
в обявата“, „Как брокерът да намери първите си клиенти“, „Личен бранд за брокер“, „Как да отдадете
апартамент под наем“, „Reels и TikTok за имоти: 10 идеи“.

## Agent pages

### Public page for each agent (strongest of these)
- **What:** `ogledom.bg/a/<name>`: the agent's photo, phone, brand colours and their current
  properties with videos. A link for the Instagram bio, Viber status, email signature and business card.
- **Why:** agents, new and independent ones most of all, have no page of their own; it makes them look
  established. Every page a client opens shows Огледом, so it also brings new agents.
- **Rules:** the agent chooses which properties show and can turn the page off; no owner names or exact
  addresses; it is a portfolio, not a search portal: don't compete with imot.bg and alo.bg.

### Agency websites (paid service, the step after agent pages)
- **What:** a proper website for an agency or independent agent on their own domain: their listings,
  videos, banners and brand, built from the pieces Огледом already has.
- **Why:** agents already pay for websites, often slow and hard to change. They'd buy from the person
  who already makes their videos, not from a stranger. One site is worth months of €19 plans, so it
  brings money sooner, and building them shows what agencies struggle with.
- **Steps:** free agent page on ogledom.bg → paid site on their domain.
- **Rules:** a fixed package (what's included, price, delivery time) with a setup fee plus a monthly
  fee for hosting and updates; anything beyond the package is extra. Sell the result (clients, a
  professional look), not the speed.
- **Test first:** one line in the outreach emails, e.g. „Правим и сайтове за агенции, свързани с
  видеата и обявите Ви“. Build only if two or three agencies ask about it.

## Who to reach

### New and independent agents
Not a separate product: a marketing angle. Someone starting out needs to look professional on a small
budget (videos, banners, their own page). Blog posts and outreach aimed at them, e.g. „Как да започнете
като независим брокер“.

### Private sellers and landlords
Blog posts only, no product changes: they list once, so the free videos cover them. Exception worth
watching: landlords with a few flats re-let every year; if they show up in sign-ups, a small plan for
them may make sense.

## Photo improvements

The site promises real photos ("без генерирани или „подобрени“ кадри"). Both features below keep that
promise: they improve how a photo looks, never what the property is. If either ships, reword the home
page FAQ to say so, e.g. „подобряваме светлината, не променяме имота“.

### 1. Light, colour and straight lines (first)
- **What:** an option when making a video (and later for the listing photos) that brightens dark
  rooms, fixes yellow or blue light, balances bright windows against dark rooms, sharpens a little and
  straightens tilted vertical lines.
- **Why:** most phone photos of properties are too dark and crooked; this helps every listing.
- **How:** classic image processing, no AI service needed; part of it can run in the FFmpeg pipeline
  that already makes the videos. Cheap enough to offer on every plan.
- **Rules:** the agent can turn it off and compare before and after; the original photo is kept.

### 2. Remove a temporary object (later, paid plans)
- **What:** „Махни предмет“: the agent marks an area on a photo (cables, bottles, towels, fridge
  magnets, a parked car, a person in a mirror) and an AI inpainting service fills it in. Also: blur
  faces, number plates and family photos for the owner's privacy.
- **Why:** saves the agent tidying up and re-shooting.
- **How:** an outside AI service, a few cents per photo, so on paid plans with a monthly allowance.
- **Rules:**
  - only temporary things: never cracks, damp, stains, wear, neighbouring buildings, the view or
    anything a buyer would see at a viewing;
  - the agent sees before and after and approves every change; nothing is applied automatically;
  - edited photos are marked as edited, and the original is kept;
  - weak on large objects and patterns (tiles, parquet): show a warning and make undo easy.

### Not planned
Sky replacement, virtual staging (adding furniture), removing defects. They mislead buyers at the
viewing, can count as misleading advertising (a risk for the agent) and break the site's promise. If
staging is ever added, only as a clearly labelled extra version next to the real photo.
