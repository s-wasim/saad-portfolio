// The page's flow. Boots the 3D arcade (or leaves the plain stacked page if it can't), then walks
// the visitor through the machines one step at a time, keeping the address, the sound, the doors
// and the HTML screens in step with the camera.
import { MACHINES } from './machines.js';
import { buildSteps, createWalk } from './steps.js';
import { startFromPath, pathForStep } from './route.js';
import { createGate, bindInput } from './input.js';
import { createMuteStore, createSound, bindMuteButton } from './sound.js';
import { createScreenLayer } from './screen-layer.js';
import { createLauncher } from './launcher.js';

const $ = s => document.querySelector(s);
const body = document.body;
const PHONE = matchMedia('(max-width: 767px), (max-height: 500px) and (pointer: coarse)');
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
const mode = () => (PHONE.matches ? 'flat' : 'overlay');
const videos = () => [...document.querySelectorAll('video')];

// sound and its button work in every mode, the stacked fallback included. Only the promo has a
// soundtrack: the demo clips stay muted, so the browser lets them play without a click.
const store = createMuteStore();
const sound = createSound({ store });
bindMuteButton($('#mute'), store, { videos: () => [$('#promo')] });

const steps = buildSteps(MACHINES);
const startId = body.dataset.start && body.dataset.start !== 'street'
  ? body.dataset.start : startFromPath(location.pathname, MACHINES).stepId;
const sections = new Map([...document.querySelectorAll('section.screen[data-step]')].map(s => [s.dataset.step, s]));
const enter = $('#enter'), foot = $('.foot');

