# Retr0Bit arcade (/retr0bit) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship saad-dev.com/retr0bit: a walk-through 3D after-hours arcade (one machine per app) that is Retr0Bit's Google Play developer page, plus its privacy page, an unlisted preview before the app launches, and the public switch-on at launch.

**Architecture:** Static pages in the existing GitHub Pages repo. Blender (scripted) builds the storefront, room and cabinets and bakes their lighting into lightmaps; three.js r158 shows them, with pixel-art textures drawn by a Python script. Each machine's screen is real HTML aligned over the 3D screen (full-screen on phones). Pure ES modules (walk, input gate, routes, mute) are tested with `node --test`; pages, art and media with Python `unittest`; the running page with a headless-Chrome checker in `tools/retr0bit/`.

**Tech Stack:** three.js 0.158.0 (import map) + GSAP 3.12.5 core (classic script, global `gsap`; jsDelivr, as `/services`), Blender 5.3 (Cycles bake, glTF export with Draco), Python 3 + Pillow + fontTools (art, build), ffmpeg (media), Node 22 (`node --test`, CDP checker), segno (QR, in a local venv).

**Spec:** `docs/superpowers/specs/2026-12-11-retr0bit-arcade-design.md` (read it first). Approved look: `docs/retr0bit-mockup/index.html` (serve `docs/retr0bit-mockup/` over http).

## Global Constraints

