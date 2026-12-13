import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

// Use Vite's own TypeScript resolver so the test runs the real game integrator.
const vite = await createServer({
  configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, watch: null },
});
const { CarPhysics } = await vite.ssrLoadModule('/src/vehicle/CarPhysics.ts')
  .finally(() => vite.close());

const flat = () => 0;
const dt = 1 / 60;
function drive({ vehicle = 'ferrari', kmh = 120, turn = 1, brake = () => true, grip = 1 } = {}) {
  const car = new CarPhysics();
  car.setVehicle(vehicle);
  car.setStage('tokyo', null, grip);
  car.teleportTo(0, 0, 0, flat);
  car.vz = kmh / 3.6;
  return Array.from({ length: 120 }, (_, tick) => {
    // Hold the inputs for 350 ms, then let go while keeping the throttle on.
    const held = tick < 21;
    return car.step(dt, {
      throttle: true, steerLeft: held && turn === 1, steerRight: held && turn === -1,
      handbrake: held && brake(tick),
    }, flat, [], []);
  });
}

test('deliberate handbrake turns initiate within 8 ticks, stay controlled and settle', () => {
  for (const vehicle of ['ferrari', 'formula', 'monster']) {
    const left = drive({ vehicle });
    const right = drive({ vehicle, turn: -1 });
    // At 120 km/h the old setup needed 11 ticks and reached ~14° at 200 ms.
    assert.ok(left.slice(0, 8).some(s => s.isDrifting), vehicle);
    assert.ok(left[11].driftAngleDeg > 24, vehicle);
    assert.ok(left.every(s => s.driftAngleDeg < 58), vehicle);
    assert.ok(left.every((s, i) => Math.abs(s.driftSlipRad + right[i].driftSlipRad) < 1e-8));
    assert.ok(left.slice(54).every(s => !s.isDrifting), vehicle);
    assert.ok(left.at(-1).driftAngleDeg < 1, vehicle);
  }
});

test('no automatic yaw on a straight and no change to normal cornering', () => {
  assert.ok(drive({ turn: 0 }).every(s => s.heading === 0 && !s.isDrifting));
  const normal = drive({ brake: () => false });
  assert.ok(normal.every(s => !s.isDrifting));
  assert.equal(normal[11].driftAngleDeg.toFixed(2), '1.18');
});

test('tapping cannot stack turn impulses; high speed and low grip still recover', () => {
  const taps = drive({ brake: tick => tick % 2 === 0 });
  const held = drive();
  assert.ok(taps[11].driftAngleDeg < held[11].driftAngleDeg);
  for (const kmh of [45, 280, 450]) {
    const run = drive({ kmh, grip: .65 });
    assert.ok(run.slice(0, 10).some(s => s.isDrifting));
    assert.ok(run.every(s => s.driftAngleDeg < 60));
    assert.ok(run.at(-1).driftAngleDeg < 1);
  }
});