async function boot() {
  let arcade;
  try {
    const { createArcade } = await import('./scene.js');
    arcade = await createArcade($('#arcade'), { phone: mode() === 'flat', reducedMotion: REDUCED.matches });
    if (body.classList.contains('is-fallback')) { arcade.pause(); return; }   // the head's timer gave up first: stay stacked
  } catch (err) {
    body.classList.add('is-fallback');    // the stacked page, as with JS off, plus the sound button
    console.info('retr0bit: 3D unavailable, showing the plain page —', err.message);
    return;
  }
  body.classList.add('is-3d');
  dispatchEvent(new Event('resize'));     // the canvas has a size now

  const walk = createWalk(steps, startId);
  const layer = createScreenLayer(sections, { quad: stop => arcade.screenQuad(stop), mode });
  arcade.onFrame(() => layer.update());
  const launcher = createLauncher(sections, { sound, store, arcade, mode });
  let onLauncher = false;
  let lock = true, entering = false, holdPause = false;

  const setPaused = p => {
    holdPause = p;
    if (p || document.visibilityState === 'hidden') arcade.pause(); else arcade.resume();
  };
  // the room failed to load (or stalled): leave the walk for the stacked page, every screen readable
  function toStacked(err) {
    if (body.classList.contains('is-fallback')) return;
    if (err) console.info('retr0bit: the room did not load, showing the plain page —', err.message);
    lock = true;
    arcade.pause();
    sound.music(false);
    sound.hum(false);
    videos().forEach(v => v.pause());
    stage.remove();
    layer.release();
    body.classList.remove('is-3d', 'is-flat', 'entered', 'at-end');
    body.classList.add('is-fallback');
    foot.inert = false;
  }

  const nudge = () => { enter.classList.remove('nudge'); void enter.offsetWidth; enter.classList.add('nudge'); };
  const startButton = step => sections.get(step.id)?.querySelector('.start') || null;
  // a machine with something on its screen; machine 3 ('dark') stays off behind its note
  const lit = step => !!step.machine && MACHINES.find(m => m.id === step.machine).kind !== 'dark';

  // machine 1's town: one canvas and dialogue box, moved into whichever rpg screen is showing
  const stage = document.createElement('div');
  stage.className = 'rpg-stage';
  stage.innerHTML = '<canvas class="rpg-canvas" aria-hidden="true"></canvas><div class="rpg-box"></div>';
  const image = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const rpgReady = Promise.all([image('/retr0bit/assets/rpg/tiles.png'), image('/retr0bit/assets/rpg/hero.png'), import('./rpg.js')])
    .then(([tiles, hero, { createRpg }]) => createRpg(stage.querySelector('canvas'), {
      art: { tiles, hero }, dialog: stage.querySelector('.rpg-box'), sound, reducedMotion: REDUCED.matches }));
  rpgReady.catch(err => console.info('retr0bit: the town did not load —', err.message));

  function show(step, { travelled = false } = {}) {
    body.classList.toggle('entered', step.id !== 'street' || arcade.at() !== 'street');
    const el = step.machine ? sections.get(step.id) : null;
    if (el) {
      if (step.machine === 'retr0bit') el.append(stage);
      layer.show(step.id, step.stop);
      if (lit(step)) { el.classList.remove('crt-on'); void el.offsetWidth; el.classList.add('crt-on'); }
      if (step.machine === 'retr0bit') rpgReady.then(rpg => rpg.show(step.screen, { instant: travelled }), () => {});
    } else layer.hide();
    // PRESS START: only on an app's machine, and only until sound has been allowed by a click
    document.querySelectorAll('.start').forEach(b => { b.hidden = !(el && el.contains(b) && !sound.unlocked()); });
    if (step.machine) arcade.setStartLit(step.stop, !!startButton(step) && !startButton(step).hidden);
    if (step.id === 'rpg-gate') launcher.prefetch();
    sound.music(step.machine === 'retr0bit' && document.visibilityState !== 'hidden');   // machine 1's tune
    const nowLauncher = step.machine === 'minimal-retro-launcher';
    if (onLauncher && !nowLauncher) launcher.leave();
    onLauncher = nowLauncher;
    if (nowLauncher) launcher.enter(step.id);
    history.replaceState(history.state, '', pathForStep(step, MACHINES) + location.search + location.hash);
    const last = step === steps[steps.length - 1];
    body.classList.toggle('at-end', last);
    foot.inert = !last;
    setPaused(mode() === 'flat' && !!step.machine);
  }

  async function arrive(from, to) {
    const travel = from.stop !== to.stop || arcade.at() !== to.stop;
    if (from.machine === 'retr0bit' && to.machine !== 'retr0bit') sound.music(false);   // the tune ends as you walk away
    if (lit(from) && from.stop !== to.stop) {
      sound.play('power-down');
      arcade.setPower(from.stop, false);
      arcade.setStartLit(from.stop, false);
    }
    if (travel) {
      layer.hide();
      setPaused(false);
      try {
        if (from.stop === 'street' && arcade.doors() < 1) { sound.play('bell'); await arcade.setDoors(true); }
        await arcade.goTo(to.stop);
      } catch (err) { toStacked(err); walk.settle(); return; }
      if (to.stop === 'street') await arcade.setDoors(false);
      if (lit(to)) { arcade.setPower(to.stop, true); sound.play('crt-on'); }
    } else if (to.machine) sound.play('step');
    show(to, { travelled: travel });
    walk.settle();
  }

  async function onStep(dir) {
    if (lock) return;
    const from = walk.current();
    const r = walk.request(dir);
    if (r.blocked === 'doors' && !entering) nudge();
    if (r.step) await arrive(from, r.step);
  }

  enter.addEventListener('click', async () => {
    if (entering || walk.current().id !== 'street' || arcade.at() !== 'street') return;
    entering = true;
    sound.unlock();
    sound.play('door');
    sound.play('bell');
    sound.hum(true);
    body.classList.add('entered');
    try {
      await arcade.setDoors(true);
      await arcade.goTo('inside');
      walk.unlock();
    } catch (err) { toStacked(err); }
    entering = false;
  });
  // PRESS START: machine 2's promo starts with the sound (the prompt stays if the browser refuses)
  $('#start-minimal-retro-launcher').addEventListener('click', () => launcher.start());

  arcade.interior.catch(toStacked);
  // screen readers: the plain page, read from its first screen
  $('#plain').addEventListener('click', () => {
    toStacked();
    const content = $('#content');
    content.tabIndex = -1;
    content.focus();
  });
  bindInput(window, createGate(), onStep);
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') arcade.look(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1);
  });
  document.documentElement.addEventListener('pointerleave', () => arcade.look(0, 0));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      arcade.pause();
      videos().forEach(v => v.pause());
      sound.music(false);
    } else {
      sound.music(walk.current().machine === 'retr0bit');
      if (!holdPause) arcade.resume();
      if (arcade.moving()) arcade.goTo(walk.current().stop, { instant: true });   // land, then settle
    }
  });
  const onMode = () => {
    if (body.classList.contains('is-fallback')) return;
    const flat = mode() === 'flat';
    body.classList.toggle('is-flat', flat);
    enter.textContent = flat ? 'TAP TO ENTER' : 'CLICK TO ENTER';
    if (!lock && !arcade.moving()) setPaused(flat && !!walk.current().machine);
    layer.update();
  };
  addEventListener('resize', onMode);
  onMode();

  if (new URLSearchParams(location.search).get('debug') === '1') {
    rpgReady.then(rpg => { window.__r0b.rpg = rpg; }, () => {});
    window.__r0b = {
      walk, arcade, sound, store, launcher,
      state: () => ({ step: walk.current().id, doors: arcade.doors(), mode: mode(), muted: store.muted(),
        unlocked: sound.unlocked(), paused: arcade.paused() }),
    };
  }

  // arriving on a machine's own address: already inside, walking up to it
  const first = walk.current();
  if (first.id !== 'street') {
    body.classList.add('entered');
    try {
      await arcade.setDoors(true, { instant: true });
      await arcade.goTo('inside', { instant: true });
      await arcade.goTo(first.stop, { duration: 1.5 });
    } catch (err) { toStacked(err); return; }
    if (lit(first)) { arcade.setPower(first.stop, true); sound.play('crt-on'); }
  }
  show(first);
  lock = false;
}

boot();
