import assert from 'node:assert/strict';
import test from 'node:test';
import { detailedStreetTrees, streetTreeTypes } from '../src/world/CityTrees.ts';

test('tree upgrade uses only former curbside sites and caps high detail at 18 per stage', () => {
  const sites = Array.from({length: 33},(_,i)=>({x:(i%4)*21,y:.34,z:80+i*11}));
  sites.push({x:500,y:.34,z:500});
  for (const ginza of [false,true]) {
    const { eligible, retained, poses } = detailedStreetTrees(sites,ginza);
    assert.ok(eligible.length<=18);
    assert.equal(eligible.length+retained.length,sites.length);
    assert.equal(new Set([...eligible,...retained]).size,sites.length);
    assert.ok(retained.includes(sites.at(-1)));
    assert.ok(poses.every(p=>eligible.some(q=>p.x===q.x&&p.y===q.y&&p.z===q.z)));
    assert.deepEqual(new Set(poses.map(p=>p.part)),new Set(streetTreeTypes));
  }
});
