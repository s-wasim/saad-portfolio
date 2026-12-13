// The scroll helper: shows HINT_MS after landing on a section, never while walking.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HINT_MS, hintText, createHint } from '../../retr0bit/js/hint.js';

/** A stand-in element and clock: timers run only when the test advances time. */
function rig() {
  const cls = new Set();
  const el = { classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) } };
  let now = 0, id = 0;
  const due = new Map();
  const timers = {
    setTimeout: (fn, ms) => { due.set(++id, { at: now + ms, fn }); return id; },
    clearTimeout: t => { due.delete(t); },
  };
  const advance = ms => {
    now += ms;
    for (const [t, d] of [...due]) if (d.at <= now) { due.delete(t); d.fn(); }
  };
  return { el, timers, advance, on: () => cls.has('on') };
}

test('the helper waits half a second', () => {
  assert.equal(HINT_MS, 500);
});

test('arm shows it after HINT_MS, not before', () => {
  const r = rig();
  const h = createHint(r.el, { timers: r.timers });
  h.arm();
  r.advance(HINT_MS - 1);
  assert.equal(r.on(), false);
  r.advance(1);
  assert.equal(r.on(), true);
  assert.equal(h.shown(), true);
});

test('hide takes it away at once and cancels a pending show', () => {
  const r = rig();
  const h = createHint(r.el, { timers: r.timers });
  h.arm();
  r.advance(HINT_MS);
  h.hide();
  assert.equal(r.on(), false);
  h.arm();
  r.advance(200);
  h.hide();            // the visitor moved on before it showed
  r.advance(HINT_MS);
  assert.equal(r.on(), false);
});

test('arming again restarts the wait: it shows HINT_MS after the latest landing', () => {
  const r = rig();
  const h = createHint(r.el, { timers: r.timers });
  h.arm();
  r.advance(300);
  h.arm();
  r.advance(300);
  assert.equal(r.on(), false);
  r.advance(200);
  assert.equal(r.on(), true);
});

test('arming while shown hides it, then shows it again after the wait', () => {
  const r = rig();
  const h = createHint(r.el, { timers: r.timers });
  h.arm();
  r.advance(HINT_MS);
  h.arm();
  assert.equal(r.on(), false);
  r.advance(HINT_MS);
  assert.equal(r.on(), true);
});

test('the wording follows the input: scroll with a mouse, swipe with a finger', () => {
  assert.equal(hintText(false), 'SCROLL ON');
  assert.equal(hintText(true), 'SWIPE UP');
});

test('a listener hears every arm, show and hide, for the debug log', () => {
  const r = rig();
  const heard = [];
  const h = createHint(r.el, { timers: r.timers, onChange: ev => heard.push(ev) });
  h.arm();
  r.advance(HINT_MS);
  h.hide();
  assert.deepEqual(heard, ['arm', 'show', 'hide']);
});
