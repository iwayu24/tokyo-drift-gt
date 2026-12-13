import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { buildStorefront, SHOP_CEILING } from '../src/world/Storefront.ts';
import { CityArchitecture } from '../src/world/CityArchitecture.ts';

test('recesses both doors behind the glass and keeps the display inside each lot', () => {
  const m = Object.fromEntries(['frame', 'metal', 'stone', 'lamp', 'bronze', 'leather', 'glass', 'linen']
    .map(name => [name, name]));
  for (const roadX of [-1, 1]) for (const roadZ of [-1, 1]) for (const shape of [.1, .5, .9]) {
    const p = { x: 23, z: -54, roadX, roadZ };
    const panes = [];
    buildStorefront(p, 34, 42, shape, m, (mat, x, y, z, w, h, d) => {
      assert.ok([x, y, z, w, h, d].every(Number.isFinite));
      assert.ok(w > 0 && h > 0 && d > 0);
      if (y > SHOP_CEILING - .04) return; // canopy projects out over the pavement
      assert.ok(Math.abs(x - p.x) + w / 2 <= 17.001);
      assert.ok(Math.abs(z - p.z) + d / 2 <= 21.001);
      if (mat === m.glass) panes.push(w < d ? 17 - roadX * (x - p.x) : 21 - roadZ * (z - p.z));
    });
    assert.equal(panes.filter(inset => inset > 1).length, 2);
    assert.equal(panes.filter(inset => inset > 0 && inset < .2).length, 8);
  }
});

test('only Ginza shops use transparent, instanced, non-shadow-casting glazing', () => {
  for (const ginza of [false, true]) {
    const sink = { root: new THREE.Group(), geometries: [], materials: [], emissives: [] };
    const facades = Array.from({length: 4}, () => new THREE.MeshStandardMaterial());
    const city = new CityArchitecture(sink, facades, [], ginza);
    city.block(149, 259, -123, -13);
    city.flush();
    const panes = sink.root.children.filter(mesh => mesh.material.transparent);
    assert.equal(panes.length, ginza ? 1 : 0);
    if (ginza) {
      assert.equal(panes[0].count, 40);
      assert.equal(panes[0].castShadow, false);
      assert.equal(panes[0].material.depthWrite, false);
      assert.ok(!sink.emissives.includes(panes[0].material));
    }
  }
});