- Routes, lowercase only: `/retr0bit/`, `/retr0bit/minimal-retro-launcher/`, `/retr0bit/minimal-retro-launcher/privacy/`; `/retrobit/` forwards to `/retr0bit/`.
- Play URL: `https://play.google.com/store/apps/details?id=com.swasim.minretrolauncher`.
- Contact on Retr0Bit pages, the privacy page and `retro-launcher/PRIVACY.md`: `s.w150700@hotmail.com`. CV, services and site-wide JSON-LD keep `saad@saad-dev.com`.
- Logo (Sunset): RETR `#ffb347`, 0 `#ff3d8b` (pulsing glow + halo ring), BIT `#9b7bff`. Pixel font: Silkscreen, `cv/assets/fonts/silkscreen-{400,700}-latin.woff2`.
- Launcher palette: `#141032 #24164a #3a1b5c #5a1e7a #7a2a8a #c8407a #e05a7a #ffa840 #ffe070`.
- Libraries only from the URLs `services/index.html` already uses: import map `three` → `https://cdn.jsdelivr.net/npm/three@0.158.0/build/three.module.min.js`, `three/addons/` → `…/three@0.158.0/examples/jsm/`; `<script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js">` (global `gsap`, for camera, door and CRT tweens; no Observer). No npm dependencies in the site, no bundler.
- No `/retr0bit` page links to `/cv` or `/services`; no hiring, prices for Saad's work or contact-for-work.
- No app code ships: no file under `retr0bit/` contains `SkyRenderer`, `SolarClock`, `Paywall`, `Lockdown`, `UsageMath`, `PixelGlyphs`, `mrl-core` or `window.MRL`. The demo is recordings.
- Glow ceiling = mockup v3: desktop bloom strength ≤ 0.35, radius 0.3, threshold ≥ 1.15; no bloom on phones; emissive multipliers ≤ 1.35.
- Sound only after a click/tap/Enter. Mute button `#mute`: always visible, ≥ 44×44 CSS px, text `SOUND ON` / `SOUND OFF`, `M` toggles, stored in `localStorage['retr0bit.muted']` (`'1'` muted). Master gain 0.125.
- Phone mode = `matchMedia('(max-width: 767px), (pointer: coarse)')`: machine content flat and full-screen, 3D paused underneath; 3D only for storefront, doors and walks; no bloom, no mouse-look.
- `prefers-reduced-motion: reduce`: camera flights become ≤ 300 ms cross-fades, no sway, no CRT flicker.
- Budgets (own files, uncompressed bytes, CDN libraries excluded): street-critical ≤ 1.5 MB; `arcade-interior.glb` ≤ 1.5 MB; lightmaps total ≤ 1.5 MB; each promo ≤ 4 MB; each demo loop ≤ 400 KB; each frame strip ≤ 1.2 MB.
- Until the launch task: every arcade page carries `<meta name="robots" content="noindex">`, is absent from `sitemap.xml` and `llms*.txt`, and the home page has no Retr0Bit door.
- Copy claims only from `retro-launcher/store/listing.md` and `retro-launcher/PRIVACY.md`. Art and sound are original; nothing from existing games.
- Git: local branches only; never push or merge without Saad's explicit go-ahead. Arcade work on `feat/retr0bit`; the privacy page on `feat/retr0bit-privacy` (from `main`). Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Test commands: `python3 -m unittest discover -s tests` · `node --test 'tests/js/*.test.mjs'` (Node 22 needs the quoted glob; a bare directory fails) · `node tools/retr0bit/check.mjs <suite>`. `tools/`, `tests/`, `data/`, `docs/` are in `PRIVATE` (never published).

## Review Focus

1. A macOS trackpad's momentum stream, or a second flick during a transition → exactly one step per gesture, and a fresh swipe during momentum still moves (Task 3 tests).
2. Phone rotation / window resize while a machine screen is up → the screen layer realigns or switches mode and the step is kept (Task 10 `resize` check).
3. Tab hidden mid-flight or mid-video → rendering and video pause; on return the walk is at a settled step (Task 10 `hidden` check).
4. Reload on an address the page rewrote (`/retr0bit/minimal-retro-launcher/`) → opens at machine 2 with PRESS START, never a half state (Task 2 route tests, Task 10 `reload` check).
5. 3D can't run (no WebGL, or a GLB fails or takes > 12 s) → the readable fallback page with all content, never a blank screen (Task 10 `fallback` checks).

---

## Phase 0 — privacy page (ship first, on its own)

### Task 1: Privacy page at /retr0bit/minimal-retro-launcher/privacy/

Branch: `git switch main && git switch -c feat/retr0bit-privacy`.

**Files:**
- Create: `data/retr0bit/privacy.md` — copy of `../../retro-launcher/PRIVACY.md`; `[DATE]` → the go-live date written `D Month YYYY`; both `[YOUR CONTACT EMAIL]` → `s.w150700@hotmail.com`.
- Modify: `data/site.json` — add a `retr0bit` block (below).
- Modify: `tools/pages.py` — add `md_to_html`, `retr0bit_privacy_page`.
- Modify: `tools/build.py` — `generate()` writes the privacy page.
- Create (generated, committed): `retr0bit/minimal-retro-launcher/privacy/index.html`.
- Create: `tests/test_retr0bit.py` (class `Privacy`; same header as `tests/test_build.py`: `ROOT`, `sys.path` → `tools`, `import pages`, a `read(rel)` helper).
- Other repo: `../../retro-launcher/PRIVACY.md` gets the same two fills (commit on that repo's current branch `claude/v3.0.3-drawer-and-limit-dim`; it is a listed blocker of its PR).

**Interfaces:**
- Produces: `site['retr0bit'] = {"name": "Retr0Bit", "email": "s.w150700@hotmail.com", "apps": [{"slug": "minimal-retro-launcher", "name": "Minimal Retro Launcher", "play": "<Play URL>", "title": "Minimal Retro Launcher | Retr0Bit", "description": "A pixel-art home screen with a live weather sky and a gentle screen-time limit"}]}`
- Produces: `pages.md_to_html(md: str) -> str` — blocks split on blank lines; `# `/`## ` → `h1`/`h2`; runs of `- ` lines (indented continuation lines join the item) → `ul/li`; anything else → `p` (lines joined by a space). Inline, after HTML-escaping: `**x**` → `strong`, `_x_` (at word edges) → `em`, `[t](url)` → `a href`, bare e-mail → `mailto:` link.
- Produces: `pages.retr0bit_privacy_page(site: dict, md: str) -> str` — full HTML document, `lang="en"`, viewport, `<title>Privacy policy | Minimal Retro Launcher</title>`, description "What Minimal Retro Launcher does with your data: no accounts, no ads, no analytics.", canonical `https://saad-dev.com/retr0bit/minimal-retro-launcher/privacy/`, inline CSS: plum background `#141032`, cream text `#fff6e0`, Silkscreen headings (`@font-face` to `/cv/assets/fonts/…`), system body font 17px/1.6, max-width 42rem, links `#ffa840`. Indexable (no `noindex`).

- [ ] **Step 1: Write the failing tests** in `tests/test_retr0bit.py`

```python
class Privacy(unittest.TestCase):
    PATH = 'retr0bit/minimal-retro-launcher/privacy/index.html'

    def test_markdown_subset(self):
        html = pages.md_to_html('# T\n\n_Eff: **X**_\n\nPara [a](https://x.y/z) & <b>\nmore\n\n- one\n- **two**\n  cont\n\n## H2\n\nMail s.w150700@hotmail.com.')
        self.assertIn('<h1>T</h1>', html)
        self.assertIn('<p><em>Eff: <strong>X</strong></em></p>', html)
        self.assertIn('<p>Para <a href="https://x.y/z">a</a> &amp; &lt;b&gt; more</p>', html)
        self.assertIn('<ul><li>one</li><li><strong>two</strong> cont</li></ul>', html)
        self.assertIn('<h2>H2</h2>', html)
        self.assertIn('<a href="mailto:s.w150700@hotmail.com">s.w150700@hotmail.com</a>', html)

    def test_page_complete(self):
        html = read(self.PATH)
        for h in ['What leaves your phone', 'What stays on your phone', 'Sharing, selling, children', 'Changes and contact']:
            self.assertIn('<h2>%s</h2>' % h, html)
        self.assertIn('mailto:s.w150700@hotmail.com', html)
        self.assertNotIn('[DATE]', html); self.assertNotIn('[YOUR CONTACT EMAIL]', html)
        self.assertIn('<link rel="canonical" href="https://saad-dev.com/retr0bit/minimal-retro-launcher/privacy/">', html)
        self.assertNotRegex(html, r'href="/(cv|services)')

    def test_page_is_built_from_source(self):
        site = json.loads(read('data/site.json'))
        self.assertEqual(read(self.PATH), pages.retr0bit_privacy_page(site, read('data/retr0bit/privacy.md')))
```

- [ ] **Step 2: Run** `python3 -m unittest tests.test_retr0bit -v` — expected: FAIL (`AttributeError: module 'pages' has no attribute 'md_to_html'`).
- [ ] **Step 3: Implement** the data block, `md_to_html`, `retr0bit_privacy_page`, the `generate()` entry, and `data/retr0bit/privacy.md`; run `python3 tools/build.py`.
- [ ] **Step 4: Run** `python3 -m unittest discover -s tests` — expected: all PASS (existing suites unchanged).
- [ ] **Step 5: Look at it** — `python3 -m http.server 8765 --bind 127.0.0.1` from the repo root, open `http://127.0.0.1:8765/retr0bit/minimal-retro-launcher/privacy/` (desktop and 390 px wide). Readable, links work.
- [ ] **Step 6: Commit** (`data/`, `tools/`, `tests/test_retr0bit.py`, `retr0bit/minimal-retro-launcher/privacy/index.html`): "Add the Minimal Retro Launcher privacy page under /retr0bit". In `../../retro-launcher`: commit `PRIVACY.md` "Fill PRIVACY.md date and contact".
- [ ] **Step 7: Stop for Saad.** Show the page; on his explicit go-ahead merge `feat/retr0bit-privacy` into `main` and push (deploys). Then give him, as Markdown: Play Console → *Policy and programs → App content → Privacy policy* = the URL; *Store presence → Store settings → Contact details* email = `s.w150700@hotmail.com`. Then `git switch feat/retr0bit && git merge main`.

---

## Phase 1 — the full walk, as an unlisted preview (target: about 10 days from 2026-12-11)

All Phase 1 work is on `feat/retr0bit`. Add to `.gitignore`: `/tools/retr0bit/.venv/`, `/tools/retr0bit/build/`, `/tools/retr0bit/shots/`.

### Task 2: The walk: machines, steps, routes (pure modules)

**Files:**
- Create: `retr0bit/js/machines.js`, `retr0bit/js/steps.js`, `retr0bit/js/route.js`
- Test: `tests/js/walk.test.mjs`

**Interfaces:**
- Produces: `MACHINES: Machine[]` where `Machine = {id, slug, title, kind: 'rpg'|'launcher'|'dark', stop: 'm1'|'m2'|'m3', screens: string[], play?: string}`:
  `{id:'retr0bit', slug:null, kind:'rpg', stop:'m1', screens:['home','workshop','hall','gate']}`, `{id:'minimal-retro-launcher', slug:'minimal-retro-launcher', kind:'launcher', stop:'m2', screens:['video','weather','time','palette','drawer','limit','play'], play:'<Play URL>'}`, `{id:'coming-soon', slug:null, kind:'dark', stop:'m3', screens:['note']}`. Adding an app = adding an entry.
- Produces: `buildSteps(machines) -> Step[]`, `Step = {id, machine: string|null, screen: string|null, stop: 'street'|'m1'|'m2'|'m3'}`; ids are `street` then `<prefix>-<screen>` with prefix `rpg`, `launcher`, `soon` per kind.
- Produces: `createWalk(steps, startId = 'street') -> Walk`: `current(): Step`, `unlock(): void`, `unlocked(): boolean`, `request(delta: 1|-1): {step: Step} | {blocked: 'busy'|'start'|'end'|'doors'}` (marks busy on success), `settle(): void`, `jump(id): Step` (not busy; a jump past `street` also unlocks).
- Produces: `startFromPath(pathname, machines) -> {stepId, deepLink: boolean}`; `pathForStep(step, machines) -> string`.

- [ ] **Step 1: Write the failing tests**

```js
const IDS = ['street','rpg-home','rpg-workshop','rpg-hall','rpg-gate','launcher-video','launcher-weather','launcher-time',
  'launcher-palette','launcher-drawer','launcher-limit','launcher-play','soon-note'];
test('steps in walk order', () => assert.deepEqual(buildSteps(MACHINES).map(s => s.id), IDS));
test('stops', () => { const s = Object.fromEntries(buildSteps(MACHINES).map(x => [x.id, x.stop]));
  assert.equal(s.street, 'street'); assert.equal(s['rpg-gate'], 'm1'); assert.equal(s['launcher-play'], 'm2'); assert.equal(s['soon-note'], 'm3'); });
test('walk gating', () => { const w = createWalk(buildSteps(MACHINES));
  assert.deepEqual(w.request(1), {blocked: 'doors'}); assert.deepEqual(w.request(-1), {blocked: 'start'});
  w.unlock(); assert.equal(w.request(1).step.id, 'rpg-home'); assert.deepEqual(w.request(1), {blocked: 'busy'});
  w.settle(); assert.equal(w.request(-1).step.id, 'street');
  w.settle(); w.jump('soon-note'); assert.deepEqual(w.request(1), {blocked: 'end'}); });
test('deep link unlocks', () => { const w = createWalk(buildSteps(MACHINES), 'launcher-video'); assert.ok(w.unlocked()); });
test('routes', () => {
  for (const p of ['/retr0bit/', '/retr0bit', '/retr0bit/index.html', '/retr0bit/nope/'])
    assert.deepEqual(startFromPath(p, MACHINES), {stepId: 'street', deepLink: false});
  for (const p of ['/retr0bit/minimal-retro-launcher/', '/retr0bit/minimal-retro-launcher', '/retr0bit/minimal-retro-launcher/index.html'])
    assert.deepEqual(startFromPath(p, MACHINES), {stepId: 'launcher-video', deepLink: true});
  const by = Object.fromEntries(buildSteps(MACHINES).map(s => [s.id, pathForStep(s, MACHINES)]));
  assert.equal(by['rpg-hall'], '/retr0bit/'); assert.equal(by['launcher-limit'], '/retr0bit/minimal-retro-launcher/'); assert.equal(by['soon-note'], '/retr0bit/');
});
```

- [ ] **Step 2: Run** `node --test 'tests/js/*.test.mjs'` — expected: FAIL (module not found).
- [ ] **Step 3: Implement** the three modules (no DOM access in any of them).
- [ ] **Step 4: Run** `node --test 'tests/js/*.test.mjs'` — expected: PASS.
- [ ] **Step 5: Commit** "retr0bit: walk, steps and routes".

### Task 3: Input gate (wheel, trackpad momentum, keys, swipe)

**Files:**
- Create: `retr0bit/js/input.js`
- Test: `tests/js/input.test.mjs`

**Interfaces:**
- Produces: `createGate({threshold = 40, quietMs = 180, dwellMs = 250, cooldownMs = 650} = {}) -> {feed(e): 1|-1|0}` with `e = {kind:'wheel', dy, t} | {kind:'key', key, t} | {kind:'swipe', dy, t}`.
- Produces: `bindInput(target: EventTarget, gate, onStep: (dir: 1|-1) => void) -> () => void` — `wheel` (non-passive, `preventDefault`), `keydown` (ignored when the target is an `input`, `button`, `a`, `select` or `textarea`), `touchstart`/`touchend` (swipe `dy = startY - endY`); returns an unbind function.

Wheel algorithm (the macOS fix from `/services` commit `bbcd3bc`: momentum never pauses, so a rising delta counts as a new gesture):

```
wheel: if t - lastWheelT > quietMs            → armed = true, acc = 0     (a pause starts a new gesture)
       else if t - lastFireT >= dwellMs and |dy| >= 8 and |dy| > 1.5·|prevDy|
                                             → armed = true, acc = 0     (rising delta = fresh swipe during momentum)
       prevDy = dy; lastWheelT = t
       if !armed or t - lastFireT < cooldownMs → 0
       acc += dy; if |acc| >= threshold → armed = false, lastFireT = t, return sign(acc)
key:   ArrowDown | PageDown | ' ' → 1; ArrowUp | PageUp → -1; others → 0; fires only if t - lastFireT >= cooldownMs
swipe: |dy| >= 50 → sign(dy), same cooldown
```

- [ ] **Step 1: Write the failing tests**

```js
const stream = (g, t0, dys, gap = 16) => dys.map((dy, i) => g.feed({kind: 'wheel', dy, t: t0 + i * gap}));
const decay = (n, a = 30) => Array.from({length: n}, (_, i) => a * 0.95 ** i);
test('momentum fires once', () => { const g = createGate(); assert.deepEqual(stream(g, 0, decay(120)).filter(Boolean), [1]); });
test('pause then new gesture', () => { const g = createGate(); stream(g, 0, decay(40));
  assert.deepEqual(stream(g, 40 * 16 + 200 + 700, decay(20)).filter(Boolean), [1]); });
test('fresh swipe during momentum', () => { const g = createGate(); stream(g, 0, decay(50));        // still decaying at t=784
  assert.deepEqual(stream(g, 800, [4, 40, 45]).filter(Boolean), [1]); });
test('reverse', () => { const g = createGate(); stream(g, 0, decay(10));
  assert.deepEqual(stream(g, 1200, decay(10, -30)).filter(Boolean), [-1]); });
test('keys and cooldown', () => { const g = createGate();
  assert.equal(g.feed({kind: 'key', key: 'ArrowDown', t: 0}), 1); assert.equal(g.feed({kind: 'key', key: 'PageDown', t: 300}), 0);
  assert.equal(g.feed({kind: 'key', key: 'PageUp', t: 700}), -1); assert.equal(g.feed({kind: 'key', key: 'x', t: 2000}), 0); });
test('short swipe ignored', () => { const g = createGate(); assert.equal(g.feed({kind: 'swipe', dy: 30, t: 0}), 0);
  assert.equal(g.feed({kind: 'swipe', dy: -80, t: 10}), -1); });
```

- [ ] **Step 2: Run** `node --test tests/js/input.test.mjs` — expected: FAIL.
- [ ] **Step 3: Implement** `createGate` and `bindInput` in `retr0bit/js/input.js`.
- [ ] **Step 4: Run** `node --test 'tests/js/*.test.mjs'` — expected: PASS.
- [ ] **Step 5: Commit** "retr0bit: input gate with trackpad momentum guard".

### Task 4: Pixel-art textures (art.py)

**Files:**
- Create: `tools/retr0bit/art.py` — run `python3 tools/retr0bit/art.py --launcher-repo ../../retro-launcher`; converts `cv/assets/fonts/silkscreen-700-latin.woff2` to `tools/retr0bit/build/silkscreen-700.ttf` with fontTools, then draws every texture with Pillow, ported from the mockup's canvas functions (`docs/retr0bit-mockup/index.html`) with the Sunset logo.
- Create (generated, committed) in `retr0bit/assets/tex/`: `facade.png` 192×72 (12 px per metre; brick; doorway 24×29 transparent at bottom centre; left shop window shows Retro Launcher's pixel sunset, right window a "? SOON" block; sign board left blank for the logo planes), `awning.png` 32×8, `carpet.png` 256×256, `wood.png` 128×128, `marquee-1.png` / `marquee-2.png` / `marquee-3.png` 96×24, `side-1.png` / `side-2.png` / `side-3.png` 20×46, `poster-launcher.png` / `poster-soon.png` / `poster-rpg.png` 24×32, `tape.png` 32×4, `logo-retr.png`, `logo-0.png`, `logo-bit.png` (Silkscreen 700 at 12 px, height 14, width = text + 2), `storefront-flat.png` 576×216 (facade + awning + logo at 3×, nearest; the fallback page header).
- Test: `tests/test_retr0bit.py` class `Art`.

**Interfaces:**
- Produces: texture file names above; Task 7 assigns them to materials `px_<name>` (e.g. `px_facade`, `px_marquee-2`), Task 9 loads `assets/tex/<name>.png` for each `px_` material.

- [ ] **Step 1: Write the failing tests**

```python
class Art(unittest.TestCase):
    SIZES = {'facade': (192, 72), 'awning': (32, 8), 'carpet': (256, 256), 'wood': (128, 128), 'marquee-1': (96, 24),
             'marquee-2': (96, 24), 'marquee-3': (96, 24), 'side-1': (20, 46), 'side-2': (20, 46), 'side-3': (20, 46),
             'poster-launcher': (24, 32), 'poster-soon': (24, 32), 'poster-rpg': (24, 32), 'tape': (32, 4),
             'storefront-flat': (576, 216)}
    def img(self, name): return Image.open(ROOT / 'retr0bit/assets/tex' / (name + '.png')).convert('RGBA')
    def colours(self, name): return {'#%02x%02x%02x' % p[:3] for p in self.img(name).getdata() if p[3] > 0}
    def test_sizes(self):
        for n, size in self.SIZES.items(): self.assertEqual(self.img(n).size, size, n)
    def test_logo_colours(self):
        self.assertIn('#ffb347', self.colours('logo-retr')); self.assertIn('#ff3d8b', self.colours('logo-0'))
        self.assertIn('#9b7bff', self.colours('logo-bit'))
    def test_doorway_is_cut_out(self): self.assertEqual(self.img('facade').getpixel((96, 70))[3], 0)
    def test_launcher_colours(self):
        self.assertIn('#ffe070', self.colours('marquee-2'))
        self.assertTrue({'#ffa840', '#ffe070'} & self.colours('side-2'))
```

- [ ] **Step 2: Run** `python3 -m unittest tests.test_retr0bit.Art -v` — expected: FAIL (files missing).
- [ ] **Step 3: Implement** `art.py` and run it.
- [ ] **Step 4: Run** the tests — expected: PASS. Open `storefront-flat.png` and compare with the mockup's street view.
- [ ] **Step 5: Commit** "retr0bit: pixel-art textures".

### Task 5: Pages, content and the fallback layout

**Files:**
- Create: `retr0bit/index.html` (hand-written; head between `<!--@seo-->` markers left for Phase 2), `retr0bit/arcade.css`, `retrobit/index.html` (meta refresh 0 to `/retr0bit/`, canonical `https://saad-dev.com/retr0bit/`, a plain link).
- Modify: `tools/pages.py` — `retr0bit_app_page(html: str, app: dict) -> str`; `tools/build.py` — `generate()` writes `retr0bit/<slug>/index.html` for each app.
- Create (generated, committed): `retr0bit/minimal-retro-launcher/index.html`.
- Test: `tests/test_retr0bit.py` class `Pages`.

**Interfaces:**
- Produces markup that later tasks rely on: `<body class="r0b" data-start="street">`; `<canvas id="arcade" aria-hidden="true">`; `<button id="mute" aria-pressed="false"><svg …pixel speaker…></svg>SOUND ON</button>` (fixed top-right, above everything, ≥ 44×44 px); `<button id="enter">CLICK TO ENTER</button>`; every focusable element has a visible `:focus-visible` outline (2 px `#ffe070`); inside `<main id="content">` one `<section class="screen" data-step="<step id>" data-machine="<machine id>">` per step except `street` (12 sections, in walk order), each with an `<h2>` and its text; the video section holds `<video id="promo" playsinline preload="none">` and `<button class="start" id="start-minimal-retro-launcher">PRESS START</button>`; the play section holds `<a class="play" href="<Play URL>">Get it on Google Play</a>` and `<img class="qr" src="/retr0bit/media/play-qr.svg" alt="QR code: Minimal Retro Launcher on Google Play">`; `<footer>` with `mailto:s.w150700@hotmail.com` and a link to the privacy page; import map (three, `three/addons/`) + the GSAP classic script + `<script type="module" src="/retr0bit/js/main.js">`.
- Produces: `pages.retr0bit_app_page(html, app)` — same document with `data-start="launcher-video"`, its own `<title>` (`app['title']`), description, canonical `https://saad-dev.com/retr0bit/<slug>/`.
- Body classes set later by `main.js`: `is-3d`, `is-flat` (phone), `is-fallback`. With none of them (JS off) `arcade.css` shows a readable stacked page: `storefront-flat.png` header (nearest scaling), every section in order, the video with `controls`, the Play button and QR, the footer.
- `/retr0bit/index.html` title "Retr0Bit | Retro-styled Android apps by Saad Waseem", description "Retr0Bit makes small, pixel-art Android apps. Walk into the arcade and try Minimal Retro Launcher, a pixel-art home screen with a live weather sky."

Draft copy (Saad edits; claims only from the listing):
- Home — "Hi, I'm Saad Waseem. I make small, retro-styled Android apps under the name Retr0Bit."
- Workshop — "Every Retr0Bit app is drawn in pixels and kept small. Minimal Retro Launcher is under 400 KB to download, with no ads and no account to make."
- Arcade Hall — "First in the hall: Minimal Retro Launcher, a pixel-art home screen with a live weather sky. A new retro game is on its way."
- Town Gate — "That's the town. The next machine has the launcher itself. Scroll on." (the gate tile's sign reads "NEXT MACHINE →")
- Weather — "Live pixel weather: clouds, rain, snow and thunderstorms, from the weather where you are."
- Day to night — "The sun and moon move with the real time where you are, and the moon shows tonight's phase."
- Palettes — "AUTO follows the time of day. The one-time unlock adds five retro palettes, in light or dark."
- Drawer — "Every app is redrawn in pixels, in an A–Z drawer with a letter rail."
- Limit — "Set a daily limit. As you get close, the screen slowly turns grey and dim."
- Play — "Minimal Retro Launcher. Free on Google Play."
- Machine 3 note — "A new Retr0Bit game is on its way."

- [ ] **Step 1: Write the failing tests** (`ARCADE = ['retr0bit/index.html', 'retr0bit/minimal-retro-launcher/index.html']`)

```python
class Pages(unittest.TestCase):
    STEPS = ['rpg-home','rpg-workshop','rpg-hall','rpg-gate','launcher-video','launcher-weather','launcher-time',
             'launcher-palette','launcher-drawer','launcher-limit','launcher-play','soon-note']
    def test_steps_present_in_order(self):
        for p in ARCADE: self.assertEqual(re.findall(r'data-step="([\w-]+)"', read(p)), self.STEPS)
    def test_noindex_until_launch(self):
        for p in ARCADE + ['retrobit/index.html']: self.assertIn('<meta name="robots" content="noindex">', read(p))
    def test_start_and_canonical(self):
        app = read('retr0bit/minimal-retro-launcher/index.html')
        self.assertIn('data-start="launcher-video"', app)
        self.assertIn('<link rel="canonical" href="https://saad-dev.com/retr0bit/minimal-retro-launcher/">', app)
        self.assertIn('data-start="street"', read('retr0bit/index.html'))
    def test_links(self):
        for p in ARCADE:
            h = read(p)
            self.assertIn('href="https://play.google.com/store/apps/details?id=com.swasim.minretrolauncher"', h)
            self.assertIn('mailto:s.w150700@hotmail.com', h); self.assertIn('href="/retr0bit/minimal-retro-launcher/privacy/"', h)
            self.assertNotRegex(h, r'href="/(cv|services)'); self.assertRegex(h, r'(?s)<button id="mute"[^>]*>.*?SOUND ON</button>')
    def test_forward(self): self.assertIn('url=/retr0bit/', read('retrobit/index.html'))
    def test_app_page_is_generated(self):
        site = json.loads(read('data/site.json'))
        self.assertEqual(read(ARCADE[1]), pages.retr0bit_app_page(read(ARCADE[0]), site['retr0bit']['apps'][0]))
    def test_no_app_code_shipped(self):
        bad = re.compile(r'SkyRenderer|SolarClock|Paywall|Lockdown|UsageMath|PixelGlyphs|mrl-core|window\.MRL')
        for f in (ROOT / 'retr0bit').rglob('*'):
            if f.suffix in {'.html', '.js', '.css', '.json', '.svg'}: self.assertIsNone(bad.search(f.read_text('utf-8')), f)
```

- [ ] **Step 2: Run** `python3 -m unittest tests.test_retr0bit -v` — expected: FAIL.
- [ ] **Step 3: Implement** the pages, CSS (fallback layout first), `retr0bit_app_page`, the `generate()` entries; `python3 tools/build.py`.
- [ ] **Step 4: Run** `python3 -m unittest discover -s tests` — expected: PASS. Open `/retr0bit/` with JS disabled: a complete, readable page.
- [ ] **Step 5: Commit** "retr0bit: pages, copy and fallback layout".

### Task 6: Sound and the mute button

**Files:**
- Create: `retr0bit/js/sound.js`
- Test: `tests/js/sound.test.mjs`

**Interfaces:**
- Produces: `createMuteStore(storage = globalThis.localStorage, key = 'retr0bit.muted') -> {muted(): boolean, set(m: boolean): void, toggle(): boolean, onChange(fn: (m) => void): void}` — default `false`; stores `'1'`/`'0'`; if storage throws (private mode), keeps the value in memory.
- Produces: `createSound({store, AudioCtx = globalThis.AudioContext}) -> {unlock(): Promise<void>, unlocked(): boolean, play(name: 'door'|'crt-on'|'power-down'|'step'|'blip'|'select'|'start'): void, hum(on: boolean): void}` — nothing is created before `unlock()` (called only from a click/tap/Enter handler); master gain `0.125`, `0` while muted; sounds are synthesised with Web Audio (oscillators + filtered noise), no audio files: `door` filtered-noise sweep 0.9 s + low thump; `crt-on` thump + faint 8 kHz whine 0.3 s + static burst 0.25 s; `power-down` sine 400→60 Hz 0.25 s; `step` square 220 Hz 30 ms; `blip` square 880 Hz 15 ms; `select` 660→990 Hz 60 ms; `start` four-note rising arpeggio 40 ms each; `hum` 60 + 120 Hz sines and very low noise at −36 dB, looping.
- Produces: `bindMuteButton(button: HTMLButtonElement, store, {videos: () => HTMLVideoElement[]}) -> void` — text `SOUND ON`/`SOUND OFF`, `aria-pressed` = muted, `M` key toggles (not while typing), every video's `muted` follows the store.

- [ ] **Step 1: Write the failing tests** — a fake `AudioCtx` class records `createGain`/`createOscillator`/`resume` calls and exposes its master gain.

```js
test('default unmuted, persists, toggles', () => { const s = new Map(), st = {getItem: k => s.get(k) ?? null, setItem: (k, v) => s.set(k, v)};
  const m = createMuteStore(st); assert.equal(m.muted(), false); assert.equal(m.toggle(), true); assert.equal(s.get('retr0bit.muted'), '1');
  assert.equal(createMuteStore(st).muted(), true); });
test('storage that throws', () => { const st = {getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }};
  const m = createMuteStore(st); m.set(true); assert.equal(m.muted(), true); });
test('silent until unlocked', async () => { const store = createMuteStore(memStore()); const snd = createSound({store, AudioCtx: FakeCtx});
  snd.play('blip'); assert.equal(FakeCtx.instances.length, 0); await snd.unlock(); snd.play('blip');
  assert.ok(FakeCtx.instances[0].oscillators > 0); assert.equal(FakeCtx.instances[0].master.gain.value, 0.125); });
test('mute zeroes master', async () => { const store = createMuteStore(memStore()); const snd = createSound({store, AudioCtx: FakeCtx});
  await snd.unlock(); store.set(true); assert.equal(FakeCtx.instances.at(-1).master.gain.value, 0); });
```

- [ ] **Step 2: Run** `node --test tests/js/sound.test.mjs` — expected: FAIL.
- [ ] **Step 3: Implement** `sound.js`.
- [ ] **Step 4: Run** `node --test 'tests/js/*.test.mjs'` — expected: PASS.
- [ ] **Step 5: Commit** "retr0bit: synthesised sound and mute store".

### Task 7: The arcade in Blender (build script, baked lightmaps, GLBs)

**Files:**
- Create: `tools/retr0bit/blender/build_arcade.py` (entry), `tools/retr0bit/blender/geo.py` (storefront, room, cabinet, props), `tools/retr0bit/blender/bake.py` (lightmap UVs, Cycles bake, WebP export).
- Run: `blender -b --factory-startup --python tools/retr0bit/blender/build_arcade.py -- --tex retr0bit/assets/tex --out retr0bit/assets` → `retr0bit/assets/arcade-street.glb`, `retr0bit/assets/arcade-interior.glb`, `retr0bit/assets/lm/*.webp`; saves `tools/retr0bit/build/arcade.blend`.
- Test: `tests/js/glb.test.mjs`.

**Layout** (three.js metres, Y up; the script converts `(x, y, z)` → Blender `(x, −z, y)`). Room W 9 × D 13 × H 3.4, doors (2.0 × 2.4) at z = 0, facade plane 16 × 6 at z = 0.22. Machine roots: `Machine_1` (0, 0, −12.45) facing +z; `Machine_2` (3.95, 0, −7.5) facing −x; `Machine_3` (−3.95, 0, −7.5) facing +x. Cabinet: 0.78 w × 0.82 d × 1.9 h, side profile, control panel, screen 0.6 × 0.45 leaning back 0.2 rad, marquee 0.72 × 0.2 — all as in the mockup's `cabinet()`; bevel the edges. Props as mockup v3: awning, street lamp, wainscot 1.1 m with teal strip, string lights, three hanging lamps over the machines plus one in the aisle, posters beside each machine.

**Bake:** lights as mockup v3 (warm `#ffb36b` lamp over M1, `#ffc2e0` over M2, `#bfe8ff` over M3, warm aisle lamp, street lamp `#ffcf8a` at (−4.5, 4.6, 4.2) aimed at the doors, pink `#ff3d8b` logo light on the facade, faint colour pools under each machine: M1 `#ff3d8b`, M2 `#e05a7a`, M3 `#f2c230` at low power, world `#4a3c70` very low). Cycles, 256 samples, denoise, bake type DIFFUSE with Direct + Indirect only (no Colour), margin 4 px, second UV map `Lightmap` per object; atlases: `street.webp` 1024², `room.webp` 2048², `cabinet-1/2/3.webp` 1024², WebP quality 85. Doors are not baked (they move); they get the `street` ambient at runtime.

**Interfaces (the GLB contract Tasks 9–10 bind to):**
- Nodes in `arcade-street.glb`: `Storefront`, `Door_L`, `Door_R` (origin at the hinge; closed at rotation 0; open = `Door_L.rotation.y = +1.45`, `Door_R.rotation.y = −1.45`, both swing inward), `Logo_Front` (empty; scale = logo height in metres, 1.15), `Cam_street`, `Cam_street_look`, `Cam_inside`, `Cam_inside_look`.
- Nodes in `arcade-interior.glb`: `Room`, `Machine_1..3`, `Screen_1..3` (0.6 × 0.45 planes, normal = cabinet front), `Logo_Back` (empty, scale 0.62), `Cam_m1..m3`, `Cam_m1_look..Cam_m3_look`, `Cam_mid`, `Cam_mid_look`. Starting camera values: m-stops 0.85 m in front of the screen centre, look at its centre; `Cam_mid` (0, 1.6, −6.2) → (0, 1.3, −13). Tune in Task 9 to its screen-size check.
- Materials: `px_<texture>` for every pixel texture of Task 4 (no images embedded: export with `export_image_format='NONE'`, Draco on); glow materials `glow_strip`, `glow_bulb_<n>`, `glow_marquee_<n>`, `glow_screen_<n>`, `glow_start_<n>` (the start button on each control panel) with custom props `color` (hex) and `boost` (≤ 1.35).
- Every baked mesh: custom prop `lightmap` = `"lm/<atlas>.webp"` (exported as glTF `extras`) and a `TEXCOORD_1`.

- [ ] **Step 1: Write the failing test** `tests/js/glb.test.mjs` — parse each GLB's JSON chunk (12-byte header, chunk 0 = JSON), then:

```js
const STREET = ['Storefront','Door_L','Door_R','Logo_Front','Cam_street','Cam_street_look','Cam_inside','Cam_inside_look'];
const INTERIOR = ['Room','Machine_1','Machine_2','Machine_3','Screen_1','Screen_2','Screen_3','Logo_Back',
  'Cam_m1','Cam_m1_look','Cam_m2','Cam_m2_look','Cam_m3','Cam_m3_look','Cam_mid','Cam_mid_look'];
test('street nodes', () => assert.deepEqual(STREET.filter(n => !names(street).has(n)), []));
test('interior nodes', () => assert.deepEqual(INTERIOR.filter(n => !names(interior).has(n)), []));
test('px materials have textures', () => { for (const m of materials(street, interior).filter(m => m.startsWith('px_')))
  assert.ok(existsSync(`retr0bit/assets/tex/${m.slice(3)}.png`), m); });
test('lightmapped meshes', () => { for (const {extras, attributes} of meshesWithExtras(street, interior)) if (extras?.lightmap) {
  assert.ok('TEXCOORD_1' in attributes); assert.ok(existsSync('retr0bit/assets/' + extras.lightmap)); } });
test('no embedded images', () => { assert.equal((street.json.images ?? []).length + (interior.json.images ?? []).length, 0); });
test('budgets', () => { assert.ok(size('retr0bit/assets/arcade-interior.glb') <= 1.5e6);
  assert.ok(dirSize('retr0bit/assets/lm') <= 1.5e6); });
```

- [ ] **Step 2: Run** `node --test tests/js/glb.test.mjs` — expected: FAIL (no GLB).
- [ ] **Step 3: Implement** the Blender scripts; run the build (the bake takes minutes; run in the background).
- [ ] **Step 4: Run** `node --test 'tests/js/*.test.mjs'` — expected: PASS.
- [ ] **Step 5: Commit** the scripts and generated assets: "retr0bit: Blender arcade with baked lighting".

### Task 8: Screen layer math

**Files:**
- Create: `retr0bit/js/screen-layer.js`
- Test: `tests/js/screen-layer.test.mjs`

**Interfaces:**
- Produces: `quadToMatrix3d(w: number, h: number, quad: [[x,y],[x,y],[x,y],[x,y]]) -> string` — CSS `matrix3d(...)` (column-major, 16 numbers) mapping the box (0,0)–(w,h) onto the quad (top-left, top-right, bottom-right, bottom-left) with a projective transform; `transform-origin: 0 0` assumed.
- Produces: `createScreenLayer(sections: Map<stepId, HTMLElement>, {quad: (stop: 'm1'|'m2'|'m3') => quad, mode: () => 'overlay'|'flat'}) -> {show(stepId: string, stop: 'm1'|'m2'|'m3'): void, hide(): void, update(): void}` — in `overlay` mode sizes the active section to 800 × 600 CSS px and sets its `transform` from `quadToMatrix3d` each `update()`; in `flat` mode clears the transform and the section fills the viewport. Every section but the active one gets `hidden` + `inert`, so Tab never lands in an off-screen section.

- [ ] **Step 1: Write the failing test**

```js
const apply = (css, [x, y]) => { const m = css.match(/[-\d.e]+/g).map(Number); // column-major
  const X = m[0]*x + m[4]*y + m[12], Y = m[1]*x + m[5]*y + m[13], W = m[3]*x + m[7]*y + m[15]; return [X / W, Y / W]; };
test('corners land on the quad', () => { const q = [[100, 80], [520, 120], [500, 430], [90, 400]];
  const css = quadToMatrix3d(800, 600, q);
  [[0, 0], [800, 0], [800, 600], [0, 600]].forEach((p, i) => { const [x, y] = apply(css, p);
    assert.ok(Math.abs(x - q[i][0]) < 1e-6 && Math.abs(y - q[i][1]) < 1e-6, `corner ${i}`); }); });
test('identity for an unmoved box', () => assert.match(quadToMatrix3d(800, 600, [[0,0],[800,0],[800,600],[0,600]]), /^matrix3d\(1, ?0, ?0, ?0, ?0, ?1,/));
```

- [ ] **Step 2: Run** `node --test tests/js/screen-layer.test.mjs` — expected: FAIL.
- [ ] **Step 3: Implement** (solve the 8-unknown homography, embed as 4×4 with z passthrough).
- [ ] **Step 4: Run** `node --test 'tests/js/*.test.mjs'` — expected: PASS.
- [ ] **Step 5: Commit** "retr0bit: screen layer alignment".

### Task 9: 3D runtime and the browser checker

**Files:**
- Create: `retr0bit/js/scene.js`
- Create: `tools/retr0bit/serve.mjs`, `tools/retr0bit/cdp.mjs` (minimal copy of the helpers in `../build/cdp.mjs`: find Chrome — `~/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome` first —, launch headless with `--use-angle=swiftshader --enable-unsafe-swiftshader`, evaluate, screenshot, console errors), `tools/retr0bit/check.mjs` (suites: `scene`, `flow`, `rpg`, `launcher`, `all`; prints `PASS`/`FAIL` per check, exits non-zero on any failure, screenshots to `tools/retr0bit/shots/`).

**Interfaces:**
- Consumes: GLB contract (Task 7), textures (Task 4).
- Produces: `createArcade(canvas, {base: '/retr0bit/assets/', phone: boolean, reducedMotion: boolean, timeoutMs = 12000}) -> Promise<Arcade>` (loads the street GLB, resolves when the street renders, streams the interior; rejects on WebGL failure or timeout). `Arcade`:
  `goTo(stop: 'street'|'inside'|'m1'|'m2'|'m3', {instant = false, duration = 2.2} = {}) -> Promise<void>` (cubic in-out flight; machine-to-machine and machine-to-inside flights bend through `Cam_mid` as a quadratic Bézier control; street → m1 runs straight through the doors; reduced motion: 300 ms cross-fade) ·
  `setDoors(open: boolean, {instant = false} = {}) -> Promise<void>` (1.2 s) · `doors(): number` (0 closed … 1 open) ·
  `setPower(stop: 'm1'|'m2'|'m3', on: boolean) -> void` (screen glow material) · `setStartLit(stop, on: boolean) -> void` (`glow_start_<n>`, slow blink while on) ·
  `screenQuad(stop) -> [[x,y]×4]` (CSS px, current frame) ·
  `look(nx: number, ny: number) -> void` (−1..1; yaw ±0.11 rad, pitch ±0.06 rad at street/inside, ×0.25 at machine stops, eased 4/s; idle sway 0.02 m; off on phones and with reduced motion) ·
  `pause()`, `resume()`, `paused(): boolean` · `onFrame(fn)` · `interiorReady(): Promise<void>`.
- Runtime look: `px_` materials → `MeshLambertMaterial` with `map` = `assets/tex/<name>.png` (sRGB, NearestFilter, `flipY = false`) and `lightMap` from `extras.lightmap` (`channel = 1`, `lightMapIntensity` starting at `Math.PI`, tuned until it matches mockup v3); `glow_` → `MeshBasicMaterial` colour × `boost`; logo planes built from `logo-retr/0/bit.png` at `Logo_Front`/`Logo_Back`, the 0 pulsing at 1.35 × (0.8…1.0) with a halo ring (opacity 0.18–0.28); desktop bloom `UnrealBloomPass(…, 0.35, 0.3, 1.15)`, none on phones; renderer pixel ratio ≤ 1.5 desktop, ≤ 1 phone; stops rendering while `paused()`.
- Debug hook: with `?debug=1` in the URL, `main.js` (Task 10) exposes `window.__r0b`; until then `check.mjs scene` imports `scene.js` through a tiny page `tools/retr0bit/dev/scene.html` served from the repo root.

- [ ] **Step 1: Write the failing check** `scene` in `check.mjs`: at 1280×800 — loads with no console errors within 20 s; for each stop `goTo(stop, {instant: true})` then screenshot, canvas not uniform (pixel variance > threshold); at m1/m2/m3 `screenQuad` is inside the viewport and its height ≥ 50 % of the viewport height; `setDoors(true)` ends with `doors() === 1` and `setDoors(false)` with `0`; bloom pass strength ≤ 0.35 and threshold ≥ 1.15.
- [ ] **Step 2: Run** `node tools/retr0bit/check.mjs scene` — expected: FAIL.
- [ ] **Step 3: Implement** `scene.js`, `serve.mjs`, `cdp.mjs`, `dev/scene.html`; tune camera empties (in Blender, re-export) until the screen-size check passes.
- [ ] **Step 4: Run** `node tools/retr0bit/check.mjs scene` — expected: all PASS.
- [ ] **Step 5: Checkpoint with Saad** — send the five stop screenshots next to the mockup's; adjust lighting/lightmap intensity on his feedback before going on.
- [ ] **Step 6: Commit** "retr0bit: three.js arcade runtime and browser checker".

### Task 10: The flow (main.js)

**Files:**
- Create: `retr0bit/js/main.js`; Modify: `retr0bit/arcade.css` (3D mode, overlay screens, CRT power-on, phone flat mode, PRESS START, enter prompt nudge)
- Test: `check.mjs` suite `flow`

**Interfaces:**
- Consumes: Tasks 2, 3, 6, 8, 9.
- Produces: boot sequence — read `body[data-start]` and `startFromPath`; decide mode (phone media query) and reduced motion; `createArcade` (on reject/timeout → `body.is-fallback`, stop); `body.is-3d` (+ `is-flat` on phones); `bindInput` → `walk.request(dir)` → on `{step}`: power down the old machine (`play('power-down')`), `goTo` the step's stop when it changes (leaving `street` → `setDoors(true)` first; arriving at `street` → `setDoors(false)` after), power up (`play('crt-on')`), `layer.show(step.id, step.stop)` with the CRT power-on (line → static → clear, 700 ms; reduced motion: 200 ms fade), on reaching `rpg-gate` call `launcher.prefetch()` (Task 13; until then a no-op), `history.replaceState` to `pathForStep`, `walk.settle()`; on `{blocked:'doors'}` nudge `#enter`. `#enter` (label `TAP TO ENTER` in phone mode) click/tap/Enter → `sound.unlock()`, `play('door')`, `hum(true)`, `setDoors(true)`, `goTo('inside')`, `walk.unlock()`. Deep link: `walk` starts at `launcher-video`; `setDoors(true, {instant: true})`, `goTo('inside', {instant: true})`, then `goTo('m2', {duration: 1.5})` and the screen powers on; `#enter` hidden; machine 2's start state is Task 13's. Pointer → `arcade.look`. `visibilitychange` hidden → `arcade.pause()`, pause all videos; visible → resume (if mid-flight, jump to the step's stop instantly and settle). Resize/orientation → recompute mode, `layer.update()`, keep the step. `?debug=1` → `window.__r0b = {walk, arcade, sound, store, state(): {step, doors, mode, muted, unlocked, paused}}`.

- [ ] **Step 1: Write the failing checks** in suite `flow`:
  `walk` — desktop: before click `state().unlocked` false and no `AudioContext` running; click `#enter` → doors 1; 12 wheel gestures (CDP `Input.dispatchMouseEvent` `mouseWheel`, 20 events each, then 900 ms) step through all 13 steps one at a time; path is `/retr0bit/minimal-retro-launcher/` on `launcher-*` steps and `/retr0bit/` on `soon-note`.
  `reload` — reload while on `launcher-weather` → `state().step` = `launcher-video`, `#start-minimal-retro-launcher` visible.
  `deeplink` — open `/retr0bit/minimal-retro-launcher/?debug=1` → step `launcher-video`, PRESS START visible, `#enter` hidden.
  `mute` — click `#mute` → text `SOUND OFF`, `localStorage['retr0bit.muted'] === '1'`; reload → still `SOUND OFF`; key `m` → `SOUND ON`.
  `phone` — 390×844 mobile emulation → `state().mode` = `flat`; on `rpg-home` the section's rect covers the viewport and `state().paused` true.
  `resize` — on `launcher-video` at 1280×800, resize to 390×844 → mode `flat`, step unchanged; back to 1280×800 → mode `overlay`, step unchanged.
  `hidden` — on `launcher-video` override `document.visibilityState` to `hidden` + dispatch `visibilitychange` → `paused` true and `#promo.paused` true; restore → `paused` false, step settled.
  `fallback` — (a) block `arcade-street.glb` with `Fetch.failRequest` → within 13 s `body.is-fallback` and all 12 sections visible; (b) launch Chrome with `--disable-webgl --disable-3d-apis` → `is-fallback` immediately.
  `reduced` — `prefers-reduced-motion: reduce` → a step completes in ≤ 400 ms; moving the mouse leaves the camera unchanged.
  `keyboard` — keyboard only (CDP key events): Tab reaches `#enter`, Enter opens the doors, ArrowDown steps; back at `street` after stepping back, `doors()` returns to 0.
  `deeplink` also checks: no section other than the active one is focusable (all others `inert`).
- [ ] **Step 2: Run** `node tools/retr0bit/check.mjs flow` — expected: FAIL.
- [ ] **Step 3: Implement** `main.js` and the CSS.
- [ ] **Step 4: Run** `node tools/retr0bit/check.mjs flow` and `node --test 'tests/js/*.test.mjs'` — expected: all PASS.
- [ ] **Step 5: Commit** "retr0bit: the walk, doors, deep links, phone mode and fallbacks".

### Task 11: Machine 1 — the RPG

**Files:**
- Create: `tools/retr0bit/rpg_art.py` → `retr0bit/assets/rpg/tiles.png` (16 × 16 tiles in rows of 16: grass ×2, flowers, path, fence, tree, water edge, house, workshop (gear sign), arcade hall (marquee in the Sunset colours), town gate) and `retr0bit/assets/rpg/hero.png` (16 × 24 frames, 3 frames × 4 directions = 48 × 96; dark hair `#1a1a24`, navy shirt `#20304a`, skin sampled from `../pixel_art/idle.png`).
- Create: `retr0bit/js/rpg.js`
- Test: `tests/js/rpg.test.mjs`; `tests/test_retr0bit.py` class `RpgArt`; `check.mjs` suite `rpg`.

**Interfaces:**
- Produces: `TOWN = {w: 40, h: 15, tiles: string[] /* one char per tile */, doors: {home: [x,y], workshop: [x,y], hall: [x,y], gate: [x,y]}}` (stops left to right, all doors on one road).
- Produces: `pathBetween(town, from: [x,y], to: [x,y]) -> [x,y][]` — breadth-first over walkable tiles (`'.'` road, `','` grass), 4-neighbour, inclusive of both ends.
- Produces: `paginate(text: string, cols: number, rows: number) -> string[]` — word wrap, never splits a word unless it is longer than `cols`.
- Produces: `createRpg(canvas, {town, art: {tiles, hero}, dialog: HTMLElement, sound}) -> {show(stop: 'home'|'workshop'|'hall'|'gate', {instant = false} = {}) -> Promise<void>, current(): string, dispose(): void}` — canvas drawn at 320 × 240 and scaled with `image-rendering: pixelated`; the hero walks (8 tiles/s, `step` sound every 2 tiles) along `pathBetween` to the stop's door, then the dialogue box (DOM, Silkscreen) types the section's text with `blip`s; the full text stays in the section for screen readers (`aria-live="polite"` on the box, typed copy `aria-hidden`); reduced motion: no walking animation, text appears at once.

- [ ] **Step 1: Write the failing tests**

```js
test('paths stay on walkable tiles and connect', () => { const p = pathBetween(TOWN, TOWN.doors.home, TOWN.doors.gate);
  assert.deepEqual(p[0], TOWN.doors.home); assert.deepEqual(p.at(-1), TOWN.doors.gate);
  p.forEach(([x, y], i) => { assert.ok('.,'.includes(TOWN.tiles[y][x])); if (i) assert.equal(Math.abs(x - p[i-1][0]) + Math.abs(y - p[i-1][1]), 1); }); });
