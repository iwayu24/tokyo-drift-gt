import type { StageId } from '../types';
import type { SplineSample } from './ExtraStages';

// Half width and half depth in ground space, rounded up from the Blender models.
const footprint = {
  hakone_waypost: [1.16, .25],
  hakone_km1: [.36, .22],
  hakone_retaining_drain: [3.04, .65],
  fuji_snow_fence: [3.03, 1],
  fuji_rest_hut: [3.17, 2.29],
} as const;
export type MountainPart = keyof typeof footprint;
type Pose = { part: MountainPart; x: number; y: number; z: number; yaw: number };

/** Decorative shoulder props only. Uses the same closed road polyline as the terrain. */
export function mountainPlacements(
  stage: StageId, samples: readonly SplineSample[], roadWidth: number, spawn: number,
  ground: (x: number, z: number) => number,
): Pose[] {
  if ((stage !== 'hakone' && stage !== 'fuji') || samples.length < 3) return [];
  const out: Pose[] = [];
  const count = samples.length;
  const at = (i: number) => samples[(spawn + i) % count];
  const half = roadWidth / 2;
  // Check entire segments, not only sampled centres (especially on hairpins).
  function onRoad(x: number, z: number) {
    return samples.some((a, i) => {
      const b = samples[(i + 1) % count];
      const dx = b.x - a.x, dz = b.z - a.z;
      const fraction = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1);
      const f = Math.min(1, Math.max(0, fraction));
      return (x - a.x - dx * f) ** 2 + (z - a.z - dz * f) ** 2 < (half + .8) ** 2;
    });
  }

  function place(part: MountainPart, s: SplineSample, side: number) {
    if (s.isBridge) return false;
    const [w, d] = footprint[part];
    const sign = part === 'hakone_km1' || part === 'hakone_waypost';
    const offset = half + (sign ? 2.8 : 1.75 + d);
    const x = s.x - s.tz * side * offset, z = s.z + s.tx * side * offset;
    if (out.some(o => Math.hypot(o.x - x, o.z - z) < w + footprint[o.part][0] + 1)) return false;
    // Turn signs slightly towards traffic. Long walls stay parallel to the road.
    const yaw = Math.atan2(s.tz * side, -s.tx * side) + (sign ? side * .65 : 0);
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const heights = [ground(x, z)];
    for (const u of [-w, 0, w]) for (const v of [-d, d]) {
      const px = x + u * c + v * sn, pz = z - u * sn + v * c;
      if (onRoad(px, pz)) return false;
      heights.push(ground(px, pz));
    }
    const y = Math.min(...heights);
    const relief = Math.max(...heights) - y;
    if (!Number.isFinite(y) || y < 2.2 || Math.abs(y - s.y) > 1.8 || relief > .42) return false;
    out.push({ part, x, y, z, yaw });
    return true;
  }

  if (stage === 'hakone') {
    // Locate the unique kilometre marker by arc length, not a magic sample index.
    let remaining = 1000;
    for (let i = 0; i < count; i++) {
      const a = at(i), b = at(i + 1);
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const length = Math.hypot(dx, dy, dz);
      if (length >= remaining && length > 0) {
        const f = remaining / length;
        const km = { ...a, x: a.x + dx * f, y: a.y + dy * f, z: a.z + dz * f,
          isBridge: a.isBridge || b.isBridge };
        if (!place('hakone_km1', km, 1)) place('hakone_km1', km, -1);
        break;
      }
      remaining -= length;
    }
  }

  const tryNear = (part: MountainPart, ahead: number, side: number, attempts: number) => {
    for (let next = ahead; next < Math.min(ahead + attempts, count); next++) {
      // Avoid existing scenic markers and the pillars of the six Fuji torii.
      if ([5, 9, 14, 23, 38, 58, 88, 122, 172, 264].includes(next)) continue;
      if (stage === 'fuji' && [48, 120, 210, 310, 405, 475].includes((spawn + next) % count)) continue;
      if (place(part, at(next), side) || place(part, at(next), -side)) return;
    }
  };
  if (stage === 'hakone') {
    tryNear('hakone_waypost', 3, -1, 12);
    for (const i of [7, 17, 46, 84, 154, 221, 372, 456]) {
      tryNear('hakone_retaining_drain', i, 1, 6);
    }
  } else {
    tryNear('fuji_rest_hut', 6, 1, 52);
    for (const i of [3, 10, 18, 32, 65, 151, 244, 344, 463]) {
      tryNear('fuji_snow_fence', i, -1, 6);
    }
  }
  return out;
}
