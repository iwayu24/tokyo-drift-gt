import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactShadow, createLampPoolMaterial } from '../src/render/GroundLighting.ts';

function alpha(map, u, v) {
  const { data, width, height } = map.image;
  const row = Math.round((1 - v) * height / 2 - .5);
  const col = Math.round((1 + u) * width / 2 - .5);
  return data[(row * width + col) * 4 + 3];
}

test('road cars have distinct tire contact, soft chassis, clear edges and no airborne plane', () => {
  const shadow = new ContactShadow();
  for (const [vehicleId, track, front, rear] of [
    ['ferrari', .83, 1.16, -1.50], ['formula', .98, 1.72, -1.62], ['monster', 1.46, 1.62, -1.62],
  ]) {
    shadow.update({ vehicleId, isAirborne: false });
    assert.equal(shadow.visible, true);
    const map = shadow.material.map;
    for (const z of [front, rear]) {
      for (const x of [track, -track]) assert.ok(alpha(map, x / 2.6, z / 3.4) > 190);
    }
    assert.ok(alpha(map, 0, 0) > 60);
    assert.ok(alpha(map, .99, .99) < 2);
    shadow.update({ vehicleId, isAirborne: true });
    assert.equal(shadow.visible, false);
  }
  shadow.dispose();
});

test('streetlamp spill fades smoothly, does not write depth and releases its texture', () => {
  const mat = createLampPoolMaterial();
  assert.equal(mat.depthWrite, false);
  let previous = 256;
  for (const u of [0, .25, .50, .75, .99]) {
    const value = alpha(mat.map, u, 0);
    assert.ok(value < previous);
    previous = value;
  }
  assert.equal(previous, 0);
  let disposed = false;
  mat.map.addEventListener('dispose', () => { disposed = true; });
  mat.dispose();
  assert.equal(disposed, true);
});
