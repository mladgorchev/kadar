# Ogledom – property video prototype

This app is for Bulgarian real estate agents. They paste an alo.bg listing link, or fill in a property's details and upload its photos, and the app returns a vertical 1080×1920 MP4, plus a 1080×1350 (4:5) copy for the Facebook and Instagram feed, cut from it in a few seconds (`cropToFeed` in `lib/render.ts`; everything on screen sits inside that window, `FEED`). Videos made before the 4:5 copy existed have no 4:5 link. The video has a slow zoom or pan on each real photo, crossfades, a price and facts band, a Bulgarian (or English) voiceover, karaoke-style subtitles, music and a branded end card. It covers the "First build session" in the MVP brief. There are no accounts yet: the agency profile is saved in the browser.

## Put it online (Supabase + Vercel)

Both have free plans that are enough for testing with the first agents. Total setup is about 15 minutes, all in the browser.

**1. Supabase (database + file storage)**

1. Create a project at supabase.com. Pick the **Frankfurt (eu-central-1)** region, closest to Bulgaria.
2. Open **SQL Editor → New query**, paste the contents of `supabase/migrations/0001_jobs_and_storage.sql`, and click **Run**. This creates the `jobs` table and a private `kadar` storage bucket. Then do the same with `supabase/migrations/0002_agencies.sql` (saved agencies and their branding) `supabase/migrations/0003_workspaces.sql` (accounts: workspaces, team members, invite links) `supabase/migrations/0004_properties.sql` (properties: each listing with its details, photos and videos; existing videos are grouped into properties) `supabase/migrations/0005_video_style.sql` (each agency's video colours and second font) `supabase/migrations/0006_billing.sql` (paid plans through Stripe) and `supabase/migrations/0007_property_pages.sql` (public property pages and viewing requests).
3. Open **Project Settings → API** and copy the **Project URL** and the **secret key** (or the legacy `service_role` key). Keep the key private: it can read and write everything.

**2. Vercel (the app)**

1. At vercel.com, choose **Add New → Project** and import the `mladgorchev/kadar` GitHub repository. Leave the build settings as they are.
2. Under **Environment Variables**, add:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | the Project URL |
   | `SUPABASE_SECRET_KEY` | the secret key |
   | `NEXT_PUBLIC_SUPABASE_URL` | the Project URL again (the browser needs it for sign-in) |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the **publishable** key (or the legacy `anon` key): safe in the browser |
   | `OWNER_EMAIL` | your email: your workspace has no video limit and takes over agencies and videos made before accounts |
   | `NEXT_PUBLIC_EMAIL_CODE_LOGIN` | `true` to sign in with a code sent by email (password becomes the fallback). Only once email sending is set up: see below |
   | `ACCESS_CODE` | only without accounts: a code people must enter (stops strangers spending your credits) |
   | `ANTHROPIC_API_KEY` | for the script (optional: without it the template is used) |
   | `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` (or the Google/Azure keys) | for the voice (without one there is no voiceover) |
   | `ELEVENLABS_VOICE_ID_MALE` | a second voice for the "Мъжки глас" choice (optional) |
   | `ELEVENLABS_MODEL` | e.g. `eleven_v4` (optional; default `eleven_multilingual_v2`) |
   | `TTS_PROVIDER` | `elevenlabs` to use it even if another voice key is set (optional) |
   | `CRON_SECRET` | any long random text: only Vercel's daily clean-up can then call `/api/cron/cleanup` (recommended) |
   | `PHOTO_RETENTION_DAYS` | days a property keeps its photos after its last edit or video (optional; default 90) |
   | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | for paid plans: see "Payments (Stripe)" below (optional: without them the plan page shows the plans and "Пишете ни") |
   | `SITE_URL` | the site's address, e.g. `https://ogledom.bg`, for Stripe's return links (optional; default: the address the request came to) |
   | `NEXT_PUBLIC_CONTACT_EMAIL` | the "Пишете ни" link for large agencies on the plan page (optional) |
   | `NEXT_PUBLIC_APP_NAME` | the app's name (optional; default Огледом, in Cyrillic so it reads as „оглед“ and not as the English "ogle") |
   | `NEXT_PUBLIC_APP_DOMAIN` | the site's domain, e.g. `ogledom.bg`: free English videos end with it instead of "Made with Огледом" (optional) |
   | `CONTACT_EMAIL`, `CONTACT_PHONE`, `DEMO_VIDEO_URL` | for the public pages (optional): the email in the footer and the "Пишете ни" button, a Viber button, and a real sample video in the phone on the home page |
   | `BUSINESS_ADDRESS` | the postal address on the legal pages (required for a UK sole trader trading under another name) |

3. Click **Deploy**. Every push to `main` deploys again automatically. After changing environment variables, redeploy (Deployments → ⋯ → Redeploy).

The functions run in Frankfurt (`vercel.json`), next to the database.

**Sign-in with a code by email**

Off until email sending works, because Supabase's built-in email only sends 2 emails an hour and only to your own team.

1. Set up an email service for the domain, e.g. [Resend](https://resend.com): add its DNS records to the domain, then in Supabase → Authentication → Emails → SMTP Settings turn on custom SMTP and paste its host, port, user and key. Sender: e.g. `noreply@ogledom.bg`.
2. In Supabase → Authentication → Emails → Templates, set **Magic Link** and **Confirm signup** to the template in `supabase/templates/sign-in-code.html` (the subject is in its first line). The default templates only have a link, not the code.
3. In Vercel set `NEXT_PUBLIC_EMAIL_CODE_LOGIN=true` and redeploy.

The sign-in page then asks only for the email, sends a 6-digit code (valid 1 hour, a new one after 60 seconds), and signs the person in, creating the account the first time. Existing password accounts can use either. Someone who signs up with just an email gets a workspace named after the first brand they save.

**Payments (Stripe)**

Plans are counted in properties: a property is used the first time a video is made for it, and more videos of it are free (`lib/property-count.ts`), with three guards against reusing an old property for a different one:

- **Photos decide.** Each video stores a fingerprint of every photo (`lib/fingerprint.ts`: a 64-bit difference hash made with FFmpeg, the same for a resized or re-compressed copy). A new video is compared with the first video of each "count" of the property: if at least half of its photos were in one, it belongs to that count; otherwise it is counted as a new property (`jobs.input.countKey`), and the agent is told why if the plan has no room left. Photos without detail (a plain wall) and videos from before fingerprints never cause a recount.
- **The place is fixed.** Once a property has a video, its city and quarter can't be changed (the fields are locked and the API refuses it); another place is another property.
- **Fair use.** At most 10 videos per property in 30 days (`PROPERTY_VIDEOS_CAP`, `PROPERTY_VIDEOS_DAYS` in `lib/plans.ts`).

| Plan | Price | New properties | Tag |
|---|---|---|---|
| Безплатен | €0 | 3 to start with, then 1 a calendar month | yes |
| Агент | €19/month | 20 per billing month | no |
| Агенция | €59/month | 80 per billing month | no |
| Голяма агенция | by agreement | a Stripe price with `metadata.plan=agency` and `metadata.limit=200` (or any number) | no |

Founders' price: promotion code `OSNOVATEL` takes €7 off Агент for as long as they stay (€12/month), first 20 agencies.

1. Make the plans in Stripe once per mode (test, then live): `STRIPE_SECRET_KEY=sk_… npx tsx scripts/stripe-setup.ts`. It creates the two monthly prices (found by lookup key, `ogledom_agent_monthly` and `ogledom_agency_monthly`), the founders' coupon and code, and the customer portal (card, invoices, company details, change plan, cancel at the end of the month). Safe to run again; a changed price in `lib/plans.ts` makes a new Stripe price and moves the lookup key to it.
2. In Stripe → Developers → Webhooks, add an endpoint `https://<site>/api/billing/webhook` with the events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated` and `customer.subscription.deleted`. Copy its signing secret (`whsec_…`).
3. In Vercel set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, and redeploy.
4. In Stripe → Settings: turn on emailing invoices and receipts (Customer emails), and add the invoice footer for business customers outside the UK, e.g. "Reverse charge: the customer accounts for VAT". The checkout always asks for the company's legal name (it can differ from the workspace name), the address and ЕИК/VAT number, which go on the invoices; the workspace name is only the first guess for the customer's name.

The plan page (`/app?view=plan`) shows the plan and its use, and opens Stripe's checkout or customer portal; only owners and admins can pay or change the plan. The webhook reads the subscription back from Stripe and sets the workspace's plan; a failed renewal keeps the plan while Stripe retries (`past_due`), and a cancelled subscription returns the workspace to the free plan at the end of the paid month. The `OWNER_EMAIL` workspace is never changed by Stripe. To move to another Stripe account (e.g. a company instead of a sole trader): run the setup script with the new key, change the two settings, and move existing subscriptions.

**How it fits Vercel's limits**

- **Uploads:** photos go from the phone straight to Supabase Storage with signed URLs, so they don't hit Vercel's 4.5 MB request limit.
- **Rendering:** the render runs in the `/api/jobs/[id]/start` function after it responds (`after()`), within its 300-second limit, which is the most the Hobby plan allows. An 8-photo, 26-second video took about 45 seconds on one CPU in testing. If a render is ever cut off, the job shows an error after 6 minutes.
- **Bundle:** FFmpeg ships with the function through the `ffmpeg-static` package (77 MB of the 250 MB allowed), with the fonts in `fonts/`.
- **Plan:** Vercel's Hobby plan is meant for personal, non-commercial projects. Check their terms, and move to Pro once agencies are paying.

**Storage:** a property keeps its photos (up to 30, in `properties/<id>/`) so the agent can make more videos later. Each video copies the photos it uses into its job folder and deletes them once it is made. Once a day (`vercel.json` → `crons`, 03:17 UTC) `/api/cron/cleanup` deletes the photos of properties not edited or used for a video in `PHOTO_RETENTION_DAYS` (90) days; the property, its details and its videos stay, and the page asks for the photos again. Videos stay in the bucket, and their links are valid for 7 days. The Supabase free plan includes 1 GB of storage: a video is a few MB and a property's photos about 5–10 MB.

## Run it on your own computer

You need Node 22+. FFmpeg comes from npm.

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

Then open http://localhost:3000 for the home page, or http://localhost:3000/app for the app. Without the Supabase variables, jobs and files are kept in `data/jobs/` on disk. With them, the local app uses your Supabase project, the same as Vercel does.

The app runs end to end without any keys: a template script, and a robotic `espeak-ng` test voice if that is installed (`apt install espeak-ng`). For real videos, add `ANTHROPIC_API_KEY` and one TTS provider.

To check the renderer without the UI, run `npm run test:render`. It uses `data/sample/p*.jpg` and `data/sample/logo.png`.

## How it works

| Step | File | Notes |
|---|---|---|
| Home page | `app/page.tsx`, `app/landing.css`, `components/Site.tsx` | For brokers and agencies: the outcome heading, the phone with a sample video (`DEMO_VIDEO_URL`, else an illustration), where the video can go, cards for brokers / agencies / social media, how it works, short prices, FAQ. `Site.tsx` has the header and footer shared by all public pages. The app itself is at `/app`. |
| Prices | `app/ceni/page.tsx`, `lib/plan-cards.ts` | `/ceni`: plan cards, a comparison table and price questions. The plan cards and their wording live in `lib/plan-cards.ts`, shared with the app's „План и плащане“ view; limits and prices come from `lib/plans.ts`. |
| Blog | `lib/blog.ts`, `content/blog/*.md`, `app/blog/` | `/blog` and `/blog/<slug>`. To add a post, add a markdown file to `content/blog/` (the file name is the address) starting with `title`, `description` and `date` (YYYY-MM-DD) between `---` lines; a post with a future date stays hidden until that day's next deploy. The converter handles headings, lists, quotes, bold, italic and links. `app/sitemap.ts` lists the pages and posts and `app/robots.ts` keeps `/app`, `/api`, `/login` and invites out of search. |
| Import from a listing link | `lib/listing-import.ts`, `POST /api/import`, `GET /api/import/photo` | alo.bg only. Reads the listing's facts table, description and full-size photos (in page order). Photos pass through `/api/import/photo`, which only fetches `www.alo.bg/user_files/…_big.jpg`, so the browser can resize them like its own uploads. imot.bg is behind Cloudflare and blocks server requests, so the app tells the agent to fill in the form instead. |
| Properties (Имоти) | `lib/properties.ts`, `/api/properties…`, `app/app/Properties.tsx`, `app/app/PropertyPage.tsx` | The main record. A property is made from a listing link (details and photos filled in) or by hand, and holds its details, voice text, photos (up to 30; a video uses the first 15) and its videos (`jobs.property_id`). Details save automatically. "Ново видео" saves the latest edits, copies the photos into a new job and renders it; one property can have any number of videos. The list shows each property with its cover, price and video count; `?p=<id>` opens one. |
| Banners (Нова оферта, Ексклузивно, Намалена цена, Ден на отворените врати, Резервиран, Продаден, Отдаден) | `lib/banner.ts`, `app/app/BannerCard.tsx` | On the property page, for a property that has a video. One still image in the agency's colours, heading font, logo and phone, drawn in the browser on a canvas (the preview is the downloaded JPEG, nothing is rendered on the server). Two layouts (one large photo with a round badge; a collage with a corner ribbon, a coloured card, facts and two more photos, a contact bar) in two sizes: 1080×1350 for the feed and 1080×1920 for Stories, which keeps clear of the apps' buttons at the top and bottom. „Продаден“, „Отдаден“ and „Резервиран“ follow the property type (продадена къща, продадено студио). „Нова оферта“ and „Ексклузивно“ show the price (optional); „Намалена цена“ asks for the old and new price; „Ден на отворените врати“ asks for the date and hours. Each kind has its own default colour unless the brand sets an accent. A ready post text comes with it. Free-plan banners carry „Създадено с Огледом“. Banners don't count toward the plan. |
| Photos, reorder, cover | `app/app/PropertyPage.tsx`, `app/app/shared.ts` | Photos are downscaled to 2400 px and re-encoded as JPEG in the browser. That keeps mobile uploads small and fixes EXIF rotation. They upload straight to Storage with signed URLs. |
| Caption for social posts | `lib/caption.ts`, `POST /api/caption` | Claude writes 3–5 short lines from the facts (same model and rules as the script); the contact line and up to 10 hashtags (city, neighbourhood, type, agency) are built in code, so they only contain what is in the form. English captions get Latin-letter hashtags. |
| Listing text for the portals | `lib/caption.ts` (`generatePortalText`), `POST /api/caption` with `kind: "portal"` | The „Обява за сайт“ tab of the same card: a title (up to 60 characters) and a 110–200 word factual description for imot.bg, alo.bg and others, from the form's facts only, no emojis or hashtags; the contact line is added in code. Without the AI key, a plain text built from the form. |
| Carousel | `lib/carousel.ts`, `lib/zip.ts`, `app/app/CarouselCard.tsx` | On the property page, for a property with a video. 1080×1350 slides drawn in the browser like the banners: a cover (first photo, price, title, place, facts, „Още снимки →“), the next photos with the logo, and a contact slide in the brand colour. Up to 10 slides; a slider picks how many photos. „Сподели“ (where the browser can share files, i.e. phones) hands all slides to Instagram, Facebook or the gallery; „Изтегли всички“ saves a ZIP (stored, no compression); a tap on a slide saves just that one. |
| Property page and viewing requests | `lib/pages.ts`, `app/i/[code]/`, `app/app/PageCard.tsx`, `/api/properties/[id]/page`, `/api/pages/[code]/…`, `/api/leads` | „Страница на имота“ on the property page publishes ogledom.bg/i/<code> (8 characters, no look-alike letters): photos, video, details, the agent's description, a 3D tour (Matterport, Kuula and Momento360 embedded, other links as a button), the agency's phone and a „Заявете оглед“ form. The agent can hide the price or the video, and hide the page (the link then gives 404). Photos and the video are served through redirects to fresh signed links, so the page's own links never expire. Not indexed; no Clarity or cookie notice on these pages; views counted (`page_view`, bots skipped). Requests: name, phone, message, consent; a hidden field, a minimum time, 5 per address per 10 minutes and 30 per property a day keep spam out. They show on the property and under „Заявки“ in the sidebar with a count of new ones (checked every minute, with a browser notification); if `RESEND_API_KEY` and `EMAIL_FROM` are set, the workspace's members also get an email. Photos of a published page are kept by the 90-day clean-up. Supabase only. |
| Property page: header, statuses, „Публикуване“, history | `app/app/PropertyPage.tsx`, `app/app/PropertyLife.tsx`, `lib/properties.ts` (`status`, `oldPrice`, `log`, `texts`, `address` in `data`), `PUT /api/properties/[id]` (`status`, `event`), `/api/caption` (`kind`: facebook, instagram, tiktok, portal) | One header box: back, the property's name (its address when set, else the title), the status as a dropdown (В продажба, Намалена цена asks for the new price and keeps the old one, Резервиран, Продаден, Отдаден; after a change a line offers what to make next), „Ново видео“, and the tabs: Снимки, Данни, Реклама, Страница, История (`?t=`). Публикуване has its own menu (`?c=`): Видео (made once), Facebook (text, 4:5 video, 4:5 banner, carousel), Instagram (text, Reel, carousel, Story banner), TikTok (text, 9:16 video), Сайтове за обяви (listing text, video, how to add it). Each channel's video has „Сподели“: it copies the channel's text, then on a phone hands the MP4 to the share menu; on a computer (browsers can't pass files to apps) it downloads the video and opens Facebook, Instagram or TikTok in a new tab. The carousel's „Сподели“ copies the text too. Each channel's text is written on first opening with its own length and hashtags (Facebook 4, Instagram 14, TikTok 5), kept in `data.texts`, and flagged when its price no longer matches the property's. The status shows in the list and on the public page. History: status changes, videos, banners and carousels downloaded, texts copied, videos shared, page published or hidden (last 100). The server keeps status, old price and history, and keeps the texts when a save doesn't send them. The address is for the agency only and never reaches the AI, the video, banners or the public page. No migration. |
| Property numbers | `supabase/migrations/0008_property_numbers.sql` (columns, trigger, backfill), `ref` in `lib/properties.ts`, `refs` in `/api/workspace`, „Номера на имотите“ in Екип | Like Shopify's order numbers: each workspace sets a prefix, next number (default 1001) and suffix; a trigger gives each new property the next one, and it never changes after (changing the prefix affects only new properties). Agents can type their own in Данни (unique per workspace). Shown in the list (and searchable), the property header, viewing requests and their email, and as „Реф. №“ on the public page. |
| Publishing through Zernio | `lib/zernio.ts` (all Zernio calls), `lib/publish.ts`, `app/app/PublishCard.tsx`, `app/app/Social.tsx`, `/api/publish` (accounts, connect, disconnect), `/api/properties/[id]/publish` (post, list with stats) | Needs `ZERNIO_API_KEY`; without it the channels show only „Сподели“ and downloads. Paid plans only (each connected account costs about $3–6 a month); free plans see an offer. Each workspace is one Zernio profile (externalId = workspace id), made on first use. Owners and admins connect the agency's Facebook page, Instagram (Business or Creator) and TikTok once, in „Социални мрежи“ (`app/app/Social.tsx`), with hints for each network's login screens; Zernio first shows a short Огледом screen, then brings them back there. Profile names carry the workspace id because Zernio wants them unique, and a profile is reused only when its externalId is the workspace's own. „Публикувай“ posts the newest video with the channel's text, now or at a set time up to 6 days ahead (the video link is signed for 7): Facebook gets the 4:5 copy, Instagram a Reel shown in the feed, TikTok public. Posts are kept in `data.posts` (last 60) and logged in История; the list shows status, a link, and views, likes, comments and shares (Zernio refreshes them about every 90 minutes). „Публикуване“ is organised by product (Видео, Банер, Карусел, Сайтове за обяви); under each, „Къде публикувате“ picks Facebook, Instagram or (video only) TikTok, with that network's text (a banner posts its own text), „Публикувай“ and that product's posts. Banners (4:5 only; Story banners are posted by hand) and carousels (2–10 slides) are drawn in the browser, uploaded through `/api/properties/[id]/media` to `properties/<id>/posts/` and posted as images (Instagram: a carousel for several); they are deleted with the property. Each banner type is its own item under „Банери“ in the menu. A property counts toward the plan at its first video, or the first time a banner or carousel is downloaded, shared or published (`/api/properties/[id]/count`, `countForImages` in `lib/property-count.ts`): the mark is kept in `data.counted` with the photos' fingerprints, so the same photo rules apply, and `usageFor` adds these marks to the videos' counts. Publishing images checks it on the server too. Photos open full screen with `components/Lightbox.tsx` (arrows, keys, swipe; swipe down closes), on the property's Снимки tab and on public pages (`app/i/[code]/Gallery.tsx`). Posts can be cancelled while scheduled (all networks) or deleted from Facebook once published (`DELETE /api/properties/[id]/publish?post=`, Zernio v1 `DELETE /posts/{id}` and `POST /posts/{id}/unpublish`); Instagram and TikTok don't let apps delete posts, so the list says to delete them there. Published posts of the last 60 days are checked every 2 hours for having been removed by hand (`removedFromPlatformAt`, documented for Zernio v2; read from v1 if it's there). Named in the privacy policy. |
| Script | `lib/script.ts`, `POST /api/script` | Claude (`claude-opus-5-5`, low effort, server-side refusal fallback on), 40–52 words ≈ 19–25 s of voice. Uses only the given facts. The template fallback is used when there is no key. |
| Voiceover + word timings | `lib/tts.ts` | Female voice by default; "Мъжки глас" uses `ELEVENLABS_VOICE_ID_MALE` (or Azure's Борислав / Ryan, or `GOOGLE_TTS_VOICE_*_MALE`), and falls back to the female voice with a note when none is set. Google (exact timings via SSML marks), ElevenLabs (exact, from character alignment), Azure (estimated timings), espeak-ng, silent. |
| Subtitles | `lib/subtitles.ts` | ASS, 2–4 words per line, each word highlights as it is spoken. |
| Render | `lib/render.ts` | One FFmpeg pass: blurred backdrop with the full photo on top (landscape photos aren't cropped away), alternating zoom in, pan and zoom out, then the colour bands, end card and mixed audio. All text (price, facts, end card, subtitles) is drawn by libass from one `.ass` file. |
| Accounts and workspaces | `lib/auth.ts`, `lib/client-auth.ts`, `/login`, `/invite/:token`, `/app/team`, `/api/workspace…`, `/api/invites/:token` | Sign-in with Supabase Auth: email and password, or a 6-digit code by email when `NEXT_PUBLIC_EMAIL_CODE_LOGIN=true`. Every user gets a workspace on first use (they're its owner); agencies and videos belong to the workspace, so a team shares them. The browser sends its session token and the chosen workspace with each API call; the server checks membership and only ever reads that workspace's rows. Owners and admins create single-use invite links (7 days) to send by Viber, WhatsApp or email; only a hash of the token is stored. Roles: owner, admin (invite, remove members, edit agencies), member. Plans and their limits: see "Payments (Stripe)" (`lib/plans.ts`, `lib/billing.ts`); videos from before properties count by title and price. The `OWNER_EMAIL` workspace is unlimited. Without the `NEXT_PUBLIC_SUPABASE_*` settings the app runs without accounts, as before. |
| Clients (saved agencies) | `lib/agencies.ts`, `/api/agencies`, `/api/agencies/:id/videos` | Agencies are saved on the server with their name, phone, colours, font and logo (a small PNG, resized in the browser). They show as tabs at the top of `/app`; picking one fills its branding, changes save automatically, and its videos are listed with links to watch and download (fresh 7-day links each time the list loads). New videos are linked to the selected agency (`jobs.agency_id`). When accounts come, users join an agency, which becomes the organisation. Without the 0002 migration the app still works, with the agency kept on the device. |
| Branding | `lib/fonts.ts`, `fonts/` | Per agency: brand colour (price band, end card), an optional second colour (facts band, a short rule and "За оглед:" on the end card) and a heading font for the price, agency name and phone: DejaVu Sans, Yeseva One, Playfair Display, Cormorant Garamond or Montserrat. All are free under the SIL Open Font License (`fonts/LICENSE-OFL.txt`) and have Cyrillic. Text turns dark on light colours, so any colour stays readable. Optional per-part colours (`lib/style.ts`: price band background/text, facts band background/text, highlighted subtitle word, end card background/text; empty = automatic) and a second font for the facts and "За оглед:" lines; without the 0005 migration they aren't saved. The font menus show each font in its own typeface (`/api/fonts/<file>.ttf`). |
| Preview | `POST /api/preview`, `renderPreview` in `lib/render.ts`, `VideoPreview` in `app/app/controls.tsx` | Two frames (one during the video, the end card) drawn by the same FFmpeg/libass code as the video, at half size, in about 0.2 s. Uses the property's cover photo, or the workspace's latest property, or a grey backdrop. Shown on the Марка page and above "Ново видео"; redraws as colours and fonts change. |
| Search and sharing | `lib/seo.tsx`, `lib/og.tsx`, `app/**/opengraph-image.tsx`, `app/manifest.ts`, `app/icon.svg`, `app/favicon.ico`, `app/apple-icon.png`, `public/icon-*.png` | Every public page has a canonical address, share title and description, and a 1200×630 share image (made at build, Montserrat). JSON-LD: Organization, WebSite and SoftwareApplication with the plans as offers on every page that sells; FAQPage on / and /ceni; Blog, BlogPosting and BreadcrumbList on the blog. |
| Legal pages | `content/legal/*.md`, `lib/legal.ts`, `components/LegalPage.tsx`, `/usloviya`, `/poveritelnost`, `components/CookieNotice.tsx` | Общи условия and Политика за поверителност in Markdown; the email, plan numbers and photo retention are filled in from the settings, and `BUSINESS_ADDRESS` is the postal address they show (until set: "предстои"). Linked from the footer and the sign-up forms. A small one-time notice about cookies: the site sets no tracking cookies, so it only informs. |
| Analytics | `components/SiteAnalytics.tsx` | Vercel Web Analytics on every page, live site only. Not counted: preview addresses, bots and automated browsers, and your own browsers once opened with `?notrack=1` (`?notrack=0` undoes it). Invite tokens are cut from addresses. |
| Public header | `components/HeaderAccount.tsx` | Signed in, the top bar shows the person's name (or email) and „Моите имоти“ instead of Вход. It reads the saved session from the browser, without loading Supabase on the public pages. |
| Profile | `app/app/Profile.tsx`, `lib/auth.ts` (`personName`) | Each person's name and surname, in the account menu → Профил. Kept in Supabase user metadata (`full_name`), so no table; shown in the account menu and in Екип, where the email shows until a name is given. |
| Plans and payments | `lib/plans.ts`, `lib/billing.ts`, `lib/stripe.ts`, `/api/billing/checkout`, `/api/billing/portal`, `/api/billing/webhook`, `app/app/Plan.tsx`, `scripts/stripe-setup.ts` | Usage is counted from each property's first video; `POST /api/jobs` refuses a new property over the limit (402), and the list and property page say so before the agent tries. Stripe is called with plain HTTPS requests (no SDK); webhooks are checked with the signing secret. |
| Jobs | `lib/jobs.ts`, `lib/store.ts` | `POST /api/jobs` creates a job and returns signed upload URLs; the browser uploads the photos; `POST /api/jobs/:id/start` renders; `GET /api/jobs/:id` reports progress and the video links. Stored in Supabase, or on disk when Supabase isn't configured. |

Timing: the slideshow lasts as long as the voice, and the photos share that time evenly. The 3.2 s end card comes after it; when the voice is a little too long for 30 s, the pause after it and the end card shrink (down to 2 s) first. The app warns when the video would be over 30 s, because alo.bg accepts uploads only up to 30 s.

## Before showing it to agents

- **Voice:** compare Google, Azure and ElevenLabs Bulgarian voices on 3–4 real scripts. This is open question 1 in the brief. Google and ElevenLabs give exact subtitle timing. Azure needs the Speech SDK's word-boundary events to get the same.
- **Music:** put 3–5 royalty-free tracks in `public/music/`. The generated pad is only a placeholder.
- **App name:** Огледом by default (Cyrillic on purpose). `NEXT_PUBLIC_APP_NAME` overrides it; it appears in the UI and in the "Създадено с …" end-card tag. `SHOW_TAG=false` removes the tag.
- **Listing import:** only use it for listings of the agency the video is for. The photos belong to the agency or its photographer.
- **Portal instructions:** check the attach-video steps on `app/app/PropertyPage.tsx` against the current alo.bg and imot.bg listing editors. They are written from the brief, not from the portals' own help pages.

## Not built yet (from the brief's "Later" list)

Import from imot.bg and other sites, floor plans (blocked by Cloudflare: needs the agent's browser, e.g. a bookmarklet), a 16:9 version, Bulgarian and English in one go, bulk generation, packs of videos paid once (credits).
