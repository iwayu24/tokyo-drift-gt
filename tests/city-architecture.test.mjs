import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { CityArchitecture, districtAt, lotsForBlock } from '../src/world/CityArchitecture.ts';

test('zones Tokyo and Ginza by neighbourhood rather than random tower type', () => {
  assert.equal(districtAt(-68,68,false), 'brick');
  assert.equal(districtAt(204,-68,true), 'retail');
  assert.equal(districtAt(204,-68,false), 'office');
  assert.equal(districtAt(-204,0,false), 'laneways');
  assert.equal(districtAt(68,340,false), 'terraces');
});
test('subdivided parcels stay within the bounds of the original sidewalk', () => {
  const bounds = [-123,-36,36,123];
  const regions = lotsForBlock(...bounds);
  assert.equal(regions.length, 4);
  for (const lot of regions) {
    assert.ok(lot.x-lot.w/2 >= bounds[0] && lot.x+lot.w/2 <= bounds[1]);
    assert.ok(lot.z-lot.d/2 >= bounds[2] && lot.z+lot.d/2 <= bounds[3]);
  }
  assert.deepEqual(lotsForBlock(0,10,0,10), []);
});
test('a full urban stage builds finite, bounded instance batches', () => {
  for (const ginza of [false,true]) {
    const sink = { root: new THREE.Group(), geometries: [], materials: [], emissives: [] };
    const style = Array.from({length:4},() => new THREE.MeshStandardMaterial());
    const city = new CityArchitecture(sink, style, style.slice(0,2), ginza);
    const centers = [-408,-272,-136,0,136,272,408];
    for (let x=0; x<6; x++) for (let z=0; z<6; z++)
      city.block(centers[x]+13,centers[x+1]-13,centers[z]+13,centers[z+1]-13);
    city.carriageway(centers,26);
    city.flush();
    assert.ok(sink.root.children.length <= 55);
    assert.ok(sink.root.children.reduce((sum,mesh)=>sum+mesh.count,0)>1000);
    for (const mesh of sink.root.children) {
      assert.ok(mesh instanceof THREE.InstancedMesh);
      assert.ok(Number.isFinite(mesh.boundingSphere.radius));
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
    }
  }
});
