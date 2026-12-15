# Ideas

Features for later, newest first. Each has what it is, why, and the rules it must keep.
Not built until the owner says so.

## Agent pages

### Public page for each agent (strongest of these)
- **What:** `ogledom.bg/a/<name>`: the agent's photo, phone, brand colours and their current
  properties with videos. A link for the Instagram bio, Viber status, email signature and business card.
- **Why:** agents, new and independent ones most of all, have no page of their own; it makes them look
  established. Every page a client opens shows Огледом, so it also brings new agents.
- **Rules:** the agent chooses which properties show and can turn the page off; no owner names or exact
  addresses; it is a portfolio, not a search portal: don't compete with imot.bg and alo.bg.

## Who to reach

### New and independent agents
Not a separate product: a marketing angle. Someone starting out needs to look professional on a small
budget (videos, banners, their own page). Blog posts and outreach aimed at them, e.g. „Как да започнете
като независим брокер“.

### Private sellers and landlords
Blog posts only, no product changes: they list once, so the free videos cover them. Exception worth
watching: landlords with a few flats re-let every year; if they show up in sign-ups, a small plan for
them may make sense.

## Ready, waiting for review

### Banners for Продаден / Отдаден / Намалена цена
Built on the `banners` branch (not merged): a designed image from the property's photos for sold, let
and reduced-price posts, in post and story sizes, with the brand and a ready caption.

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
