# /retr0bit: the Retr0Bit developer arcade — design

Date: 2026-12-11 · Owner: Saad Waseem · Repo: `fe_design_complete` (GitHub Pages, public repo, CNAME `saad-dev.com`)
Related repo: `../../retro-launcher` (private) — Minimal Retro Launcher, package `com.swasim.minretrolauncher`.
Visual reference (approved look): `docs/retr0bit-mockup/index.html` (serve the folder over http and open it).

## Why

Saad publishes Android apps on Google Play under the developer name **Retr0Bit**. The first app, Minimal Retro
Launcher, is in closed testing now (about 15 days), then goes public. Play Console has a website field for the
developer profile and one per app. Saad wants those to point at saad-dev.com: the developer profile at
`/retr0bit/`, and each app at its own address that opens straight on that app's arcade machine. Saad is also
about to start a new retro-styled game; this page is where future apps appear as playable demos.

The page is written **for people who use, or might use, his apps**. It is not a hiring page.

## Audience and entry points

- **App users**, mostly on Android phones, arriving from a Play listing ("Developer website" / app website).
- Visitors from the saad-dev.com home page, through a new third button, **Retr0Bit** (next to CV and Services).
- Entry addresses:
  - `saad-dev.com/retr0bit/` — the full walk, starting on the street outside the arcade.
  - `saad-dev.com/retr0bit/minimal-retro-launcher/` — skips the doors and the RPG, glides the camera to machine 2
    in a second or two, and arrives with its screen already on. The visitor can still move back and forward to
    the other machines.
  - Every future app gets `saad-dev.com/retr0bit/<app-slug>/` the same way.
  - All addresses lowercase. GitHub Pages is case-sensitive, so `/Retr0Bit` would 404. `/retrobit/` (letter o)
    forwards to `/retr0bit/`.

## Goals, non-goals, anti-goals

Goals
- A memorable, game-like developer page: an empty after-hours arcade you walk through, one machine per app.
- Every app machine sells its app clearly and ends at its Google Play listing.
- Works well on phones (most Play visitors), not only as a desktop showpiece.
- Adding the next app or game later is adding one machine, not rebuilding the page.

Non-goals
- Hiring, CV, services, prices for Saad's work, contact-for-work. No links out to `/cv` or `/services`.
- Analytics, cookies, consent banners (same as the rest of the site).
- Building the new game itself.

Anti-goals (a failure even if it "works")
- **Glare.** Any glow, bloom or light that makes a sign, screen or text hard to read. Saad explicitly asked for
  all glows to stay comfortable; the approved level is mockup v3.
- Anything that copies an existing game: no Pokémon (or other) characters, tiles, sprites, sounds, music or look.
  The RPG is in the *genre* of top-down RPGs, with original art.
- Scroll handling that traps people: stuck on trackpads, skipping steps, or no way back.
- Sound before the visitor's first click, or a mute button that's hard to find.
- Claims about an app that aren't true of the build on Play (Play's metadata policy; and the site must agree
  with the listing).
- A long blank screen while 3D loads, or a page that stutters on a mid-range phone.
- **Exposing the app's code.** The app repo is private and the site is public. Ship as little of the launcher's
  logic as possible: never the full `mrl-core.js`, never paywall, lockdown or usage logic (see Machine 2).

## Constraints

- Static site on GitHub Pages, published by `.github/workflows/deploy.yml` → `python3 tools/build.py --out _site`.
  Everything not in `PRIVATE` (tools/build.py) is published, so `retr0bit/` publishes automatically.
- Existing stack to build on: three.js r158 (ES modules via import map, jsDelivr) and GSAP 3.12.5 + Observer, as
  on `/services`. Blender (5.3 installed) → GLB pipeline, as used for the `/services` hands
  (`../Small_Businesses-Landing_Page/final_page/hands`). No framework/bundler on the site; the CV's React is
  vendored for the CV only.
- `tools/build.py` generates `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`; `public_paths()` lists the
  pages. The home page (`index.html`) has its head generated between `<!--@seo-->` markers; `tests/test_site.py`
  checks the landing's two doors and their assets.
