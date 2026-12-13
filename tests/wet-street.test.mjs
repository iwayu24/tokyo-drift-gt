import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldReflectWetStreet, WetStreetReflection } from '../src/world/WetStreetReflection.ts';

test('wet reflection is limited to high-quality rain near the Ginza intersection', () => {
  assert.equal(shouldReflectWetStreet('ginza','rain','ultra',136,-18),true);
  assert.equal(shouldReflectWetStreet('ginza','rain','ultra',136,-95),false);
  assert.equal(shouldReflectWetStreet('tokyo','rain','ultra',136,0),false);
  assert.equal(shouldReflectWetStreet('ginza','rain','high',136,0),false);
  assert.equal(shouldReflectWetStreet('ginza','twilight','ultra',136,0),false);
});
test('all puddles share one off-screen pass and a bounded target', () => {
  const wet = new WetStreetReflection();
  const { mesh } = wet;
  const rt = mesh.getRenderTarget();
  assert.deepEqual([rt.width,rt.height],[768,432]);
  assert.equal(mesh.geometry.getIndex().count,12*6);
  assert.equal(mesh.material.depthWrite,false);
  assert.equal(mesh.visible,false);
  wet.update(true,4);
  assert.equal(mesh.visible,true);
  assert.equal(mesh.material.uniforms.wetTime.value,4);
  wet.update(false,0);
  assert.equal(mesh.visible,false);
  wet.dispose();
});
