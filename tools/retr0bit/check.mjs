// Browser checks for /retr0bit, in headless Chrome (SwiftShader WebGL).
//   node tools/retr0bit/check.mjs <scene|flow|rpg|launcher|all> [one check of the suite, e.g. walk]
// Prints PASS/FAIL per check, exits non-zero on any failure, and leaves screenshots in
// tools/retr0bit/shots/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { launch, sleep, until } from './cdp.mjs';
import { serve } from './serve.mjs';

const SHOTS = new URL('./shots/', import.meta.url);
mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (cond, label, detail = '') => {
  cond ? pass++ : fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${!cond && detail ? '  — ' + String(detail).slice(0, 300) : ''}`);
};
const shot = async (b, name) => writeFileSync(new URL(name + '.png', SHOTS), await b.screenshot());

// luminance spread of the 3D canvas, read in the same task as a render (so the buffer is still there)
const CANVAS_STATS = `(() => {
  const a = window.__arcade || window.__r0b.arcade; a.renderNow();
  const src = document.querySelector('canvas#arcade'), c = document.createElement('canvas'); c.width = 64; c.height = 40;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0, 64, 40);
  const d = g.getImageData(0, 0, 64, 40).data; let s = 0, s2 = 0, n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; s += l; s2 += l * l; }
  return { mean: s / n, sd: Math.sqrt(s2 / n - (s / n) ** 2) };
})()`;

async function suiteScene(origin) {
  console.log('\n# scene');
  const b = await launch(origin + '/tools/retr0bit/dev/scene.html', { width: 1280, height: 800 });
  try {
    const up = await until(() => b.evaluate('!!window.__arcade'), 40000);
    ok(up, 'the street loads within 40 s', b.log.join(' | '));
    if (!up) return;
    await b.evaluate('window.__arcade.interiorReady()');
    for (const stop of ['street', 'inside', 'm1', 'm2', 'm3']) {
      await b.evaluate(`window.__arcade.goTo('${stop}', {instant: true})`);
      await sleep(300);
      const st = await b.evaluate(CANVAS_STATS);
      ok(st.sd > 6, `${stop}: the canvas shows a picture`, JSON.stringify(st));
      await shot(b, 'scene-' + stop);
      if (stop.startsWith('m')) {
        const q = await b.evaluate(`window.__arcade.screenQuad('${stop}')`);
        const ys = q.map(p => p[1]), xs = q.map(p => p[0]);
        const inside = xs.every(x => x >= 0 && x <= 1280) && ys.every(y => y >= 0 && y <= 800);
        const h = (Math.max(...ys) - Math.min(...ys)) / 800;
        ok(inside, `${stop}: the screen is inside the view`, JSON.stringify(q));
        ok(h >= 0.5, `${stop}: the screen is at least half the view's height`, h.toFixed(3));
      }
    }
    await b.evaluate(`window.__arcade.goTo('street', {instant: true})`);
    await b.evaluate('window.__arcade.setDoors(true)');
    ok(await b.evaluate('window.__arcade.doors()') === 1, 'doors open fully');
    await b.evaluate('window.__arcade.setDoors(false)');
    ok(await b.evaluate('window.__arcade.doors()') === 0, 'doors close fully');
    const bloom = await b.evaluate('window.__arcade.bloom && {s: window.__arcade.bloom.strength, t: window.__arcade.bloom.threshold}');
    ok(bloom && bloom.s <= 0.35 && bloom.t >= 1.15, 'bloom within the v3 ceiling', JSON.stringify(bloom));
    // desktop extras: dust drifting in the lamp light, the string lights twinkling
    const extras = () => b.evaluate(`(() => { const s = window.__arcade.scene, d = s.getObjectByName('dust');
      let bulb = null; s.traverse(o => { if (!bulb && o.material && o.material.name === 'glow_bulb_0') bulb = o.material; });
      return JSON.stringify({ n: d ? d.geometry.attributes.position.count : 0, p: d ? d.geometry.attributes.position.array[1].toFixed(4) : null,
        c: bulb ? bulb.color.r.toFixed(4) : null }); })()`);
    const e0 = JSON.parse(await extras());
    await sleep(1500);
    const e1 = JSON.parse(await extras());
    ok(e0.n > 0 && e0.p !== e1.p, 'desktop: dust drifts in the room', JSON.stringify([e0, e1]));
    ok(e0.c !== null && e0.c !== e1.c, 'desktop: the string lights twinkle', JSON.stringify([e0, e1]));
    ok(b.log.length === 0, 'no console errors', b.log.join(' | '));
  } finally { b.close(); }
}


