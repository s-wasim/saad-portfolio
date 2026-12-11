// The input gate: one step per gesture, whatever the wheel, trackpad, keys or finger send.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGate } from '../../retr0bit/js/input.js';

const stream = (g, t0, dys, gap = 16) => dys.map((dy, i) => g.feed({ kind: 'wheel', dy, t: t0 + i * gap }));
const decay = (n, a = 30) => Array.from({ length: n }, (_, i) => a * 0.95 ** i);

test('momentum fires once', () => {
  const g = createGate();
  assert.deepEqual(stream(g, 0, decay(120)).filter(Boolean), [1]);
});

test('pause then new gesture', () => {
  const g = createGate();
  stream(g, 0, decay(40));
  assert.deepEqual(stream(g, 40 * 16 + 200 + 700, decay(20)).filter(Boolean), [1]);
});

test('fresh swipe during momentum', () => {
  const g = createGate();
  stream(g, 0, decay(50)); // still decaying at t=784
  assert.deepEqual(stream(g, 800, [4, 40, 45]).filter(Boolean), [1]);
});

test('reverse', () => {
  const g = createGate();
  stream(g, 0, decay(10));
  assert.deepEqual(stream(g, 1200, decay(10, -30)).filter(Boolean), [-1]);
});

test('keys and cooldown', () => {
  const g = createGate();
  assert.equal(g.feed({ kind: 'key', key: 'ArrowDown', t: 0 }), 1);
  assert.equal(g.feed({ kind: 'key', key: 'PageDown', t: 300 }), 0);
  assert.equal(g.feed({ kind: 'key', key: 'PageUp', t: 700 }), -1);
  assert.equal(g.feed({ kind: 'key', key: 'x', t: 2000 }), 0);
});

test('short swipe ignored', () => {
  const g = createGate();
  assert.equal(g.feed({ kind: 'swipe', dy: 30, t: 0 }), 0);
  assert.equal(g.feed({ kind: 'swipe', dy: -80, t: 10 }), -1);
});