test('paginate', () => { const pages = paginate('Every Retr0Bit app is drawn in pixels and kept small.', 20, 2);
  pages.forEach(pg => pg.split('\n').forEach(l => assert.ok(l.length <= 20))); assert.equal(pages.join(' ').replace(/\n/g, ' '), 'Every Retr0Bit app is drawn in pixels and kept small.'); });
```
  Python `RpgArt`: `tiles.png` width 256 and height a multiple of 16; `hero.png` is 48 × 96 and contains `#20304a`.
  Check `rpg`: on each `rpg-*` step `__r0b.rpg.current()` is that stop and the dialogue's final text equals the section's `<p>` text; stepping back from `rpg-hall` returns the hero to `workshop`.
- [ ] **Step 2: Run** the three test commands — expected: FAIL.
- [ ] **Step 3: Implement** `rpg_art.py` (run it), `rpg.js`; wire `rpg-*` steps in `main.js` to `rpg.show`; add `rpg` to `window.__r0b`.
- [ ] **Step 4: Run** all three — expected: PASS. **Checkpoint with Saad**: screenshot of the town and the hero.
- [ ] **Step 5: Commit** "retr0bit: machine 1 RPG".

### Task 12: Media — promo, demo recordings, drawer clip, QR

**Files:**
- Create: `tools/retr0bit/encode_media.sh <retro-launcher repo>` (ffmpeg): `retr0bit/media/promo-16x9.mp4` (1280 × 720) and `promo-9x16.mp4` (720 × 1280), H.264 CRF ≈ 30, AAC 96 kb/s, `+faststart`, ≤ 4 MB each; posters `promo-16x9.webp`, `promo-9x16.webp`.
- Create: `tools/retr0bit/record_demo.mjs <bench.html> <outDir>` (CDP): opens `retro-launcher/demo/homescreen.html` at 360 × 780, hides the controls panel, sets the bench's global `S` by `Runtime.evaluate`, captures the `#phone` element; writes to `retr0bit/media/demo/`:
  `weather-{sunny,partly,overcast,rain,thunder,snow}.mp4` — `S` = `{cloud:.05}`, `{cloud:.45}`, `{cloud:.95}`, `{precip:.6}`, `{precip:.8, thunder:1}`, `{precip:.6, snow:true}`; 2.4 s at 15 fps, seamless loop, ≤ 400 KB;
  `time.webp` — 36 frames, `minutes` 0…1400 step 40, sprite sheet 6 columns;
  `palette-{gb,amber,c64,mono,plasma}-{light,dark}.webp` — stills;
  `limit.webp` — 24 frames, `used` from 50 % to 100 % of `limit`, sprite sheet 6 columns; `home.webp` — default still.
  Frame strips ≤ 1.2 MB each; stored at 1× and shown with nearest-neighbour scaling.
