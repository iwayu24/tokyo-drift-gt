import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {harborPlacements} from '../src/world/HarborKit.ts';

const binary = readFileSync(new URL('../public/models/harbor-kit.glb', import.meta.url));
const glb = JSON.parse(binary.toString('utf8',20,20 + binary.readUInt32LE(12)));
const samples = Array.from({length:40}, (_, i) => ({x:i*8, y:16, z:210, tx:1, tz:0}));
const road = harborPlacements('wangan',samples,20,28);
const arena = harborPlacements('stunt',[],0,0);

test('every harbor prefab is compressed, referenced and addressable by name',()=>{
  assert.deepEqual(new Set(glb.nodes.map(node=>node.name)),new Set([...road,...arena].map(p=>p.part)));
  for(const mesh of glb.meshes) for(const primitive of mesh.primitives)
    assert.ok(primitive.extensions.KHR_draco_mesh_compression);
});
test('gantry faces the driver and maintenance paths remain outside highway',()=>{
  assert.equal(road.length,9);
  assert.equal(road[0].x,31*8);
  assert.equal(road[0].yaw,-Math.PI/2);
  for(const wall of road.slice(1)) assert.ok(Math.abs(wall.z-210)-1.55 > 10);
  assert.deepEqual(harborPlacements('wangan',[],20,28),[]);
});
test('both pit areas sit on aprons outside the sea wall',()=>{
  const decks=arena.filter(p=>p.part==='pit_apron');
  assert.equal(decks.length,14);
  for(const p of arena){
    assert.ok(Math.abs(p.z)>=430);
    assert.ok(decks.some(d=>d.x===p.x && Math.abs(d.z-p.z)<4 && d.y===p.y));
  }
});
