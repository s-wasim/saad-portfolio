// The input gate: one step per gesture, whatever the wheel, trackpad, keys or finger send.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGate, scrollRoom } from '../../retr0bit/js/input.js';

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

test('momentum with one coalesced event (a missed frame sums two deltas) still fires once', () => {
  // the reviewer's stream: 60 * 0.955^i every 16 ms, with the two deltas at ~704 ms arriving as one
  const g = createGate();
  const d = Array.from({ length: 120 }, (_, i) => 60 * 0.955 ** i);
  const fired = [];
  for (let i = 0, t = 0; i < d.length; i++, t += 16) {
    if (i === 44) { fired.push(g.feed({ kind: 'wheel', dy: d[44] + d[45], t: t + 16 })); i++; t += 16; continue; }
    fired.push(g.feed({ kind: 'wheel', dy: d[i], t }));
  }
  assert.deepEqual(fired.filter(Boolean), [1]);
});

test('momentum with three deltas coalesced still fires once', () => {
  const g = createGate();
  const d = Array.from({ length: 120 }, (_, i) => 60 * 0.955 ** i);
  const fired = [];
  for (let i = 0, t = 0; i < d.length; i++, t += 16) {
    if (i === 50) { fired.push(g.feed({ kind: 'wheel', dy: d[50] + d[51] + d[52], t: t + 32 })); i += 2; t += 32; continue; }
    fired.push(g.feed({ kind: 'wheel', dy: d[i], t }));
  }
  assert.deepEqual(fired.filter(Boolean), [1]);
});

// a fake element tree: { oy, sh, ch, st } = overflow-y, scrollHeight, clientHeight, scrollTop
const box = (o, parent = null) => ({ nodeType: 1, parentElement: parent, scrollHeight: o.sh ?? 0, clientHeight: o.ch ?? 0, scrollTop: o.st ?? 0, oy: o.oy ?? 'visible' });
const style = n => ({ overflowY: n.oy });

test('scrollRoom: a long screen scrolled to the top has room down, not up', () => {
  const screen = box({ oy: 'auto', sh: 1200, ch: 800, st: 0 });
  const p = box({}, screen);
  assert.equal(scrollRoom(p, 1, style), true);
  assert.equal(scrollRoom(p, -1, style), false);
});

test('scrollRoom: at the bottom it has room up only; a screen that fits has none', () => {
  const end = box({ oy: 'auto', sh: 1200, ch: 800, st: 400 });
  assert.equal(scrollRoom(end, 1, style), false);
  assert.equal(scrollRoom(end, -1, style), true);
  const fits = box({ oy: 'auto', sh: 800, ch: 800 });
  assert.equal(scrollRoom(box({}, fits), 1, style), false);
  assert.equal(scrollRoom(box({ oy: 'hidden', sh: 1200, ch: 800 }), 1, style), false);
});

test('a flick that scrolled a screen does not step when it reaches the end; a new one after a pause does', () => {
  const g = createGate();
  const d = decay(60, 40);
  const fired = d.map((dy, i) => i < 20 ? g.feed({ kind: 'scroll', dy, t: i * 16 }) : g.feed({ kind: 'wheel', dy, t: i * 16 }));
  assert.deepEqual(fired.filter(Boolean), []);
  assert.deepEqual(stream(g, 60 * 16 + 400, decay(10)).filter(Boolean), [1]);
});
