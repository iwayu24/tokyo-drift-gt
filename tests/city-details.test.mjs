import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detailPoses } from '../src/world/CityDetailKit.ts';

const glb = readFileSync(new URL('../public/models/city-details.glb', import.meta.url));
const model = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));

for (const ginza of [false, true]) {
  test((ginza ? 'Ginza' : 'Tokyo') + ' props stay on paving with no overlapping footprints', () => {
    const poses = detailPoses(ginza);
    assert.equal(poses.size, ginza ? 11 : 9);
    const bounds = [];
    for (const [id, rows] of poses) {
      const group = model.nodes.find(n => n.name === id);
      assert.ok(group?.children?.length, id);
      const radii = [0, 0];
      for (const index of group.children) {
        const node = model.nodes[index];
        assert.equal(node.translation, undefined);
        assert.equal(node.rotation, undefined);
        assert.equal(node.scale, undefined);
        for (const p of model.meshes[node.mesh].primitives) {
          const { min, max } = model.accessors[p.attributes.POSITION];
          for (const a of [0, 2]) radii[a / 2] = Math.max(radii[a / 2], -min[a], max[a]);
        }
      }
      for (const [x,z,yaw] of rows) {
        const [w,d] = Math.abs(Math.sin(yaw)) > .5 ? [...radii].reverse() : radii;
        const east = ginza && x > 136;
        const curb = ginza ? (east ? 149 : 123) : Math.sign(x) * 36;
        assert.ok(Math.abs(x - curb) > w + .42 && Math.abs(x - curb) + w < 3.2, id);
        assert.ok(Math.abs(z) - d > (east ? 13 : 36) && Math.abs(z) + d < 123, id);
        for (const b of bounds) {
          assert.ok(Math.abs(x-b.x) > w+b.w || Math.abs(z-b.z) > d+b.d, id + ' overlaps ' + b.id);
        }
        bounds.push({x,z,w,d,id});
      }
    }
    assert.equal(bounds.length, ginza ? 38 : 34);
  });
}