// ---- the page itself (main.js), driven like a visitor would ----
const KEY = { ArrowDown: 40, ArrowUp: 38, Tab: 9, Enter: 13, m: 77 };
async function key(b, k) {
  const e = { key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k, windowsVirtualKeyCode: KEY[k] };
  if (k === 'Enter') e.text = '\r';
  if (k.length === 1) e.text = k;
  await b.send('Input.dispatchKeyEvent', { type: e.text ? 'keyDown' : 'rawKeyDown', ...e });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', ...e });
}
async function click(b, selector) {
  const r = await b.evaluate(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + r.height / 2}; })()`);
  for (const type of ['mousePressed', 'mouseReleased'])
    await b.send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: 'left', clickCount: 1 });
}
// one flick of the wheel: 20 events at once, through the page's own listener and gate. (Sent with
// CDP Input.dispatchMouseEvent, each waits for a frame, and SwiftShader manages ~4 a second, so a
// flick would arrive spread over 4 s and rightly read as several.)
const wheel = (b, n = 20) => b.evaluate(`for (let i = 0; i < ${n}; i++)
  window.dispatchEvent(new WheelEvent('wheel', { deltaY: 40, deltaMode: 0, cancelable: true, bubbles: true }))`);
const state = b => b.evaluate('window.__r0b.state()');
// a step is done when the camera has arrived at its machine and nothing is moving
const stopOf = id => ({ street: 'street', rpg: 'm1', launcher: 'm2', soon: 'm3' })[id.split('-')[0]];
const settled = (b, id) => until(() => b.evaluate(`(() => { const s = window.__r0b.state(), a = window.__r0b.arcade;
  return s.step === '${id}' && a.at() === '${stopOf(id)}' && !a.moving() && a.doors() % 1 === 0; })()`), 12000);
const COUNT_AUDIO = `(() => { const A = window.AudioContext; if (!A) return; window.__audio = 0;
  window.AudioContext = class extends A { constructor(...a) { super(...a); window.__audio++; } }; })()`;

async function open(origin, path, opts = {}) {
  const b = await launch(null, opts);
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: COUNT_AUDIO });
  if (opts.init) await b.send('Page.addScriptToEvaluateOnNewDocument', { source: opts.init });
  if (opts.hold) {   // the request never answers: the page waits on it
    await b.send('Fetch.enable', { patterns: [{ urlPattern: '*' + opts.hold + '*' }] });
  }
  if (opts.block) {
    await b.send('Fetch.enable', { patterns: [{ urlPattern: '*' + opts.block + '*' }] });
    b.on('Fetch.requestPaused', p => b.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'Failed' }));
  }
  await b.goto(origin + path);
  if (!opts.noWait) await until(() => b.evaluate("!!window.__r0b && document.body.classList.contains('is-3d')"), 40000);
  return b;
}
const STEPS = ['street', 'rpg-home', 'rpg-workshop', 'rpg-hall', 'rpg-gate', 'launcher-video', 'launcher-weather',
  'launcher-time', 'launcher-palette', 'launcher-drawer', 'launcher-limit', 'launcher-play', 'soon-note'];
const visible = sel => `(() => { const e = document.querySelector('${sel}'); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; })()`;

const FLOW = {
  async walk(o) {
    const b = await open(o, '/retr0bit/?debug=1');
    try {
      const s0 = await state(b);
      ok(s0.unlocked === false && (await b.evaluate('window.__audio')) === 0, 'walk: no sound before the first click', JSON.stringify(s0));
      await click(b, '#enter');
      ok(await until(() => b.evaluate('window.__r0b.arcade.doors() === 1'), 8000), 'walk: CLICK TO ENTER opens the doors');
      ok((await b.evaluate('window.__audio')) >= 1 && (await state(b)).unlocked, 'walk: sound starts on that click');
      await until(() => b.evaluate("window.__r0b.arcade.at() === 'inside' && !window.__r0b.arcade.moving()"), 8000);
      let i = 0, oneAtATime = true, paths = true;
      for (let g = 0; g < 12; g++) {
        await wheel(b);
        await sleep(900);
        const next = STEPS[i + 1];
        if (!(await settled(b, next))) { oneAtATime = false; break; }
        i++;
        const path = await b.evaluate('location.pathname');
        const want = next.startsWith('launcher-') ? '/retr0bit/minimal-retro-launcher/' : '/retr0bit/';
        if (path !== want) paths = false;
      }
      ok(oneAtATime && i === 12, 'walk: 12 wheel gestures step through all 13 steps, one at a time', `stopped at ${STEPS[i]} (${(await state(b)).step})`);
      ok(paths, 'walk: the address follows the machine');
      await shot(b, 'flow-end');
      ok(b.log.length === 0, 'walk: no console errors', b.log.join(' | '));
    } finally { b.close(); }
  },
  async reload(o) {
    const b = await open(o, '/retr0bit/minimal-retro-launcher/?debug=1');
    try {
      await settled(b, 'launcher-video');
      await key(b, 'ArrowDown');
      await settled(b, 'launcher-weather');
      await b.send('Page.reload');
      await sleep(500);
      await until(() => b.evaluate("!!window.__r0b && document.body.classList.contains('is-3d')"), 40000);
      ok((await state(b)).step === 'launcher-video', 'reload: back on the video', (await state(b)).step);
      ok(await until(() => b.evaluate(visible('#start-minimal-retro-launcher')), 8000), 'reload: PRESS START shows');
    } finally { b.close(); }
  },
  async deeplink(o) {
    const b = await open(o, '/retr0bit/minimal-retro-launcher/?debug=1');
    try {
      ok(await settled(b, 'launcher-video'), 'deeplink: opens on the video', (await state(b)).step);
      ok(await b.evaluate(visible('#start-minimal-retro-launcher')), 'deeplink: PRESS START shows');
      ok(!(await b.evaluate(visible('#enter'))), 'deeplink: no CLICK TO ENTER');
      const inert = await b.evaluate(`[...document.querySelectorAll('section.screen')].filter(s => s.dataset.step !== 'launcher-video').every(s => s.inert && s.hidden)`);
      ok(inert, 'deeplink: every other screen is hidden and inert');
      await shot(b, 'flow-deeplink');
    } finally { b.close(); }
  },
  async mute(o) {
    const b = await open(o, '/retr0bit/?debug=1');
    try {
      const label = "document.getElementById('mute').textContent.trim()";
      await click(b, '#mute');
      ok((await b.evaluate(label)) === 'SOUND OFF' && (await b.evaluate("localStorage['retr0bit.muted']")) === '1', 'mute: the button mutes and remembers');
      await b.send('Page.reload');
      await sleep(500);
      await until(() => b.evaluate("!!window.__r0b && document.body.classList.contains('is-3d')"), 40000);
      ok((await b.evaluate(label)) === 'SOUND OFF', 'mute: still muted after a reload');
      await key(b, 'm');
      ok((await b.evaluate(label)) === 'SOUND ON', 'mute: the M key turns sound back on');
    } finally { b.close(); }
  },
  async phone(o) {
    const b = await open(o, '/retr0bit/?debug=1', { width: 390, height: 844, mobile: true });
    try {
      ok((await state(b)).mode === 'flat', 'phone: flat mode', JSON.stringify(await state(b)));
      ok(/TAP/.test(await b.evaluate("document.getElementById('enter').textContent")), 'phone: TAP TO ENTER');
      await click(b, '#enter');
      await until(() => b.evaluate("window.__r0b.arcade.at() === 'inside' && !window.__r0b.arcade.moving()"), 10000);
      await key(b, 'ArrowDown');
      await settled(b, 'rpg-home');
      const r = await b.evaluate(`(() => { const r = document.querySelector('[data-step="rpg-home"]').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()`);
      ok(r[0] <= 0 && r[1] <= 0 && r[2] >= 390 && r[3] >= 844, 'phone: the screen fills the phone', JSON.stringify(r));
      ok((await state(b)).paused, 'phone: 3D paused behind it');
      ok(!(await b.evaluate("!!window.__r0b.arcade.scene.getObjectByName('dust')")), 'phone: no dust (desktop only)');
      await shot(b, 'flow-phone');
    } finally { b.close(); }
  },
  async landscape(o) {
    // a phone on its side is still flat mode: what matters on each screen fits without scrolling
    const within = sel => `(() => { const s = document.querySelector('section.screen:not([hidden])'), e = s && s.querySelector('${sel}');
      if (!e) return 'missing ${sel}'; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 || Math.round(r.top) + '..' + Math.round(r.bottom) + ' of ' + innerHeight; })()`;
    let b = await open(o, '/retr0bit/?debug=1', { width: 844, height: 390, mobile: true });
    try {
      ok((await state(b)).mode === 'flat', 'landscape: flat mode', JSON.stringify(await state(b)));
      await click(b, '#enter');
      await until(() => b.evaluate("window.__r0b.arcade.at() === 'inside' && !window.__r0b.arcade.moving()"), 10000);
      await step(b, 'ArrowDown', 'rpg-home');
      const town = await b.evaluate(within('.rpg-dialog')), canvas = await b.evaluate(within('.rpg-canvas'));
      ok(town === true && canvas === true, 'landscape: the town and its words both on screen', 'dialogue ' + town + ', town ' + canvas);
      await shot(b, 'flow-landscape-town');
    } finally { b.close(); }
    b = await open(o, '/retr0bit/minimal-retro-launcher/?debug=1', { width: 844, height: 390, mobile: true });
    try {
      await settled(b, 'launcher-video');
      ok(await b.evaluate(within('video#promo')) === true, 'landscape: the promo fits', await b.evaluate(within('video#promo')));
      for (const [id, last] of [['launcher-weather', '.pick'], ['launcher-time', '.slide'], ['launcher-palette', '.pick:last-of-type'],
        ['launcher-drawer', '.demo > button'], ['launcher-limit', '.slide']]) {
        await step(b, 'ArrowDown', id);
        const ph = await b.evaluate(within('.phone')), ctl = await b.evaluate(within(last));
        ok(ph === true && ctl === true, `landscape: ${id} shows the phone beside its controls`, 'phone ' + ph + ', controls ' + ctl);
      }
      await shot(b, 'flow-landscape-demo');
    } finally { b.close(); }
  },
  async swipe(o) {
    // a small phone: a screen taller than the phone scrolls under the finger, and steps only from its end
    const b = await open(o, '/retr0bit/minimal-retro-launcher/?debug=1', { width: 360, height: 640, mobile: true });
    const swipe = dy => b.evaluate(`(() => { const s = document.querySelector('section.screen:not([hidden])'), el = s.querySelector('p');
      const t = (y) => new Touch({ identifier: 1, target: el, clientX: 180, clientY: y });
      el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(400)], changedTouches: [t(400)], bubbles: true }));
      el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(400 - ${dy})], bubbles: true })); })()`);
    try {
      await settled(b, 'launcher-video');
      for (const id of ['launcher-weather', 'launcher-time', 'launcher-palette']) await step(b, 'ArrowDown', id);
      const room = await b.evaluate(`(() => { const s = document.querySelector('[data-step="launcher-palette"]'); return s.scrollHeight - s.clientHeight; })()`);
      ok(room > 0, 'swipe: the palette screen is taller than a small phone', room);
      await sleep(700);
      await swipe(200);
      await sleep(900);
      ok((await state(b)).step === 'launcher-palette', 'swipe: a swipe that can scroll the screen does not step', (await state(b)).step);
      await b.evaluate(`(() => { const s = document.querySelector('[data-step="launcher-palette"]'); s.scrollTop = s.scrollHeight; })()`);
      await swipe(200);
      ok(await settled(b, 'launcher-drawer'), 'swipe: from the end of the screen it steps on', (await state(b)).step);
    } finally { b.close(); }
  },
  async resize(o) {
    const b = await open(o, '/retr0bit/minimal-retro-launcher/?debug=1');
    try {
      await settled(b, 'launcher-video');
      await b.resize(390, 844, true);
      await sleep(600);
      let s = await state(b);
      ok(s.mode === 'flat' && s.step === 'launcher-video', 'resize: to a phone keeps the step', JSON.stringify(s));
      await b.resize(1280, 800, false);
      await sleep(600);
      s = await state(b);
      ok(s.mode === 'overlay' && s.step === 'launcher-video', 'resize: back to desktop keeps the step', JSON.stringify(s));
    } finally { b.close(); }
  },
  async hidden(o) {
    const b = await open(o, '/retr0bit/minimal-retro-launcher/?debug=1');
    try {
      await settled(b, 'launcher-video');
      const set = v => b.evaluate(`Object.defineProperty(document, 'visibilityState', {value: '${v}', configurable: true});
        Object.defineProperty(document, 'hidden', {value: ${v === 'hidden'}, configurable: true});
        document.dispatchEvent(new Event('visibilitychange'))`);
      await set('hidden');
      ok((await state(b)).paused && (await b.evaluate("document.getElementById('promo').paused")), 'hidden: 3D and video pause');
      await set('visible');
      ok(!(await state(b)).paused && (await settled(b, 'launcher-video')), 'hidden: back again, resumed and settled');
    } finally { b.close(); }
  },
  async plain(o) {
    // screen readers and TalkBack can't walk the arcade: the first thing Tab reaches switches to the plain page
    const b = await open(o, '/retr0bit/?debug=1');
    try {
      await key(b, 'Tab');
      const f = JSON.parse(await b.evaluate(`(() => { const e = document.activeElement, r = e.getBoundingClientRect();
        return JSON.stringify({ id: e.id, text: e.textContent, w: r.width, h: r.height }); })()`));
      ok(f.id === 'plain' && /plain page/i.test(f.text) && f.w > 40 && f.h > 20, 'plain: Tab first reaches a visible "read as a plain page" button', JSON.stringify(f));
      await key(b, 'Enter');
      ok(await until(() => b.evaluate("document.body.classList.contains('is-fallback') && !document.body.classList.contains('is-3d')"), 3000),
        'plain: it switches to the stacked page');
      const shown = await b.evaluate(`[...document.querySelectorAll('section.screen')].filter(s => !s.hidden && !s.inert && s.getClientRects().length).length`);
      ok(shown === 12 && await b.evaluate("document.getElementById('content').contains(document.activeElement) || document.activeElement.id === 'content'"),
        'plain: every screen readable, reading from the first', shown);
    } finally { b.close(); }
  },
  async loading(o) {
    // while the street loads: the storefront and LOADING, never the stacked page underneath it
    const b = await open(o, '/retr0bit/?debug=1', { hold: 'arcade-street.glb', noWait: true });
    try {
      await sleep(1500);
      const r = JSON.parse(await b.evaluate(`JSON.stringify({ content: ${visible('#content')}, foot: ${visible('.foot')}, store: ${visible('.storefront')},
        word: getComputedStyle(document.querySelector('.front'), '::after').content, cls: document.body.className })`));
      ok(!r.content && !r.foot && r.store && /LOADING/.test(r.word), 'loading: the storefront and LOADING while the 3D loads, not the stacked page', JSON.stringify(r));
      await shot(b, 'flow-loading');
      ok(await until(() => b.evaluate("document.body.classList.contains('is-fallback')"), 16000), 'loading: a street that never arrives ends on the stacked page');
      ok(await b.evaluate(visible('#content')), 'loading: whose screens then show');
    } finally { b.close(); }
  },
  async fallback(o) {
    let b = await open(o, '/retr0bit/?debug=1', { block: 'arcade-street.glb', noWait: true });
    try {
      ok(await until(() => b.evaluate("document.body.classList.contains('is-fallback')"), 13000), 'fallback: a failed 3D load gives the stacked page');
      const shown = await b.evaluate(`[...document.querySelectorAll('section.screen')].filter(s => !s.hidden && s.getClientRects().length).length`);
      ok(shown === 12, 'fallback: all 12 screens readable', shown);
      ok(await b.evaluate(visible('#mute')), 'fallback: the sound button is there');
    } finally { b.close(); }
    // the room's own model fails after the street has loaded: the stacked page, not a dead end
    const stacked = async (b, label) => {
      ok(await until(() => b.evaluate("document.body.classList.contains('is-fallback') && !document.body.classList.contains('is-3d')"), 20000), label);
      const shown = await b.evaluate(`[...document.querySelectorAll('section.screen')].filter(s => !s.hidden && !s.inert && s.getClientRects().length).length`);
      ok(shown === 12, label + ': all 12 screens readable', shown);
    };
    b = await open(o, '/retr0bit/?debug=1', { block: 'arcade-interior.glb', noWait: true });
    try { await stacked(b, 'fallback: the room failing to load gives the stacked page'); } finally { b.close(); }
    b = await open(o, '/retr0bit/minimal-retro-launcher/?debug=1', { block: 'arcade-interior.glb', noWait: true });
    try { await stacked(b, 'fallback: on a deep link too'); } finally { b.close(); }
    b = await open(o, '/retr0bit/?debug=1', { noWait: true, args: ['--disable-webgl', '--disable-3d-apis'] });
    try {
      ok(await until(() => b.evaluate("document.body.classList.contains('is-fallback')"), 3000), 'fallback: no WebGL gives the stacked page at once');
    } finally { b.close(); }
  },
  async reduced(o) {
    // a smaller desktop window keeps SwiftShader's frames short, and the timing is taken in the page
    const b = await open(o, '/retr0bit/minimal-retro-launcher/?debug=1', { reducedMotion: true, width: 800, height: 520 });
    try {
      await settled(b, 'launcher-video');
      // the camera is recorded every frame: a cross-fade jumps from the old view to the new one, a flight
      // passes through the room. The camera moves when a frame draws, so where it ended up is read on the
      // first frame after arrival. The fade is two 150 ms timers; SwiftShader's software frames hold the
      // page's timers back, so the wall clock is allowed 300 ms plus two of the longest frame gap or timer
      // stall seen during the step.
      await b.evaluate(`window.__t0 = 0; window.__t1 = 0; window.__d = []; window.__gap = 0; window.__stall = 0; window.__far = -1;
        const a = window.__r0b.arcade, from = a.camera.position.clone(); let last = 0, farNext = false, lt = 0;
        a.onFrame(now => {
          if (farNext) { window.__far = a.camera.position.distanceTo(from); farNext = false; }
          if (window.__t0 && !window.__t1) { window.__d.push(a.camera.position.distanceTo(from));
            if (last) window.__gap = Math.max(window.__gap, now - last); last = now; } });
        const iv = setInterval(() => { const n = performance.now();
          if (window.__t0 && !window.__t1) { if (lt) window.__stall = Math.max(window.__stall, n - lt - 10); lt = n; } }, 10);
        addEventListener('keydown', () => { window.__t0 = performance.now(); }, { capture: true, once: true });
        (function poll() { const s = window.__r0b.state();
          if (window.__t0 && s.step === 'rpg-gate' && a.at() === 'm1' && !a.moving()) {
            window.__t1 = performance.now(); farNext = true; clearInterval(iv); }
          else setTimeout(poll, 5); })()`);
      await key(b, 'ArrowUp');
      await until(() => b.evaluate('window.__far >= 0'), 8000, 20);
      const r = JSON.parse(await b.evaluate('JSON.stringify({ ms: window.__t1 - window.__t0, gap: Math.max(window.__gap, window.__stall), far: window.__far, d: window.__d })'));
      const between = r.d.filter(x => x > 0.01 && x < r.far - 0.01).length, done = r.ms > 0;
      ok(done && between === 0 && r.far > 1, 'reduced: a step between machines cuts, with no flight between',
        done ? 'moved ' + (+r.far).toFixed(2) + ', frames ' + JSON.stringify(r.d.map(x => +x.toFixed(2))) : 'the step did not finish in 8 s');
      ok(done && r.ms <= 300 + Math.max(100, 2 * r.gap), 'reduced: and takes about 300 ms', Math.round(r.ms) + ' ms, frames or timers up to ' + Math.round(r.gap) + ' ms late');
      const q = "window.__r0b.arcade.camera.quaternion.toArray().map(v => v.toFixed(5)).join()";
      await sleep(800);                       // let a frame or two draw the new stop
      const before = await b.evaluate(q);
      await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 50, y: 60 });
      await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 760, y: 480 });
      await sleep(600);
      ok((await b.evaluate(q)) === before, 'reduced: the mouse does not move the camera');
    } finally { b.close(); }
  },
  async keyboard(o) {
    const b = await open(o, '/retr0bit/?debug=1');
    try {
      let reached = false;
      for (let i = 0; i < 6 && !reached; i++) { await key(b, 'Tab'); reached = await b.evaluate("document.activeElement.id === 'enter'"); }
      ok(reached, 'keyboard: Tab reaches CLICK TO ENTER');
      await key(b, 'Enter');
      ok(await until(() => b.evaluate("window.__r0b.arcade.doors() === 1 && window.__r0b.arcade.at() === 'inside' && !window.__r0b.arcade.moving()"), 10000), 'keyboard: Enter opens the doors and walks in');
      await key(b, 'ArrowDown');
      ok(await settled(b, 'rpg-home'), 'keyboard: ArrowDown steps to the first machine');
      await key(b, 'ArrowUp');
      ok(await settled(b, 'street') && await until(() => b.evaluate('window.__r0b.arcade.doors() === 0'), 4000), 'keyboard: back at the street, the doors close');
    } finally { b.close(); }
  },
  // the scroll helper: where CLICK TO ENTER sat, dressed the same, half a second after each landing
  async hint(o) {
    const b = await open(o, '/retr0bit/?debug=1');
    try {
      const enter = await b.evaluate(LOOK('#enter'));
      await sleep(1200);
      ok(!(await hintOn(b)), 'hint: none on the street, where CLICK TO ENTER is');
      await click(b, '#enter');
      await until(() => b.evaluate("window.__r0b.arcade.at() === 'inside' && !window.__r0b.arcade.moving()"), 8000);
      ok(await until(() => hintOn(b), 4000), 'hint: shows once inside');
      const hint = await b.evaluate(LOOK('#scroll-hint .say'));
      ok(hint.text === 'SCROLL ON' && hint.arrow === 'down', 'hint: SCROLL ON, arrow down, with a mouse', JSON.stringify(hint));
      ok(Math.abs(hint.cx - enter.cx) < 2 && Math.abs(hint.bottom - enter.bottom) < 2, 'hint: sits where CLICK TO ENTER was',
        JSON.stringify({ enter, hint }));
      const dress = ['color', 'bg', 'border', 'radius', 'font', 'size', 'pad'];
      ok(dress.every(k => hint[k] === enter[k]), 'hint: dressed like CLICK TO ENTER',
        dress.filter(k => hint[k] !== enter[k]).map(k => `${k}: ${enter[k]} vs ${hint[k]}`).join('; '));
      ok(hint.events === 'none', 'hint: clicks and taps pass through it');
      await wheel(b);
      ok(!(await b.evaluate("document.getElementById('scroll-hint').classList.contains('on')")), 'hint: goes the moment the walk moves');
      await settled(b, 'rpg-home');
      ok(await until(() => hintOn(b), 4000), 'hint: back after landing on the next section');
      const gaps = await b.evaluate(`(() => { const L = window.__r0b.hintLog, g = [];
        for (let i = 1; i < L.length; i++) if (L[i].ev === 'show' && L[i - 1].ev === 'arm') g.push(Math.round(L[i].t - L[i - 1].t));
        return g; })()`);
      ok(gaps.length >= 2 && gaps.every(g => g >= 490 && g < 1500), 'hint: shows half a second after each landing', JSON.stringify(gaps));
      await shot(b, 'flow-hint');
    } finally { b.close(); }
  },
  async hintEnd(o) {
    const b = await open(o, '/retr0bit/minimal-retro-launcher/?debug=1');
    try {
      await settled(b, 'launcher-video');
      ok(await until(() => hintOn(b), 4000), 'hint: shows on a deep link, once landed');
      // the launcher's screens share one stop: put the walk on its last screen, one step from the end
      await b.evaluate("window.__r0b.walk.jump('launcher-play')");
      await key(b, 'ArrowDown');
      ok(await settled(b, 'soon-note'), 'hint: one step down reaches the last machine', JSON.stringify(await state(b)));
      await sleep(1500);
      ok(!(await hintOn(b)), 'hint: none on the last machine, nothing below it', JSON.stringify(await state(b)));
      await key(b, 'ArrowUp');
      await settled(b, 'launcher-play');
      ok(await until(() => hintOn(b), 4000), 'hint: back when walking up from the end');
    } finally { b.close(); }
  },
  async hintPhone(o) {
    const b = await open(o, '/retr0bit/?debug=1', { width: 390, height: 844, mobile: true });
    try {
      const enter = await b.evaluate(LOOK('#enter'));
      await click(b, '#enter');
      await until(() => b.evaluate("window.__r0b.arcade.at() === 'inside' && !window.__r0b.arcade.moving()"), 10000);
      await key(b, 'ArrowDown');
      await settled(b, 'rpg-home');
      ok(await until(() => hintOn(b), 4000), 'hint (phone): shows over the full-screen machine');
      const hint = await b.evaluate(LOOK('#scroll-hint .say'));
      ok(hint.text === 'SWIPE UP' && hint.arrow === 'up', 'hint (phone): SWIPE UP, arrow up', JSON.stringify(hint));
      ok(Math.abs(hint.cx - enter.cx) < 2 && Math.abs(hint.bottom - enter.bottom) < 2, 'hint (phone): sits where TAP TO ENTER was',
        JSON.stringify({ enter, hint }));
      const top = await b.evaluate(`(() => { const z = e => +getComputedStyle(e).zIndex || 0;
        return z(document.getElementById('scroll-hint')) > z(document.querySelector('[data-step="rpg-home"]')); })()`);
      ok(top, 'hint (phone): drawn above the machine screen');
      await shot(b, 'flow-hint-phone');
    } finally { b.close(); }
  },
};
// the look of a prompt: its box, words and dress, to hold the helper against CLICK TO ENTER
const LOOK = sel => `(() => { const e = document.querySelector('${sel}'), r = e.getBoundingClientRect(), s = getComputedStyle(e);
  const a = e.querySelector('.arrow');
  return { cx: Math.round(r.x + r.width / 2), bottom: Math.round(r.bottom), text: e.textContent.trim(),
    arrow: a ? a.dataset.dir : null, events: s.pointerEvents, color: s.color, bg: s.backgroundColor,
    border: s.borderTopColor + ' ' + s.borderTopWidth, radius: s.borderTopLeftRadius, font: s.fontFamily + ' ' + s.fontWeight,
    size: s.fontSize, pad: s.padding }; })()`;
const hintOn = b => b.evaluate(`(() => { const e = document.getElementById('scroll-hint');
  return !!e && e.classList.contains('on') && +getComputedStyle(e).opacity > .5 && e.getClientRects().length > 0; })()`);
async function suiteFlow(origin) {
  console.log('\n# flow');
  const only = process.argv[3];
  for (const [name, fn] of Object.entries(FLOW)) if (!only || only === name) await fn(origin);
}

// ---- machine 1: the town ----
async function suiteRpg(origin) {
  console.log('\n# rpg');
  const b = await open(origin, '/retr0bit/?debug=1');
  const norm = "s => s.replace(/\\s+/g, ' ').trim()";
  // the hero has reached `stop` and the box has typed that screen's whole text
  const said = stop => until(() => b.evaluate(`(() => { const n = ${norm}, r = window.__r0b.rpg;
    const sec = document.querySelector('[data-step="rpg-${stop}"]'), box = sec && sec.querySelector('.typed');
    return !!r && r.current() === '${stop}' && !!box && n(box.textContent) === n(sec.querySelector('p').textContent); })()`), 20000, 200);
  try {
    await click(b, '#enter');
    await until(() => b.evaluate("window.__r0b.arcade.at() === 'inside' && !window.__r0b.arcade.moving()"), 10000);
    for (const stop of ['home', 'workshop', 'hall']) {
      await key(b, 'ArrowDown');
      await settled(b, 'rpg-' + stop);
      ok(await said(stop), `rpg: ${stop} — the hero is there and the box says the screen's text`);
      if (stop === 'hall') await shot(b, 'rpg-hall');
    }
    await key(b, 'ArrowUp');
    await settled(b, 'rpg-workshop');
    ok(await said('workshop'), 'rpg: stepping back from the hall walks the hero back to the workshop');
    await key(b, 'ArrowDown');
    await settled(b, 'rpg-hall');
    await said('hall');
    await key(b, 'ArrowDown');
    await settled(b, 'rpg-gate');
    ok(await said('gate'), 'rpg: gate — the hero is there and the box says the screen\'s text');
    ok(await b.evaluate('window.__r0b.sound.musicOn()'), 'rpg: machine 1 plays its tune');
    await sleep(700);
    await key(b, 'ArrowDown');
    ok(await until(() => b.evaluate("!window.__r0b.sound.musicOn() && window.__r0b.arcade.moving()"), 4000), 'rpg: the tune stops as you leave machine 1');
    await settled(b, 'launcher-video');
    ok(b.log.length === 0, 'rpg: no console errors', b.log.join(' | '));
  } finally { b.close(); }
}