- Create: `retr0bit/media/demo/drawer.mp4` (in `encode_media.sh`): 0.5 s `home.webp`, 0.6 s slide-in from the right of `retro-launcher/demo/source/assets/shot-drawer-v2.png` scaled to 360 × 780, 1.4 s hold with a 6 % scroll; ≤ 400 KB.
- Create: `tools/retr0bit/make_qr.py` — needs `python3 -m venv tools/retr0bit/.venv && tools/retr0bit/.venv/bin/pip install segno`; writes `retr0bit/media/play-qr.svg` for the Play URL (dark `#141032` on `#fff6e0`, quiet zone 2).
- Test: `tests/test_retr0bit.py` class `Media` (via `ffprobe`).

- [ ] **Step 1: Write the failing tests** — every file above exists; promos have the stated width/height, duration 70 ± 1 s and ≤ 4 MB; weather and drawer clips ≤ 400 KB with no audio stream; `time.webp` and `limit.webp` ≤ 1.2 MB and widths `6 × 360`; `play-qr.svg` contains `<svg` and is ≤ 20 KB.
- [ ] **Step 2: Run** `python3 -m unittest tests.test_retr0bit.Media -v` — expected: FAIL.
- [ ] **Step 3: Implement** the three tools and run them.
- [ ] **Step 4: Run** the tests — expected: PASS. Scan `play-qr.svg` on screen with a phone: it opens the listing.
- [ ] **Step 5: Commit** "retr0bit: promo, demo recordings and Play QR".

