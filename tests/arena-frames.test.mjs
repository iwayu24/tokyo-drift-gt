import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arenaFramePlacements } from '../src/world/ArenaFrames.ts';

const bytes = readFileSync(new URL('../public/models/arena-frames.glb', import.meta.url));
const glb = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
const corner = { width: 9.5, length: 22, height: 7.2, x: -120, z: -120, baseY: 0, heading: Math.PI/4 };
const vault = { width: 10, length: 26, height: 9.5, x: 95, z: 220, baseY: 0, heading: Math.PI };
test('Odaiba outer supports inherit their deck transforms and ignore mismatched profiles', () => {
  const raised = { ...vault, baseY: 5 };
  const centre = { ...corner, width: 11, length: 24, height: 8.6 };
  const poses = arenaFramePlacements([corner, raised, centre, { ...corner, width: 10 }, { ...vault, height: 8 }]);
  assert.deepEqual(poses, [
    { part: 'arena_diagonal_frame', x: -120, z: -120, y: 0, yaw: Math.PI/4 },
    { part: 'arena_vault_frame', x: 95, z: 220, y: 5, yaw: Math.PI },
  ]);
});

test('compressed frame meshes stay below the lip with a tight perimeter and correct pivot', () => {
  assert.equal(glb.nodes.length, 2);
  for (const ramp of [corner, vault]) {
    const [{ part }] = arenaFramePlacements([ramp]);
    const node = glb.nodes.find(n => n.name === part);
    assert.deepEqual(node.extras, { deck_width_m:ramp.width, deck_length_m:ramp.length,
      deck_height_m:ramp.height, launch_axis:'-Y' });
    const bounds = glb.meshes[node.mesh].primitives.map(p => {
      assert.ok(p.extensions.KHR_draco_mesh_compression);
      return glb.accessors[p.attributes.POSITION];
    });
    assert.equal(Math.min(...bounds.map(b=>b.min[1])), 0);
    assert.ok(Math.max(...bounds.map(b=>b.max[2])) > ramp.length/2);
    for (const {min, max} of bounds) {
      assert.ok(min[0] >= -ramp.width/2-.27 && max[0] <= ramp.width/2+.27);
      assert.ok(max[1] <= ramp.height-.2);
      assert.ok(min[2] > -ramp.length/2 && max[2] <= ramp.length/2+.30);
    }
  }
});
