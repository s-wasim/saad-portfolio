// The walk: which steps exist, in what order, and which address each one lives at.
// Run from the repo root:  node --test 'tests/js/*.test.mjs'
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACHINES } from '../../retr0bit/js/machines.js';
import { buildSteps, createWalk } from '../../retr0bit/js/steps.js';
import { startFromPath, pathForStep } from '../../retr0bit/js/route.js';

const IDS = ['street', 'rpg-home', 'rpg-workshop', 'rpg-hall', 'rpg-gate', 'launcher-video', 'launcher-weather',
  'launcher-time', 'launcher-palette', 'launcher-drawer', 'launcher-limit', 'launcher-play', 'soon-note'];

test('steps in walk order', () => assert.deepEqual(buildSteps(MACHINES).map(s => s.id), IDS));

test('stops', () => {
  const s = Object.fromEntries(buildSteps(MACHINES).map(x => [x.id, x.stop]));
  assert.equal(s.street, 'street');
  assert.equal(s['rpg-gate'], 'm1');
  assert.equal(s['launcher-play'], 'm2');
  assert.equal(s['soon-note'], 'm3');
});

test('walk gating', () => {
  const w = createWalk(buildSteps(MACHINES));
  assert.deepEqual(w.request(1), { blocked: 'doors' });
  assert.deepEqual(w.request(-1), { blocked: 'start' });
  w.unlock();
  assert.equal(w.request(1).step.id, 'rpg-home');
  assert.deepEqual(w.request(1), { blocked: 'busy' });
  w.settle();
  assert.equal(w.request(-1).step.id, 'street');
  w.settle();
  w.jump('soon-note');
  assert.deepEqual(w.request(1), { blocked: 'end' });
});

test('deep link unlocks', () => {
  const w = createWalk(buildSteps(MACHINES), 'launcher-video');
  assert.ok(w.unlocked());
  assert.equal(w.current().id, 'launcher-video');
});

test('routes', () => {
  for (const p of ['/retr0bit/', '/retr0bit', '/retr0bit/index.html', '/retr0bit/nope/'])
    assert.deepEqual(startFromPath(p, MACHINES), { stepId: 'street', deepLink: false });
  for (const p of ['/retr0bit/minimal-retro-launcher/', '/retr0bit/minimal-retro-launcher',
    '/retr0bit/minimal-retro-launcher/index.html'])
    assert.deepEqual(startFromPath(p, MACHINES), { stepId: 'launcher-video', deepLink: true });
  const by = Object.fromEntries(buildSteps(MACHINES).map(s => [s.id, pathForStep(s, MACHINES)]));
  assert.equal(by['rpg-hall'], '/retr0bit/');
  assert.equal(by['launcher-limit'], '/retr0bit/minimal-retro-launcher/');
  assert.equal(by['soon-note'], '/retr0bit/');
});