### Task 13: Machine 2 — video, guided demo, Play stop

**Files:**
- Create: `retr0bit/js/launcher.js`; Modify: `retr0bit/index.html` (controls inside the `launcher-*` sections), `retr0bit/arcade.css`; rebuild the generated app page.
- Test: `check.mjs` suite `launcher`

**Interfaces:**
- Consumes: media (Task 12), `sound`/`store` (Task 6), mode from `main.js`.
- Produces: `createLauncher(sections: Map<stepId, HTMLElement>, {sound, store, arcade, mode: () => 'overlay'|'flat'}) -> {prefetch(): void, enter(stepId): void, leave(): void, start(): Promise<void>}`; `main.js` adds `launcher` to `window.__r0b`.
  `prefetch()`: posters, the promo for the current mode (`preload='auto'`) and the weather clips.
  `launcher-video`: source by mode (16×9 overlay, 9×16 flat), `muted` = store. If `sound.unlocked()` (came through the doors) the video plays from the start at once. If not (deep link, reload), `#start-minimal-retro-launcher` shows PRESS START, gets focus (so Enter works) and `arcade.setStartLit('m2', true)`; `start()` (click/tap/Enter on it): `sound.unlock()`, `play('start')`, `currentTime = 0`, `play()`, hide the prompt, `setStartLit('m2', false)`; if `play()` is refused, PRESS START stays.
  `launcher-weather`: six buttons (`aria-pressed`) swap looping clips (preloaded on enter) with a 200 ms cross-fade.
  `launcher-time`: `<input type="range" min="0" max="35">` sets the sprite frame; label shows the clock time of that frame.
  `launcher-palette`: five palette buttons + light/dark toggle swap stills.
  `launcher-drawer`: "Open drawer" plays `drawer.mp4` once and holds; pressing again replays.
  `launcher-limit`: `<input type="range" min="0" max="23">` sets the limit frame; label "Used Xh Ym of 4h".
  `launcher-play`: Play button; QR only in overlay (desktop) mode.
  `leave()`: pause every video in the machine.