- Test machine: Intel Iris Xe (TGL GT2) laptop. Phones: assume a mid-range Android.
- Claims source of truth: `retro-launcher/store/listing.md` and `retro-launcher/PRIVACY.md`.
- Timing: the app is in closed testing for about 15 days from 2026-12-11. The walk-through must be online as an
  unlisted preview **before** launch, so Saad can show it to a few testers first (see Phases and Release).
- Contact: the support / privacy email for Retr0Bit is **s.w150700@hotmail.com** (Saad's choice).

## Approaches considered

- **A. Real-time 3D with lighting baked in Blender — chosen.** Storefront, room and cabinets modelled in Blender;
  lamp light and shadows baked into textures once; three.js shows it. Keeps the after-hours look while costing
  little per frame, so phones and integrated GPUs cope. Real 3D mouse-look. Only moving things get live effects
  (screen glow, pulsing 0, sign flicker). New machine = one more model + re-bake.
- B. Live lighting (like the mockup). Easiest to tweak, no bake step; heaviest on GPUs, stutters or needs a
  stripped version on cheap phones. Rejected for phone performance.
- C. Pre-rendered Blender video scrubbed by scroll. Best image quality; big downloads, fake mouse-look, janky video
  scrubbing on phones, any change needs a re-render. Rejected.

Common to all: each machine's screen content (RPG, video, guided demo, Play stop) is **real HTML laid over the 3D
screen**, not painted into a texture: sharp text, normal video and canvas, readable by screen readers and search
engines. On phones that same HTML goes full-screen.

---

## The look (approved — mockup v3)

Mood: an empty arcade, closed for the night, behind a **pixel-art storefront**.

Outside (the intro)
- Pixel-art brick storefront in plums/purples, striped pink-and-cream awning over glass double doors, a street
  lamp, paving.
- Shop windows preview what's inside: left window shows Retro Launcher's pixel sunset; right window shows a
  "? SOON" block (the coming game).
- **Retr0Bit logo** on the sign board, pixel font (Silkscreen, already shipped in `cv/assets/fonts`):
  **RETR** in `#ffb347` (sunset orange), **BIT** in `#9b7bff` (violet), and the **0** in `#ff3d8b` (hot pink),
  highlighted heavily: a pulsing glow and halo ring, and it casts pink light on the bricks. The logo palette is
  **Sunset** (Saad's choice). The same logo hangs inside on the back wall.

Inside
- After-hours realism: confetti-pattern carpet on deep purple, wood wainscot with plum (back) and teal (sides)
  paint above, a thin teal light strip on the wainscot, coloured string lights along the top of the walls,
  hanging lamps with warm light pools, dust in the air, faint colour pools under each machine.
- Pixel posters on the walls beside each machine, in that machine's theme.
- Glow is restrained everywhere (v3 level): text, signs and screens must read comfortably.

Machines — one cabinet design, painted per app
- Same silhouette, side-art panel, marquee, bezel and control panel for every machine; only colours and art change.
- **Machine 1 (Retr0Bit / about):** the logo's Sunset colours; big pixel 0 on the side art; marquee is the logo.
- **Machine 2 (Minimal Retro Launcher):** the app's sunset icon and palette — night purples `#141032 #24164a
  #3a1b5c #5a1e7a #7a2a8a`, rose/pink `#c8407a #e05a7a`, orange `#ffa840`, yellow `#ffe070`; side art is the icon;
  marquee "RETRO LAUNCHER" in yellow pixel type on purple bands (matches the Play listing art).
- **Machine 3 (under construction):** same cabinet, unpainted grey, hazard-tape marquee reading UNDER
  CONSTRUCTION, caution tape across the dark screen. When its game exists it gets that game's colours.
- Only the machine you're at is powered on; the others idle dark.

Layout (from the mockup): doors at the front; machine 1 against the back wall, dead ahead of the doors; machine 2
on the right wall; machine 3 on the left wall. The camera walks through the middle of the room between machines.

## The walk, step by step (desktop)

The page is a full-viewport stage. Scroll input (wheel, trackpad, arrow keys, PageUp/PageDown, Space, swipe) moves
**one step at a time**, forwards or back. Each step is an animated transition; input during a transition is
ignored (no skipping), and trackpad inertia must not fire extra steps (see the macOS trackpad fix in commit
`bbcd3bc` on `/services`). Mouse movement sways the camera as if standing there: wider at overview stops, gentle
at machine stops so the screen stays readable.

| # | Step | What happens |
|---|------|--------------|
| 0 | **Street** | Storefront, logo pulsing, prompt "CLICK TO ENTER" (TAP on phones). Scrolling before the click nudges the prompt. |
| — | click / tap / Enter | Doors swing open; sound starts (if not muted). Camera steps to just inside the doors. |
| 1 | **Machine 1 power-on → Home** | Camera flies straight down the room to machine 1. Screen powers on like a CRT (line, bloom-out, static, clears). RPG opens at Home. |
| 2 | Workshop | Character walks to the next building; dialogue types out. |
| 3 | Arcade Hall | 〃 |
| 4 | Town Gate | 〃; the gate reads "Next machine →". |
| 5 | **Machine 2 → video** | Camera pulls back from machine 1, walks to machine 2, which powers on and plays the promo. |
| 6–10 | Guided demo | Five feature steps, one control each (below). |
| 11 | **Play stop** | Google Play button (+ QR code on desktop). |
| 12 | **Machine 3** | Camera walks to the dark machine. Taped paper note: a new Retr0Bit game is on its way. End of the walk; a small footer line carries the support email and privacy links. |

Scrolling back reverses every step (the RPG character walks back; machines power down as you leave them).

## Machine 1: the RPG

- Top-down pixel town with four stops, in order: **Home** (who Saad is; he makes Retr0Bit apps) → **Workshop**
  (how he makes retro apps: pixel art, tiny downloads, no ads, no tracking/accounts — only claims true of the apps)
  → **Arcade Hall** (Minimal Retro Launcher, and the retro game on its way — **no other apps or projects are
  mentioned**, Saad's choice) → **Town Gate** (leads to machine 2).
- The walking character is a **pixel version of Saad**, based on his avatar (dark hair, navy shirt). Original
  sprites and tiles, drawn for this page.
- Text appears in an RPG-style dialogue box that types out, with text blips. Scrolling up walks back.
- The builder drafts the words for each stop; Saad edits them.

## Machine 2: Minimal Retro Launcher

Video
- Desktop: `retro-launcher/demo/promo_16x9.mp4` (1920×1080, 70 s, music). Phones: `promo_9x16.mp4`.
- Re-encode to web size (≈3–4 MB each, 720p-class H.264 + poster frame). Starts muted-or-not per the global mute
  state when the screen comes on; scrolling moves on at any time (nobody has to watch all 70 s).

Guided demo (five steps, one control each)
1. **Weather** — tap through sunny → partly cloudy → overcast → rain → thunderstorm → snow.
2. **Day to night** — drag the time of day; sun and moon move, the sky follows.
3. **Palettes** — switch between the five palettes, light and dark.
4. **Your apps in pixels** — open the A–Z drawer.
5. **Screen-time limit** — set a limit and watch the screen fade to grey.

**Pre-recorded, not live code (Saad's decision: expose the least code possible).** Every control switches between
or scrubs through **recordings** of the real launcher screen, not the app's logic:
- Record from the private bench (`retro-launcher/demo/homescreen.html` + `demo/source/mrl-core.js`, which port the
  app's Java line for line) offline, in a headless browser, so the frames are what the phone draws.
- Tap controls (weather, palettes, drawer) cross-fade between short looping clips or frame strips.
- Sliders (time of day, screen-time limit) scrub through a frame strip (e.g. 48–96 frames), so dragging feels live.
- Formats are the builder's call (looping MP4/WebM, animated WebP, or sprite sheets), sized for phones.
- Only if one interaction cannot be done convincingly with recordings may a **trimmed, minified** subset of the
  renderer ship (sky/weather/palette/clock drawing only), and the builder flags it to Saad first. Never the full
  `mrl-core.js`; never paywall, lockdown, usage or settings logic. The recording scripts live outside the
  published site (they need the private repo).

Play stop
- Button and QR code to `https://play.google.com/store/apps/details?id=com.swasim.minretrolauncher`, built as if
  the app is live (Saad shares the link only after launch). Phones show the button only.
- Small links here and in the footer: privacy policy, support email (s.w150700@hotmail.com).

## Start button on every app machine (Saad's addition)

Browsers only allow sound after a click, and a visitor who arrives on an app's own address
(`/retr0bit/<app-slug>/`) has skipped the doors, so has not clicked yet. So **every machine that has an app**
carries its own click element:
- On arrival by deep link, the machine's screen shows a pixel **PRESS START** prompt (with the cabinet's start
  button lit). Clicking or tapping it, or pressing Enter, starts the sound and plays the video from the beginning.
- The same element is there for anyone who reaches the machine without having clicked yet (for example after
  muting and reloading); once sound is running it simply starts the video.
- It respects the mute button: if the visitor has muted, the click starts the video silently.
- Future app machines get the same element by default (part of the machine template).

## Machine 3: under construction

Powered off. No content beyond the taped note. Built so that a machine is one entry in a data list (id, slug,
title, colours, cabinet art, marquee, screen content module, camera stop). When the game is ready, machine 3 gets
its colours and a playable demo, and a new dark machine can take its old spot.

## Phones (approved: option 2)

- 3D is used for the storefront, the doors and the walks between machines.
- Each machine's content (RPG, video, guided demo, Play stop) plays **flat and full-screen**, like a real game,
  with the 3D paused underneath.
- Touch: swipe up/down = next/previous step; taps for controls. No mouse-look on phones.
- The 9:16 promo video.

## Sound (approved)

- Starts with the door click at a low volume. Door creak and bell, a soft room hum, CRT power-on, footstep and
  text blips in the RPG, quiet chiptune in the RPG, the promo video's own soundtrack.
- **Very clear mute button**: always visible top corner, at least 44 px, pixel speaker icon labelled
  SOUND ON / SOUND OFF; the **M** key toggles it; remembered across visits (localStorage). The video follows it.
- All sounds and music are original (made for this page), never taken from existing games.

## Home page: the third door

- Add **Retr0Bit** beside CV and Services (sub-line e.g. "Retro apps & games for Android"). Desktop: three buttons
  side by side in the same band; phones: stacked. Hover theme: an arcade marquee in the Sunset logo colours
  (pixel font, chasing-light border); background preview = a capture of the storefront. Same click zoom-through,
  focus, touch and reduced-motion behaviour as the other two (see `2026-10-25-site-revamp-design.md`, Task 2).
- This supersedes that spec's anti-goal "nothing beyond the two buttons" — Saad's decision.
- Update `tests/test_site.py` for three doors.

## Privacy policy page

- `/retr0bit/minimal-retro-launcher/privacy/`: a plain, readable page with the text of `retro-launcher/PRIVACY.md`.
  Play asks for a public privacy-policy link under *App content*, which is filled in before the closed test, so
  this page ships **first, on its own**.
- Fill the blanks in `retro-launcher/PRIVACY.md` too (the app repo), so the two stay identical: contact
  **s.w150700@hotmail.com**; effective date = the day the page goes live (builder call).
- Manual step for Saad (Markdown in chat): paste the privacy URL into Play Console → App content → Privacy policy,
  and set the developer contact email in Play Console to the same address.

## Search and AI visibility

- `/retr0bit/` and `/retr0bit/minimal-retro-launcher/` get real titles, descriptions, canonical URLs, OG image (a
  storefront render, 1200×630), JSON-LD (`MobileApplication` for the app with `operatingSystem: Android` and the
  Play URL; the developer as the publisher). Added to `public_paths()` → sitemap.
- All visible text (RPG dialogue, feature captions, Play stop) exists in the page's HTML, so crawlers and screen
  readers get it without running WebGL.

## Accessibility and fallbacks

- `prefers-reduced-motion`: camera flights become short cross-fades, no mouse-sway, no CRT flicker; content same.
- No WebGL, or JS off: a plain stacked page with the same content and links (storefront image, the four RPG
  stops as text, the video, the feature list, the Play button, privacy/support).
- Keyboard: every step and control reachable; visible focus; Enter opens the doors.

## Performance budget (builder call, flag if wrong)

- Street visible with the logo in ≤ ~1.5 MB transferred; the interior streams while the visitor looks at the
  storefront; videos and demo code load only when approaching machine 2.
- Compressed models and textures (e.g. meshopt/Draco + KTX2 or WebP); one dynamic shadow at most.
- Target: smooth on the Iris Xe laptop at 1080p; transitions ≥ 30 fps on a mid-range Android.
- Rendering pauses when the tab is hidden or the content covers the 3D (phone flat mode).

## Phases (Saad: must be live by launch, preferably before, so testers can see it)

Launch is about 15 days after 2026-12-11. The plan should aim for Phase 1 online within roughly 10 days, leaving
testers a few days before launch.

- **Phase 0 — privacy page.** Immediately, on its own.
- **Phase 1 — the complete walk, as an unlisted preview.** Everything a tester walks through end to end, on desktop
  and phone: storefront and logo, doors, room and three cabinets (baked lighting), the step system and mouse-look,
  phone flat mode, the RPG's four stops with dialogue, the video, all five guided-demo steps (pre-recorded), the
  Play stop, machine 3, the mute button and the core sounds, the app deep link, the no-WebGL fallback page.
  Detail can be lighter here (fewer props, simpler town tiles) as long as nothing reads as broken.
- **Phase 2 — polish and public listing, by launch day.** Fuller pixel art and props, chiptune and remaining
  sounds, home-page Retr0Bit door, SEO/JSON-LD, sitemap and llms entries, removing `noindex`. Anything Phase 2
  doesn't finish by launch can follow after launch without blocking it.

## Release

- Work happens on local branches; nothing is pushed or merged without Saad's go-ahead. Saad reviews in the
  browser before anything merges.
- **Privacy page:** its own small branch from `main`, merged as soon as approved.
- **Preview (end of Phase 1):** `/retr0bit/…` merged and live but **unlisted**: no home-page door, not in the
  sitemap or llms files, `<meta name="robots" content="noindex">`. Saad shares the direct link with testers. The
  Play button already points at the real listing (testers who opted in can open it).
- **Launch day (end of Phase 2):** add the home-page door, sitemap/llms entries and structured data, remove
  `noindex`. Saad then pastes `/retr0bit/` and the app's address into Play Console (Markdown steps in chat).

## Left to the builder

Exact copy drafts (Saad edits), sound design, easing, the CRT power-on effect, how scroll input is turned into
steps (GSAP Observer or own code), how the HTML screen layer is aligned to the 3D screen (CSS3DRenderer or a
projected `matrix3d`), model/texture formats and compression, where Blender sources live (outside the published
site, like the `/services` hands), QR generation (a committed SVG is fine), the mute button's exact look,
JSON-LD shapes, file layout under `retr0bit/`.

## Builder calls (settled without Saad; flag if wrong)

- Click/tap/Enter is required to open the doors (browsers only allow sound after a click; a scroll doesn't count).
- When the visitor reaches a machine, the URL is updated in place (`history.replaceState`) to that machine's
  address, so copying the URL shares that machine.
- Shop-window, poster and paper-note contents as described above.
- Performance budget above.
- The coming game is mentioned generically ("a new retro game is on its way") until Saad names it.
- The promo videos are reused as they are, soundtrack included (they're Saad's own published promo).
- `llms.txt` / `llms-full.txt` get a short Retr0Bit section (what it is, the app, its Play link), added at launch.

## Open questions

None. Builder-check questions answered by Saad on 2026-12-11 and folded in above: ship as little app code as
possible (recordings first); live before launch as an unlisted preview; contact s.w150700@hotmail.com; Arcade
Hall names only Retro Launcher and the coming game. The new email applies to the Retr0Bit pages, the privacy
policy and the app repo; the CV, services pages and site-wide structured data keep saad@saad-dev.com.

Approved by Saad on 2026-12-11, with one addition: the start button on every app machine (above).
