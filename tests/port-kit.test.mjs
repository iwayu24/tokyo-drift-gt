import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { portPlacements } from '../src/world/PortKit.ts';

const bytes = readFileSync(new URL('../public/models/port-kit.glb', import.meta.url));
const glb = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
const samples = Array.from({ length: 520 }, (_, i) => ({ x: 7.32 * i, y: 16, z: 0, tx: 1, tz: 0 }));
const bay = portPlacements('wangan', samples);
const arena = portPlacements('stunt', []);
test('port pack covers static and rotating components, all compressed', () => {
  const expected = new Set([...bay, ...arena].map(p => p.part));
  expected.add('arena_wheel_bearing').add('arena_wheel_cabin');
  assert.equal(expected.size, 11);
  assert.deepEqual(new Set(glb.nodes.map(n => n.name)), expected);
  for (const mesh of glb.meshes) for (const primitive of mesh.primitives)
    assert.ok(primitive.extensions.KHR_draco_mesh_compression);
});
test('Wangan placement guards spline size, approach, arch and pier indices', () => {
  assert.deepEqual(portPlacements('wangan', []), []);
  for (const p of bay) {
    const index = Math.round(p.x / 7.32);
    if (p.part === 'port_bridge_joint') assert.equal(index % 8, 0);
    if (p.part === 'port_escape_gallery') {
      assert.ok(Math.abs(p.z) - 1.57 > 10);
      assert.notEqual(index % 3, 0);
    }
    if (p.part === 'port_etc_gate') assert.equal(p.yaw, -Math.PI / 2);
    if (['port_quay_crane','port_freight_box'].includes(p.part)) {
      const radius = p.z > 0 ? Math.hypot(p.x - 860, p.z - 440) : Math.hypot(p.x + 860, p.z + 380);
      assert.ok(radius < 140);
    }
  }
});
test('only matching ramps are braced, strips avoid the centre of the runway', () => {
  const braces = arena.filter(p => p.part === 'arena_ramp_truss');
  assert.equal(braces.length, 4);
  for (const p of braces) assert.equal(Math.hypot(p.x, p.z), 38);
  for (const p of arena.filter(p => p.part === 'arena_landing_strip'))
    assert.ok(Math.min(Math.abs(p.x), Math.abs(p.z)) > 6);
});