- [ ] **Step 1: Write the failing checks** in suite `launcher`: deep link → PRESS START visible and focused; key Enter → `#promo.paused` false, `__r0b.sound.unlocked()` true, prompt hidden; through the doors instead → on `launcher-video` the video plays with no PRESS START; with `retr0bit.muted='1'` the same click plays with `#promo.muted` true; each weather button changes the playing clip's `src`; moving each slider changes the sprite's `background-position`; palette buttons change the still's `src`; leaving machine 2 pauses all its videos; at 390 × 844 the video source is `promo-9x16.mp4` and the QR is hidden.
- [ ] **Step 2: Run** `node tools/retr0bit/check.mjs launcher` — expected: FAIL.
- [ ] **Step 3: Implement**; `python3 tools/build.py`.
- [ ] **Step 4: Run** `node tools/retr0bit/check.mjs all`, `node --test 'tests/js/*.test.mjs'`, `python3 -m unittest discover -s tests` — expected: all PASS.
- [ ] **Step 5: Commit** "retr0bit: machine 2 video, guided demo and Play stop".

### Task 14: Machine 3, budgets, and the preview

**Files:**
- Modify: `retr0bit/index.html` / `arcade.css` (the `soon-note` section styled as a taped paper note over the dark screen; machine 3 stays powered off); rebuild.
- Test: `tests/test_retr0bit.py` class `Budget`; `check.mjs all`.

