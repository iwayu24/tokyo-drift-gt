import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { mountainPlacements } from '../src/world/MountainPlacements.ts';

const loop = Array.from({ length: 520 }, (_, i) => {
  const a = i * Math.PI * 2 / 520;
  return { x: 500 * Math.sin(a), y: 20, z: 500 * Math.cos(a),
    tx: Math.cos(a), tz: -Math.sin(a), isBridge: false };
});
const flat = () => 20;

test('mountain kit has one portable named mesh per role, with colour and no external files', () => {
  const file = readFileSync(new URL('../public/models/mountain-kit.glb', import.meta.url));
  const gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
  const poses = ['hakone', 'fuji'].flatMap(stage => mountainPlacements(stage, loop, 16, 0, flat));
  const roots = gltf.nodes.filter(node => node.mesh !== undefined).map(node => node.name);
  assert.equal(roots.length, 5);
  assert.deepEqual(new Set(roots), new Set(poses.map(o => o.part)));
  for (const mesh of gltf.meshes) {
    assert.equal(mesh.primitives.length, 1);
    assert.ok('COLOR_0' in mesh.primitives[0].attributes);
    assert.ok(mesh.primitives[0].extensions.KHR_draco_mesh_compression);
  }
  assert.ok(!gltf.images && gltf.buffers.every(buffer => !buffer.uri));
});

test('the sole 1 km marker follows arc length from spawn, including wraparound', () => {
  const markers = mountainPlacements('hakone', loop, 16, 490, flat).filter(p => p.part === 'hakone_km1');
  assert.equal(markers.length, 1);
  const { x, z } = markers[0];
  const angle = (Math.atan2(x, z) - 490 * 2 * Math.PI / 520 + 2 * Math.PI) % (2 * Math.PI);
  assert.ok(Math.abs(angle * 500 - 1000) < .5);
});

test('decorations stay on shoulders and skip bridges, water, cliffs and unrelated stages', () => {
  for (const stage of ['hakone', 'fuji']) {
    const poses = mountainPlacements(stage, loop, 16, 0, flat);
    assert.ok(poses.every(({x, z}) => Math.abs(Math.hypot(x,z) - 500) > 9));
    assert.deepEqual(mountainPlacements(stage, loop.map(p => ({ ...p, isBridge: true })), 16, 0, flat), []);
    for (const ground of [() => 1, () => 50, () => NaN]) {
      assert.deepEqual(mountainPlacements(stage, loop, 16, 0, ground), []);
    }
  }
  assert.deepEqual(mountainPlacements('tokyo', loop, 16, 0, flat), []);
  assert.deepEqual(mountainPlacements('fuji', [], 16, 0, flat), []);
});
