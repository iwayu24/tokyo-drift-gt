import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { servicePlacements } from '../src/world/CityServiceKit.ts';

test('service details stay inside the existing raised blocks in both city choices', () => {
  for (const ginza of [true,false]) {
    for (const bounds of [
      { minX:149,maxX:259,minZ:-123,maxZ:-13 },
      { minX:-123,maxX:-36,minZ:36,maxZ:123 },
    ]) {
      const props = servicePlacements(bounds,ginza);
      assert.equal(props.length,4);
      for (const p of props) {
        assert.ok(p.x > bounds.minX+2 && p.x < bounds.maxX-2);
        assert.ok(p.z > bounds.minZ+2 && p.z < bounds.maxZ-2);
      }
    }
  }
  assert.deepEqual(servicePlacements({ minX:350,maxX:450,minZ:200,maxZ:250 },true),[]);
});
test('Blender GLB has its five named assemblies and requires no external buffers', () => {
  const buf = readFileSync(new URL('../public/models/city-service-kit.glb',import.meta.url));
  assert.equal(buf.readUInt32LE(0),0x46546c67);
  const gltf = JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)).toString('utf8'));
  assert.equal(new Set(gltf.scenes[0].nodes.map(i => gltf.nodes[i].name)).size,5);
  assert.ok(gltf.buffers.every(x => x.uri === undefined));
});