- [ ] **Step 1: Write the failing test** `Budget`: sum of `retr0bit/index.html`, `arcade.css`, `js/*.js`, `assets/arcade-street.glb`, `assets/lm/street.webp`, the `assets/tex/*.png` the street uses (`facade`, `awning`, `logo-*`, `storefront-flat`) and the two Silkscreen fonts ≤ 1,500,000 bytes.
- [ ] **Step 2: Run** — expected: FAIL only if over budget (fix by compressing, not by moving files out of the list).
- [ ] **Step 3: Implement** the note; then a manual pass in real Chrome on the Iris laptop (window in front): the walk is smooth at 1080p; on a real Android phone: storefront, walk, flat screens, PRESS START, mute.
- [ ] **Step 4: Run** every suite — expected: all PASS.
- [ ] **Step 5: Commit** "retr0bit: machine 3 and preview polish".
- [ ] **Step 6: Stop for Saad's review** in the browser (local server). On his explicit go-ahead: merge `feat/retr0bit` into `main` and push. The arcade is live but unlisted (noindex, no home door, not in the sitemap); Saad shares `https://saad-dev.com/retr0bit/` with testers.

---

## Phase 2 — launch day

### Task 15: The home page's Retr0Bit door

**Files:**
- Modify: `index.html`, `assets/landing/landing.css`, `assets/landing/landing.js`; Create: `assets/landing/retr0bit.webp` (2560 px capture of the street stop, like the other previews)
- Test: `tests/test_site.py` (`test_landing_links_without_js`, `test_landing_labels`, preview-asset tests)

