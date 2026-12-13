import assert from 'node:assert/strict';
import test from 'node:test';
import { getGraphicsSettings, isGraphicsQuality, loadGraphicsQuality } from '../src/render/GraphicsQuality.ts';

test('orders quality levels on a conventional desktop', () => {
  const [fast, high, ultra] = ['performance', 'high', 'ultra']
    .map(q => getGraphicsSettings(q, 1920, 1080, 1, 8192));
  assert.ok(fast.pixelRatio < high.pixelRatio && high.pixelRatio < ultra.pixelRatio);
  assert.deepEqual([fast.shadowSize, high.shadowSize, ultra.shadowSize], [1024, 2048, 3072]);
  assert.equal(fast.antialias, false);
  assert.equal(high.antialias, true);
});
test('limits total pixels and GPU dimensions even on a giant high-DPR screen', () => {
  const w = 7680, h = 4320;
  const { pixelRatio, shadowSize } = getGraphicsSettings('ultra', w, h, 4, 2048);
  assert.ok(w * h * pixelRatio ** 2 <= 6_000_000);
  assert.ok(w * pixelRatio <= 2048);
  assert.ok(shadowSize <= 2048);
});
test('validates saved presets and uses the fallback when storage is missing', () => {
  assert.equal(isGraphicsQuality('ultra'), true);
  assert.equal(isGraphicsQuality('unknown'), false);
  assert.equal(loadGraphicsQuality('performance'), 'performance');
});
