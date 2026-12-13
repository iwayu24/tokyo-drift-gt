import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { landmarkAt } from '../src/world/BlenderBuildings.ts';
import { frontagePoses } from '../src/world/UrbanFrontages.ts';

const glb = readFileSync(new URL('../public/models/urban-frontages.glb', import.meta.url));
const model = JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
const station = landmarkAt(-57.75,101.25,false);
const arcade = landmarkAt(57.75,57.75,false);
const court = landmarkAt(57.75,101.25,false);
const store = landmarkAt(176.5,-95.5,true);
const terrace = landmarkAt(176.5,-40.5,true);

test('links require both anchor buildings, and no frontage loads without its anchor', () => {
  assert.deepEqual(frontagePoses([]),[]);
  assert.deepEqual(frontagePoses([arcade]),[]);
  assert.deepEqual(frontagePoses([store]).map(p=>p[0]),['PearlFacade']);
  assert.ok(frontagePoses([arcade,court]).some(p=>p[0]==='SkyPortico'));
  assert.ok(frontagePoses([store,terrace]).some(p=>p[0]==='MarketAlley'));
});

test('all ten prefabs are placed, within building blocks or the central island', () => {
  const rows = [...frontagePoses([station,arcade,court]),...frontagePoses([store,terrace])];
  assert.equal(new Set(rows.map(row=>row[0])).size,10);
  for (const [name,x,y,z,turns] of rows) {
    const anchor = model.nodes.find(node=>node.name===name);
    assert.ok(anchor?.children.length,name);
    for (const index of anchor.children) {
      const child = model.nodes[index];
      for (const prim of model.meshes[child.mesh].primitives) {
        const {min,max} = model.accessors[prim.attributes.POSITION];
        const d = turns ? 2 : 0;
        const w = Math.max(-min[d],max[d]), h = Math.max(-min[2-d],max[2-d]);
        if (name==='RotaryGarden') {
          assert.equal(y,.90);
          assert.ok(w<8.9 && h<8.9);
        } else if (x>136) {
          assert.ok(x-w>149 && z+h<-13 && z-h>-123,name);
        } else {
          assert.ok(Math.abs(x)-w>36 && z-h>36 && z+h<123,name);
        }
      }
    }
  }
});