// ---- machine 2: the launcher's video, guided demo and Play stop ----
const sec = id => `document.querySelector('[data-step="${id}"]')`;
// the walk takes one step per 650 ms; a key inside that is (rightly) ignored
async function step(b, k, id) { await sleep(700); await key(b, k); return settled(b, id); }
async function suiteLauncher(origin) {
  console.log('\n# launcher');
  const playing = "(() => { const v = document.getElementById('promo'); return !v.paused && v.currentTime > 0; })()";
  let b = await open(origin, '/retr0bit/minimal-retro-launcher/?debug=1');
  try {
    await settled(b, 'launcher-video');
    ok(await until(() => b.evaluate(visible('#start-minimal-retro-launcher')), 6000) && await b.evaluate("document.activeElement.id === 'start-minimal-retro-launcher'"),
      'launcher: a deep link shows PRESS START, focused');
    await key(b, 'Enter');
    ok(await until(() => b.evaluate(playing), 8000), 'launcher: Enter on PRESS START plays the promo');
    ok(await b.evaluate("window.__r0b.sound.unlocked()") && !(await b.evaluate(visible('#start-minimal-retro-launcher'))), 'launcher: sound on, prompt gone');
    // weather: each button swaps the playing clip
    await step(b, 'ArrowDown', 'launcher-weather');
    // the demo clips have no sound: they stay muted whatever the sound button says, so the browser always lets them play
    const clipsMuted = "[...document.querySelectorAll('video:not(#promo)')].every(v => v.muted)";
    const soundOn = !(await b.evaluate('window.__r0b.store.muted()'));
    await key(b, 'm'); await key(b, 'm');
    ok(soundOn && await b.evaluate(clipsMuted), 'launcher: with the sound on, the silent demo clips stay muted');
    let changed = 0, last = null;
    for (const w of ['windy', 'fog', 'rain', 'thunder', 'snow', 'smog', 'sunny']) {
      await click(b, `[data-step="launcher-weather"] [data-w="${w}"]`);    // a real mouse click, through the 3D screen
      await sleep(300);
      const src = await b.evaluate(`${sec('launcher-weather')}.querySelector('video.clip.on').getAttribute('src')`);
      if (src && src !== last && src.includes(w)) changed++;
      last = src;
    }
    ok(changed === 7, 'launcher: each weather button swaps the clip (mouse clicks reach the screen)', changed + '/7');
    await shot(b, 'launcher-weather');
    // the time and limit sliders scrub their strips
    for (const [id, to] of [['launcher-time', 30], ['launcher-limit', 20]]) {
      await step(b, 'ArrowDown', id);     // time comes after weather; limit after the drawer
      const s = sec(id);
      const pos = `getComputedStyle(${s}.querySelector('.sprite')).backgroundPosition`;
      const before = await b.evaluate(pos);
      await b.evaluate(`(() => { const r = ${s}.querySelector('input[type=range]'); r.value = ${to}; r.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      ok((await b.evaluate(pos)) !== before, `launcher: the ${id.split('-')[1]} slider moves the strip`, before);
      const said = await b.evaluate(`(r => [r.getAttribute('aria-valuetext'), ${s}.querySelector('output').value])(${s}.querySelector('input[type=range]'))`);
      ok(said[0] && said[0] === said[1], `launcher: the ${id.split('-')[1]} slider says its value ("${said[1]}"), not a number`, JSON.stringify(said));
      if (id === 'launcher-time') {
        await step(b, 'ArrowDown', 'launcher-palette');
        const still = `${sec('launcher-palette')}.querySelector('img.still').getAttribute('src')`;
        const seen = new Set([await b.evaluate(still)]);
        for (const p of ['amber', 'c64', 'mono', 'plasma', 'gb'])
          { await b.evaluate(`${sec('launcher-palette')}.querySelector('[data-p="${p}"]').click()`); seen.add(await b.evaluate(still)); }
        await b.evaluate(`${sec('launcher-palette')}.querySelector('[data-t]').click()`);
        seen.add(await b.evaluate(still));
        ok(seen.size === 6, 'launcher: palette buttons and the dark toggle swap the still', [...seen].join(' '));
        await step(b, 'ArrowDown', 'launcher-drawer');
        await b.evaluate(`${sec('launcher-drawer')}.querySelector('button.act').click()`);
        ok(await until(() => b.evaluate(`(() => { const v = ${sec('launcher-drawer')}.querySelector('video'); return v.currentTime > 0; })()`), 6000),
          'launcher: OPEN DRAWER plays the drawer clip');
      }
    }
    ok(await step(b, 'ArrowDown', 'launcher-play') && await b.evaluate(visible(`[data-step="launcher-play"] .qr`)), 'launcher: the QR shows on a desktop');
    await shot(b, 'launcher-play');
    await step(b, 'ArrowDown', 'soon-note');
    ok(await b.evaluate(`[...document.querySelectorAll('[data-machine="minimal-retro-launcher"] video')].every(v => v.paused)`),
      'launcher: leaving machine 2 pauses all its videos');
    // machine 3: a paper note taped over a screen that stays off
    await sleep(900);
    ok(!(await b.evaluate("window.__r0b.arcade.isOn('m3')")) && !(await b.evaluate(`${sec('soon-note')}.classList.contains('crt-on')`)),
      'soon: machine 3 stays powered off');
    ok(await b.evaluate(visible('[data-step="soon-note"] .paper')) && await b.evaluate(`(s => s.backgroundImage === 'none' && s.backgroundColor === 'rgba(0, 0, 0, 0)')(getComputedStyle(${sec('soon-note')}))`),
      'soon: the note is taped over the dark screen (the cabinet shows through)');
    await shot(b, 'soon-note');
  } finally { b.close(); }

  b = await open(origin, '/retr0bit/?debug=1');
  try {
    await click(b, '#enter');
    await until(() => b.evaluate("window.__r0b.arcade.at() === 'inside' && !window.__r0b.arcade.moving()"), 10000);
    for (const id of ['rpg-home', 'rpg-workshop', 'rpg-hall', 'rpg-gate', 'launcher-video']) { await step(b, 'ArrowDown', id); await sleep(700); }
    ok(await until(() => b.evaluate(playing), 8000) && !(await b.evaluate(visible('#start-minimal-retro-launcher'))),
      'launcher: through the doors, the promo plays at once with no PRESS START');
  } finally { b.close(); }

  b = await open(origin, '/retr0bit/minimal-retro-launcher/?debug=1', { init: "localStorage.setItem('retr0bit.muted', '1')" });
  try {
    await settled(b, 'launcher-video');
    await until(() => b.evaluate(visible('#start-minimal-retro-launcher')), 6000);
    await click(b, '#start-minimal-retro-launcher');
    ok(await until(() => b.evaluate(playing), 8000) && await b.evaluate("document.getElementById('promo').muted"),
      'launcher: muted beforehand, PRESS START plays the promo muted');
  } finally { b.close(); }

  b = await open(origin, '/retr0bit/minimal-retro-launcher/?debug=1', { width: 390, height: 844, mobile: true });
  try {
    await settled(b, 'launcher-video');
    ok(/promo-9x16\.mp4$/.test(await b.evaluate("document.getElementById('promo').getAttribute('src') || ''")), 'launcher: phones get the 9:16 promo');
    await shot(b, 'launcher-phone');
    for (const id of ['launcher-weather', 'launcher-time', 'launcher-palette', 'launcher-drawer', 'launcher-limit', 'launcher-play']) await step(b, 'ArrowDown', id);
    ok(!(await b.evaluate(visible(`[data-step="launcher-play"] .qr`))), 'launcher: no QR on a phone');
  } finally { b.close(); }
}

const SUITES = { scene: suiteScene, flow: suiteFlow, rpg: suiteRpg, launcher: suiteLauncher };
const which = process.argv[2] || 'all';
const { server, port } = await serve(0);
const origin = `http://127.0.0.1:${port}`;
try {
  for (const [name, fn] of Object.entries(SUITES)) if (which === 'all' || which === name) await fn(origin);
} catch (e) {
  ok(false, 'suite crashed', e.stack);
} finally {
  server.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
