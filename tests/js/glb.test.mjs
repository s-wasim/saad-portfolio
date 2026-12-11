// The GLB contract the 3D page binds to: node names, materials, baked lightmaps, budgets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';

const A = 'retr0bit/assets/';
const glb = f => {
  const b = readFileSync(A + f);
  assert.equal(b.readUInt32LE(0), 0x46546c67, f + ' is not a GLB');
  const len = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + len).toString('utf8'));
};
const street = existsSync(A + 'arcade-street.glb') ? glb('arcade-street.glb') : { nodes: [] };
const interior = existsSync(A + 'arcade-interior.glb') ? glb('arcade-interior.glb') : { nodes: [] };
const names = j => new Set((j.nodes || []).map(n => n.name));
const materials = (...js) => js.flatMap(j => (j.materials || []).map(m => m.name));
const lightmapped = (...js) => js.flatMap(j => (j.nodes || []).filter(n => n.mesh !== undefined && n.extras?.lightmap)
  .map(n => ({ name: n.name, lightmap: n.extras.lightmap, prims: j.meshes[n.mesh].primitives })));
const size = f => statSync(f).size;
const dirSize = d => readdirSync(d).reduce((s, f) => s + size(d + '/' + f), 0);

const STREET = ['Storefront', 'Door_L', 'Door_R', 'Logo_Front', 'Cam_street', 'Cam_street_look', 'Cam_inside', 'Cam_inside_look'];
const INTERIOR = ['Room', 'Machine_1', 'Machine_2', 'Machine_3', 'Screen_1', 'Screen_2', 'Screen_3', 'Logo_Back',
  'Cam_m1', 'Cam_m1_look', 'Cam_m2', 'Cam_m2_look', 'Cam_m3', 'Cam_m3_look', 'Cam_mid', 'Cam_mid_look'];

test('street nodes', () => assert.deepEqual(STREET.filter(n => !names(street).has(n)), []));
test('interior nodes', () => assert.deepEqual(INTERIOR.filter(n => !names(interior).has(n)), []));
test('px materials have textures', () => {
  const px = materials(street, interior).filter(m => m.startsWith('px_'));
  assert.ok(px.length >= 10, 'expected the pixel-art materials, got ' + px.length);
  for (const m of px) assert.ok(existsSync(`${A}tex/${m.slice(3)}.png`), m);
});
test('glow materials stay comfortable', () => {
  for (const j of [street, interior]) for (const m of j.materials || [])
    if (m.name.startsWith('glow_')) assert.ok((m.extras?.boost ?? 1) <= 1.35, m.name);
});
test('lightmapped meshes', () => {
  const lm = lightmapped(street, interior);
  assert.ok(lm.length >= 5, 'expected street, room and three cabinets to be baked, got ' + lm.length);
  for (const { name, lightmap, prims } of lm) {
    for (const p of prims) assert.ok('TEXCOORD_1' in p.attributes, name + ' has no lightmap UVs');
    assert.ok(existsSync(A + lightmap), name + ': ' + lightmap);
  }
});
test('no embedded images', () => assert.equal((street.images ?? []).length + (interior.images ?? []).length, 0));
test('budgets', () => {
  assert.ok(size(A + 'arcade-interior.glb') <= 1.5e6, 'interior ' + size(A + 'arcade-interior.glb'));
  assert.ok(dirSize(A + 'lm') <= 1.5e6, 'lightmaps ' + dirSize(A + 'lm'));
});
