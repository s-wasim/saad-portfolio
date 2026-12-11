// The screen layer: an 800 x 600 HTML box mapped exactly onto the 3D screen's four corners.
import test from 'node:test';
import assert from 'node:assert/strict';
import { quadToMatrix3d } from '../../retr0bit/js/screen-layer.js';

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
