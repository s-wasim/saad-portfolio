// The screen layer: an 800 x 600 HTML box mapped exactly onto the 3D screen's four corners.
import test from 'node:test';
import assert from 'node:assert/strict';
import { quadToMatrix3d, createScreenLayer } from '../../retr0bit/js/screen-layer.js';

const apply = (css, [x, y]) => {
  const m = css.match(/[-\d.e]+/g).map(Number).slice(-16); // column-major
  const X = m[0] * x + m[4] * y + m[12], Y = m[1] * x + m[5] * y + m[13], W = m[3] * x + m[7] * y + m[15];
  return [X / W, Y / W];
};

test('corners land on the quad', () => {
  const q = [[100, 80], [520, 120], [500, 430], [90, 400]];
  const css = quadToMatrix3d(800, 600, q);
  [[0, 0], [800, 0], [800, 600], [0, 600]].forEach((p, i) => {
    const [x, y] = apply(css, p);
    assert.ok(Math.abs(x - q[i][0]) < 1e-6 && Math.abs(y - q[i][1]) < 1e-6, `corner ${i}: ${x},${y}`);
  });
});

test('identity for an unmoved box', () =>
  assert.match(quadToMatrix3d(800, 600, [[0, 0], [800, 0], [800, 600], [0, 600]]), /^matrix3d\(1, ?0, ?0, ?0, ?0, ?1,/));

test('a scaled and shifted box', () => {
  const css = quadToMatrix3d(800, 600, [[10, 20], [410, 20], [410, 320], [10, 320]]);
  assert.deepEqual(apply(css, [400, 300]).map(v => Math.round(v * 1e6) / 1e6), [210, 170]);
});

test('release puts every screen back in the page: shown, reachable, untransformed', () => {
  const fake = () => ({ hidden: false, inert: false, style: { transform: '' }, cls: new Set(), classList: { remove(c) { this.owner.cls.delete(c); }, add(c) { this.owner.cls.add(c); } } });
  const sections = new Map(['a', 'b', 'c'].map(id => { const s = fake(); s.classList.owner = s; return [id, s]; }));
  const layer = createScreenLayer(sections, { quad: () => [[0, 0], [10, 0], [10, 10], [0, 10]], mode: () => 'overlay' });
  layer.show('b', 'm1');
  sections.get('b').classList.add('crt-on');
  assert.ok(sections.get('a').hidden && sections.get('a').inert && sections.get('b').style.transform);
  layer.release();
  for (const s of sections.values()) {
    assert.equal(s.hidden, false); assert.equal(s.inert, false);
    assert.equal(s.style.transform, ''); assert.ok(!s.cls.has('crt-on'));
  }
  assert.equal(layer.active(), null);
});