- [ ] **Step 1: Update the tests** — doors are `[('cv', '/cv/'), ('services', '/services/'), ('retr0bit', '/retr0bit/')]`; the Retr0Bit label (after `html.unescape`) contains `Retr0Bit` and `Retro apps & games for Android`; `assets/landing/retr0bit.webp` exists and is preloaded.
- [ ] **Step 2: Run** `python3 -m unittest tests.test_site -v` — expected: FAIL.
- [ ] **Step 3: Implement** the third door: three side by side in the same 60 %-wide band (stacked on phones); hover theme = arcade marquee (Silkscreen, Sunset colours, chasing-light border); same zoom-through, focus, touch and reduced-motion behaviour as the other two.
- [ ] **Step 4: Run** all suites — expected: PASS. Look at it in the browser: idle, hover each door, phone.
- [ ] **Step 5: Commit** "Add the Retr0Bit door to the home page".

### Task 16: Launch switch — search, structured data, sitemap, llms

**Files:**
- Modify: `retr0bit/index.html` (remove `noindex`), `tools/pages.py` (`retr0bit_app_page` drops `noindex`), `tools/build.py` (`public_paths()` adds `/retr0bit/`, `/retr0bit/minimal-retro-launcher/`, `/retr0bit/minimal-retro-launcher/privacy/`; the `<!--@seo-->` regions of both arcade pages filled via `pages.seo_head` with OG image `/retr0bit/media/og.jpg`; JSON-LD `MobileApplication` {name, operatingSystem `Android`, applicationCategory `LifestyleApplication`, `offers` price 0 USD, `url` = Play URL, `publisher` {`@type` `Organization`, name `Retr0Bit`, `email` `s.w150700@hotmail.com`}}), `tools/pages.py` `llms_txt`/`llms_full_txt` (a short Retr0Bit section: what it is, the app, its Play link); Create `retr0bit/media/og.jpg` (1200 × 630 street capture).
- Test: `tests/test_retr0bit.py` — invert `test_noindex_until_launch` to `test_indexable`; sitemap contains the three URLs; `llms.txt` mentions Retr0Bit and the Play URL; the app page carries the `MobileApplication` JSON-LD.

- [ ] **Step 1:** Update the tests. **Step 2:** Run — FAIL. **Step 3:** Implement; `python3 tools/build.py`. **Step 4:** Run all suites — PASS. **Step 5:** Commit "Launch /retr0bit: indexable, in the sitemap and llms.txt".
- [ ] **Step 6: Stop for Saad.** On the day the app is live and on his go-ahead: merge and push. Then give him, as Markdown: Play Console → developer page website = `https://saad-dev.com/retr0bit/`; the app's store listing → website = `https://saad-dev.com/retr0bit/minimal-retro-launcher/`.

### Task 17: Polish (by launch if time allows; never blocks it)

- RPG chiptune loop (original, 8–16 bars, Web Audio sequencer in `sound.js`: `music(on: boolean)`, follows mute) while on machine 1; door bell on `setDoors(true)`; dust motes and a slow string-light twinkle in `scene.js` (desktop only); fuller town tiles from tester feedback.
- Tests: extend `sound.test.mjs` (`music` creates nothing before unlock; muted → master 0); `check.mjs all` still passes; budget test still passes.
- Commit per item.
