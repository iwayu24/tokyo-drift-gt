import type { StageId } from '../types';
import type { SplineSample } from './ExtraStages';

// Conservative bounding circles for the exported footprints in metres.
const radius = {
  hakone_cedar: 2.5, hakone_maple: 3.31, hakone_rock_net: 3.55,
  fuji_gate_steps: 3.31, fuji_temizu: 2.51, fuji_frost_fir: 2.5,
  fuji_snow_bush: 1.56, fuji_lava_flow: 3.58,
} as const;
type Part = keyof typeof radius;
type Point = { x: number; z: number };
type Placement = Point & { part: Part; y: number; yaw: number };

/** Scenery only. Pass existing mountain and scenic poses as occupied points. */
export function alpinePlacements(
  stage: StageId, samples: readonly SplineSample[], width: number, start: number,
  terrain: (x: number, z: number) => number, occupied: readonly Point[] = [],
): Placement[] {
  const result: Placement[] = [];
  const n = samples.length;
  if ((stage !== 'hakone' && stage !== 'fuji') || n < 3) return result;

  function candidate(part: Part, i: number, side: number): Placement | undefined {
    const s = samples[i], r = radius[part];
    if (s.isBridge || (stage === 'fuji' && [48,120,210,310,405,475].includes(i))) return;
    const offset = width / 2 + 2 + r;
    const x = s.x - side * s.tz * offset, z = s.z + side * s.tx * offset;
    if (occupied.some(p => Math.hypot(p.x-x, p.z-z) < r + 4.2)) return;
    if (result.some(p => Math.hypot(p.x-x, p.z-z) < r + radius[p.part] + .6)) return;
    // Closest approach to the whole road, including hidden hairpin legs.
    for (let j = 0; j < n; j++) {
      const a = samples[j], b = samples[(j+1) % n];
      const dx = b.x-a.x, dz = b.z-a.z;
      const t = Math.max(0, Math.min(1, ((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz || 1)));
      if ((x-a.x-t*dx)**2 + (z-a.z-t*dz)**2 < (width/2 + r + .9)**2) return;
    }
    const y = terrain(x,z);
    if (!Number.isFinite(y) || y < 2.2 || Math.abs(y-s.y) > 2.1) return;
    const rigid = part === 'fuji_gate_steps' || part === 'fuji_temizu';
    let low = y, high = y;
    for (let j = 0; j < 8; j++) {
      const h = terrain(x + r*Math.cos(j*Math.PI/4), z + r*Math.sin(j*Math.PI/4));
      if (!Number.isFinite(h) || h < 2.2) return;
      low = Math.min(low,h);
      high = Math.max(high,h);
    }
    if (high-low > (rigid ? .33 : 1.6)) return;
    return { part, x, z, y: rigid ? low : y-.12, yaw: Math.atan2(side*s.tz, -side*s.tx) };
  }

  function scatter(part: Part, ahead: number, side: number) {
    for (let j = ahead; j < Math.min(ahead+9, n); j++) {
      const i = (start+j) % n;
      const p = candidate(part, i, side) ?? candidate(part, i, -side);
      if (p) { result.push(p); return; }
    }
  }
  if (stage === 'fuji') {
    // Place the gate and pavilion as a pair on the same shoulder.
    for (let j = 20; j < n; j++) {
      const i = (start+j) % n, k = (i+1) % n;
      const gate = candidate('fuji_gate_steps', i, 1);
      const basin = candidate('fuji_temizu', k, 1);
      if (!gate || !basin) continue;
      const gap = Math.hypot(gate.x-basin.x, gate.z-basin.z);
      if (gap >= 6.0 && gap < 23) { result.push(gate, basin); break; }
    }
  }
  for (const i of [4, 31, 77, 140, 223, 308, 387, 457]) {
    if (stage === 'hakone') {
      scatter('hakone_rock_net', i, 1);
      scatter('hakone_cedar', i+3, -1);
      scatter('hakone_maple', i+5, 1);
    } else {
      scatter('fuji_lava_flow', i, -1);
      scatter('fuji_frost_fir', i+3, 1);
      scatter('fuji_snow_bush', i+4, 1);
    }
  }
  return result;
}
