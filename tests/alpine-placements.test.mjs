import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { alpinePlacements } from '../src/world/AlpinePlacements.ts';

const loop = Array.from({ length: 520 }, (_, i) => {
  const a = i * Math.PI * 2 / 520;
  return { x: 500 * Math.sin(a), y: 20, z: 500 * Math.cos(a),
    tx: Math.cos(a), tz: -Math.sin(a), isBridge: false };
});
const flat = () => 20;

test('alpine kit has one portable named mesh per role, with colour and no external files', () => {
  const file = readFileSync(new URL('../public/models/alpine-kit.glb', import.meta.url));
  const gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
  const poses = ['hakone', 'fuji'].flatMap(stage => alpinePlacements(stage, loop, 16, 0, flat));
  const roots = gltf.nodes.filter(node => node.mesh !== undefined).map(node => node.name);
  assert.equal(roots.length, 8);
  assert.deepEqual(new Set(roots), new Set(poses.map(o => o.part)));
  for (const mesh of gltf.meshes) {
    assert.equal(mesh.primitives.length, 1);
    assert.ok('COLOR_0' in mesh.primitives[0].attributes);
    assert.ok(mesh.primitives[0].extensions.KHR_draco_mesh_compression);
  }
  assert.ok(!gltf.images && gltf.buffers.every(buffer => !buffer.uri));
});


test('decorations stay on shoulders and skip bridges, water, cliffs and unrelated stages', () => {
  for (const stage of ['hakone', 'fuji']) {
    const poses = alpinePlacements(stage, loop, 16, 0, flat);
    assert.ok(poses.every(({x, z}) => Math.abs(Math.hypot(x,z) - 500) > 9));
    assert.deepEqual(alpinePlacements(stage, loop.map(p => ({ ...p, isBridge: true })), 16, 0, flat), []);
    for (const ground of [() => 1, () => 50, () => NaN]) {
      assert.deepEqual(alpinePlacements(stage, loop, 16, 0, ground), []);
    }
  }
  assert.deepEqual(alpinePlacements('tokyo', loop, 16, 0, flat), []);
  assert.deepEqual(alpinePlacements('fuji', [], 16, 0, flat), []);
});

test('kit leaves space for previous scenery, or omits it when fully occupied', () => {
  const first = alpinePlacements('fuji', loop, 16, 0, flat);
  const next = alpinePlacements('fuji', loop, 16, 0, flat, first);
  assert.ok(next.length > 0);
  for (const a of next) for (const b of first) {
    assert.ok(Math.hypot(a.x-b.x, a.z-b.z) > 5.5);
  }
});
