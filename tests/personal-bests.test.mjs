import test from 'node:test';
import assert from 'node:assert/strict';
import { PersonalBests } from '../src/PersonalBests.ts';

function store() {
  const data = new Map();
  return {
    writes: 0,
    getItem(id) { return data.get(id) ?? null; },
    setItem(id, value) { data.set(id, value); this.writes++; },
  };
}

test('keeps highest rounded speed and single banked combo per stage and vehicle', () => {
  const storage = store();
  const pb = new PersonalBests(storage);
  const slot = ['tokyo', 'formula'];
  assert.equal(pb.recordSpeed(...slot, 200.6), true);
  assert.equal(pb.recordSpeed(...slot, 201.2), false);
  assert.equal(pb.bankDrift(...slot, 850), true);
  assert.equal(pb.bankDrift(...slot, 800), false);
  assert.equal(pb.bankDrift(...slot, 850), false);
  assert.equal(storage.writes, 1);
  const restored = new PersonalBests(storage);
  assert.deepEqual(restored.get(...slot), { topSpeedKmh: 201, bestDriftCombo: 850 });
  assert.equal(restored.get('tokyo', 'ferrari').topSpeedKmh, 0);
  assert.equal(restored.get('fuji', 'formula').bestDriftCombo, 0);
});

test('coalesces speed increases and flushes every dirty slot on page hide', () => {
  const storage = store();
  const pb = new PersonalBests(storage);
  for (let speed = 1; speed <= 200; speed++) pb.recordSpeed('fuji', 'formula', speed);
  pb.recordSpeed('tokyo', 'monster', 45);
  assert.equal(storage.writes, 0);
  pb.flush();
  pb.flush();
  assert.equal(storage.writes, 2);
  assert.equal(new PersonalBests(storage).get('fuji', 'formula').topSpeedKmh, 200);
});

test('flushes automatically after a burst of speed records', async () => {
  const storage = store();
  const pb = new PersonalBests(storage);
  pb.recordSpeed('fuji', 'formula', 40);
  pb.recordSpeed('fuji', 'formula', 90);
  await new Promise(resolve => setTimeout(resolve, 1050));
  assert.equal(storage.writes, 1);
  assert.equal(new PersonalBests(storage).get('fuji', 'formula').topSpeedKmh, 90);
});

test('treats corrupted or unavailable storage as empty and still tracks in memory', () => {
  for (const getItem of [() => '{', () => '{"topSpeedKmh":"999","bestDriftCombo":-1}',
    () => { throw new Error('denied'); }]) {
    const pb = new PersonalBests({ getItem, setItem() { throw new Error('quota'); } });
    const slot = ['hakone', 'monster'];
    assert.deepEqual(pb.get(...slot), { topSpeedKmh: 0, bestDriftCombo: 0 });
    assert.equal(pb.recordSpeed(...slot, Infinity), false);
    assert.equal(pb.bankDrift(...slot, NaN), false);
    pb.recordSpeed(...slot, 77);
    pb.bankDrift(...slot, 100);
    assert.deepEqual(pb.get(...slot), { topSpeedKmh: 77, bestDriftCombo: 100 });
  }
});

test('does not clobber a newer record written by another tab', () => {
  const storage = store();
  const a = new PersonalBests(storage);
  const b = new PersonalBests(storage);
  const slot = ['ginza', 'ferrari'];
  a.recordSpeed(...slot, 140);
  b.recordSpeed(...slot, 220);
  b.bankDrift(...slot, 500);
  a.flush();
  assert.deepEqual(a.get(...slot), { topSpeedKmh: 220, bestDriftCombo: 500 });
  assert.deepEqual(new PersonalBests(storage).get(...slot), a.get(...slot));
});
