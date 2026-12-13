import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Vector3, Euler } from 'three';
import { suspensionPlacements, lakesidePlacements, railPlacements } from '../src/world/Lakeside.ts';

const road = Array.from({length: 96}, (_,i) => ({
  x: 8*i, y: 60-i*.18, z: 0, tx: 1, tz: 0, isBridge: i >= 30 && i < 82,
}));
const bridge = suspensionPlacements(road);
const rail = railPlacements(road);
const ground = () => 14;

test('all lakeside mesh roles are embedded and instanced only where needed', () => {
  const b = readFileSync(new URL('../public/models/lakeside-kit.glb',import.meta.url));
  const g = JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
  const poses = [...bridge, ...rail, ...lakesidePlacements('hakone',road,ground), ...lakesidePlacements('fuji',road,ground)];
  const names = g.nodes.filter(n=>n.mesh !== undefined).map(n=>n.name);
  assert.equal(names.length,12);
  assert.deepEqual(new Set(names),new Set(poses.map(p=>p.part)));
  assert.ok(g.meshes.every(m=>m.primitives.length===1 && m.primitives[0].extensions.KHR_draco_mesh_compression &&
    'COLOR_0' in m.primitives[0].attributes));
  assert.ok(!g.images && !g.buffers.some(b=>b.uri));
  assert.deepEqual(lakesidePlacements('shonan',road,ground),[]);
  assert.deepEqual(lakesidePlacements('hakone',road,()=>NaN),[]);
  assert.deepEqual(suspensionPlacements([]),[]);
});

test('girder sections meet on the sloped deck, and cables attach to the same saddles', () => {
  const pieces = name => bridge.filter(p=>p.part==='hakone_'+name);
  const tip = (p,d) => new Vector3(0,0,4*d*p.scaleZ)
    .applyEuler(new Euler(p.pitch,p.yaw,0,'YXZ')).add(new Vector3(p.x,p.y,p.z));
  const girders = pieces('truss');
  assert.equal(girders.length,51);
  for (let i=1;i<girders.length;i++) assert.ok(tip(girders[i-1],1).distanceTo(tip(girders[i],-1))<1e-8);
  assert.equal(pieces('main_cable').length,102);
  assert.equal(pieces('anchor').length,4);
  assert.equal(pieces('portal').length,2);
  for (const tower of pieces('portal')) {
    for (const z of [-9.4,9.4]) {
      const saddle = new Vector3(tower.x,tower.y+38.76,z);
      for (const d of [-1,1]) assert.ok(pieces('main_cable').some(p=>tip(p,d).distanceTo(saddle)<1e-8));
    }
  }
  for (const p of pieces('drop_cable')) {
    assert.ok(Math.abs(tip(p,-1).z)>8.7);
    assert.ok(pieces('main_cable').some(q=>tip(q,1).distanceTo(tip(p,1))<1e-8));
  }
});

test('post sleeves match original caps, and the lay-by and bridge terminals remain off-road', () => {
  assert.equal(rail.filter(p=>p.part==='hakone_rail_post').length,road.length);
  assert.equal(rail.filter(p=>p.part==='hakone_rail_end').length,4);
  assert.ok(rail.every(p=>Math.abs(p.z)>9));
  const layBy = lakesidePlacements('hakone',road,ground);
  assert.equal(layBy.length,2);
  assert.ok(layBy.every(p=>p.z-2.9>9.5));
  assert.ok(Math.abs(layBy[0].x-layBy[1].x)>7.4);
});
