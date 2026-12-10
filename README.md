# Property video – prototype

This app is for Bulgarian real estate agents. They fill in a property's details and upload its photos, and the app returns a vertical 1080×1920 MP4. The video has a slow zoom or pan on each real photo, crossfades, a price and facts band, a Bulgarian (or English) voiceover, karaoke-style subtitles, music and a branded end card. It covers the "First build session" in the MVP brief. There are no accounts yet: the agency profile is saved in the browser.

## Run it

You need Node 22+ and FFmpeg built with libass and freetype. The standard Ubuntu/Debian and Homebrew builds have both.

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

Then open http://localhost:3000.

The app runs end to end without any keys:

- **Script:** a built-in template that uses only the entered facts.
- **Voice:** `espeak-ng` if it is installed (`apt install espeak-ng`). It sounds robotic, so use it only to test the pipeline. Without it the video has music and subtitles but no voice.

For real videos, add `ANTHROPIC_API_KEY` for the script and one of the TTS providers in `.env.local`.

To check the renderer without the UI, run `npm run test:render`. It uses `data/sample/p*.jpg` and `data/sample/logo.png`.

## How it works

| Step | File | Notes |
|---|---|---|
| Form, photos, reorder, cover | `app/page.tsx` | Photos are downscaled to 2400 px and re-encoded as JPEG in the browser. That keeps mobile uploads small and fixes EXIF rotation. |
| Script | `lib/script.ts`, `POST /api/script` | Claude (`claude-opus-5-5`, low effort, server-side refusal fallback on), 50–70 words ≈ 22–26 s. Uses only the given facts. The template fallback is used when there is no key. |
| Voiceover + word timings | `lib/tts.ts` | Google (exact timings via SSML marks), ElevenLabs (exact, from character alignment), Azure (estimated timings), espeak-ng, silent. |
| Subtitles | `lib/subtitles.ts` | ASS, 2–4 words per line, each word highlights as it is spoken. |
| Render | `lib/render.ts` | One FFmpeg pass: blurred backdrop with the full photo on top (landscape photos aren't cropped away), alternating zoom in, pan and zoom out, then the overlay band, end card, subtitles and mixed audio. |
| Queue | `lib/jobs.ts`, `POST /api/render`, `GET /api/jobs/:id` | In memory, one render at a time. Job files are deleted after 24 h. |

Timing: the slideshow lasts as long as the voice, and the photos share that time evenly. The 3.2 s end card comes after it. The app warns when the video would be over 30 s, because alo.bg accepts uploads only up to 30 s.

Rendering speed: on a small cloud container, 4 photos and a 22 s voice took about 18 s to render.

## Before showing it to agents

- **Voice:** compare Google, Azure and ElevenLabs Bulgarian voices on 3–4 real scripts. This is open question 1 in the brief. Google and ElevenLabs give exact subtitle timing. Azure needs the Speech SDK's word-boundary events to get the same.
- **Music:** put 3–5 royalty-free tracks in `public/music/`. The generated pad is only a placeholder.
- **App name:** set `NEXT_PUBLIC_APP_NAME`. It appears in the UI and in the "Създадено с …" end-card tag. `SHOW_TAG=false` removes the tag.
- **Portal instructions:** check the attach-video steps on `app/page.tsx` against the current alo.bg and imot.bg listing editors. They are written from the brief, not from the portals' own help pages.

## Deploying

Rendering needs FFmpeg and a few CPU-seconds per video, so serverless functions aren't a good fit. A small VM or container works (Fly.io, Railway, Hetzner) with `npm run build && npm start` and FFmpeg installed. Keep one instance until the queue is moved to a database.

## Not built yet (from the brief's "Later" list)

Accounts (Supabase), storage (R2), import from an imot.bg or alo.bg link, a 16:9 version, Bulgarian and English in one go, bulk generation, payments and credits.
