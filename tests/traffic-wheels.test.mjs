import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { wheelInstance } from '../src/world/TrafficWheels.ts';

const bytes = readFileSync(new URL('../public/models/traffic.glb', import.meta.url));
const glb = JSON.parse(bytes.subarray(20, 20+bytes.readUInt32LE(12)));
const models = ['sedan','van','hatch','wagon','bus','delivery'];
const corners = ['FL','FR','RL','RR'];
const node = name => glb.nodes.find(n=>n.name===name);
const mesh = name => glb.meshes[node(name).mesh].primitives[0];
const material = name => glb.materials[mesh(name).material];
const origin = new THREE.Vector3();
const nearest = (actual, expected) => assert.ok(Math.abs(actual-expected)<.0001,actual+' vs '+expected);
const hubMatrix = n => new THREE.Matrix4().compose(
  new THREE.Vector3().fromArray(n.translation),
  new THREE.Quaternion().fromArray(n.rotation??[0,0,0,1]),new THREE.Vector3(1,1,1));

test('all six bodies have translucent cabin windows, seats and paired instanced wheels at ground level', () => {
  for (const model of models) {
    const windows = material(model+'_windows');
    assert.equal(windows.alphaMode,'BLEND');
    assert.ok(windows.pbrMetallicRoughness.baseColorFactor[3]<.6);
    assert.equal(material(model+'_seats').name,'Woven upholstery');
    for (const kind of ['wheelrubber','wheelalloy']) {
      const hubs = corners.map(c=>node(model+'_'+kind+'_'+c));
      assert.equal(new Set(hubs.map(n=>n.mesh)).size,1);
      assert.equal(new Set(hubs.map(n=>n.translation.join())).size,4);
      for (const [i,h] of hubs.entries()) {
        const other = node(model+'_wheelrubber_'+corners[i]);
        assert.deepEqual(h.translation,other.translation);
        assert.deepEqual(h.rotation,other.rotation);
        const tire = glb.accessors[mesh(other.name).attributes.POSITION];
        nearest(other.translation[1]+tire.min[1],-.65);
        assert.ok(Math.abs(other.translation[0])>.7);
      }
    }
  }
});

test('moving the car a quarter circumference rolls all corners without moving their hubs, even during body roll', () => {
  const body = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(.72,-.24,1.65)).setPosition(-20,6,19);
  for (const model of models) for (const corner of corners) {
    const hub = hubMatrix(node(model+'_wheelalloy_'+corner));
    const radius = hub.elements[13]+.65;
    const rotated = wheelInstance(new THREE.Matrix4(),body,hub,{travel:Math.PI*radius/2,turn:0});
    const before = origin.clone().applyMatrix4(hub).applyMatrix4(body);
    nearest(origin.clone().applyMatrix4(rotated).distanceTo(before),0);
    const radial = new THREE.Vector3(0,1,0).transformDirection(rotated);
    nearest(radial.distanceTo(new THREE.Vector3(0,0,1).transformDirection(body)),0);
  }
});

test('inside and outside tire paths follow different distances through a bend', () => {
  const world = new THREE.Matrix4();
  const turns = [];
  for (const corner of ['FL','FR']) {
    const hub = hubMatrix(node('van_wheelalloy_'+corner));
    const result = wheelInstance(new THREE.Matrix4(),world,hub,{travel:.4,turn:.1});
    turns.push(Math.atan2(result.elements[6],result.elements[5]));
  }
  assert.ok(turns[0]<turns[1]);
});
