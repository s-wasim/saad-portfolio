// Machine 1: the town's layout, the hero's paths, and the dialogue pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TOWN, pathBetween, paginate, walkPose } from '../../retr0bit/js/rpg.js';

test('the town is 40 x 15 with four doors on one road, left to right', () => {
  assert.equal(TOWN.tiles.length, TOWN.h);
  TOWN.tiles.forEach(row => assert.equal(row.length, TOWN.w));
  const xs = ['home', 'workshop', 'hall', 'gate'].map(k => TOWN.doors[k][0]);
  assert.deepEqual([...xs].sort((a, b) => a - b), xs);
  new Set(Object.values(TOWN.doors).map(d => d[1])).size === 1 || assert.fail('doors on different rows');
});

test('paths stay on walkable tiles and connect', () => {
  const p = pathBetween(TOWN, TOWN.doors.home, TOWN.doors.gate);
  assert.deepEqual(p[0], TOWN.doors.home);
  assert.deepEqual(p.at(-1), TOWN.doors.gate);
  p.forEach(([x, y], i) => {
    assert.ok('.,'.includes(TOWN.tiles[y][x]), `tile ${x},${y} is '${TOWN.tiles[y][x]}'`);
    if (i) assert.equal(Math.abs(x - p[i - 1][0]) + Math.abs(y - p[i - 1][1]), 1);
  });
});

test('a path to where you stand is just that tile', () =>
  assert.deepEqual(pathBetween(TOWN, TOWN.doors.hall, TOWN.doors.hall), [TOWN.doors.hall]));

test('paginate', () => {
  const text = 'Every Retr0Bit app is drawn in pixels and kept small.';
  const pages = paginate(text, 20, 2);
  pages.forEach(pg => pg.split('\n').forEach(l => assert.ok(l.length <= 20, l)));
  assert.equal(pages.join(' ').replace(/\n/g, ' '), text);
});

test('paginate splits only words longer than a line', () => {
  const pages = paginate('a supercalifragilistic b', 8, 3);
  assert.ok(pages.join('\n').split('\n').every(l => l.length <= 8));
  assert.ok(pages[0].startsWith('a\n'));
});

test('walkPose: a frame stamped just before the walk began stands at the start (no index -1)', () => {
  const path = [[4, 8], [5, 8], [6, 8]];
  const p = walkPose(path, -0.03);
  assert.deepEqual(p.pos, [4, 8]);
  assert.deepEqual(p.tile, [4, 8]);
  assert.equal(p.done, false);
});

test('walkPose: between tiles, facing the way it goes; done at the end', () => {
  const path = [[4, 8], [5, 8], [5, 7]];
  const p = walkPose(path, 0.5);
  assert.deepEqual(p.pos, [4.5, 8]);
  assert.equal(p.dir, 'right');
  const q = walkPose(path, 1.5);
  assert.equal(q.dir, 'up');
  assert.equal(walkPose(path, 2).done, true);
  assert.deepEqual(walkPose(path, 9).pos, [5, 7]);
});
