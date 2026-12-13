import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ginzaRepairPoses } from '../src/world/GinzaRepairs.ts';

const roads = [-408, -272, -136, 0, 136, 272, 408];
const poses = ginzaRepairPoses(roads);
const glb = readFileSync(new URL('../public/models/ginza-repairs.glb', import.meta.url));
const gltf = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));

test('four original asphalt masks are embedded, low-poly, and linked to placed models', () => {
  assert.equal(gltf.nodes.length, 4);
  assert.deepEqual(new Set(gltf.nodes.map(n=>n.name)), new Set(poses.map(p=>p.part)));
  assert.equal(gltf.images.length, 4);
  for (const i of gltf.images) assert.ok(i.bufferView !== undefined && !i.uri);
  for (const m of gltf.materials) assert.equal(m.alphaMode, 'MASK');
  for (const m of gltf.meshes) for (const p of m.primitives) assert.equal(gltf.accessors[p.indices].count, 6);
});

test('all repairs fit inside the road surface and avoid crossings and the plaza', () => {
  const nearest = v => Math.min(...roads.map(r => Math.abs(v-r)));
  const sizes = {
    ginza_utility_cut:[2.95,5.60], ginza_cold_patch:[1.60,2.35],
    ginza_resurface_strip:[3.15,8.40], ginza_crack_mosaic:[2.80,3.50],
  };
  const counts = {};
  for (const p of poses) {
    const lane = Math.min(nearest(p.x), nearest(p.z));
    const facing = Math.min(nearest(p.x), nearest(p.z)) === nearest(p.x) ? 0 : Math.PI / 2;
    const [w,h] = sizes[p.part];
    const ext = (Math.abs(Math.cos(p.yaw-facing))*w + Math.abs(Math.sin(p.yaw-facing))*h) / 2;
    assert.ok(lane - ext > .25 && lane + ext < 12.4, JSON.stringify(p));
    assert.ok(lane + ext < 6.15 || lane - ext > 6.33, JSON.stringify(p));
    assert.ok(Math.max(nearest(p.x), nearest(p.z)) - 4.5 > 13);
    assert.ok(Math.hypot(p.x,p.z) > 40);
    assert.ok(p.y > .017 && p.y < .025);
    counts[p.part] = (counts[p.part] ?? 0) + 1;
  }
  assert.ok(Object.values(counts).every(n => n >= 16));
  assert.ok(poses.filter(p => Math.hypot(p.x-130.8, p.z+18) < 30).length >= 3);
});
