import type { SplineSample } from './ExtraStages';

type Pose = { part: string; x: number; y: number; z: number; yaw: number };

/** Decorative, no changes to road surfaces, jump calculations or collisions. */
export function portPlacements(stage: 'wangan' | 'stunt', samples: readonly SplineSample[]): Pose[] {
  const poses: Pose[] = [];
  if (stage === 'stunt') {
    poses.push({ part: 'arena_ring_halo', x: 0, y: 21, z: 0, yaw: 0 });
    // Only the four 11 x 24 m central launch ramps share this skirt profile.
    for (let k = 0; k < 4; k++) {
      const yaw = k * Math.PI / 2;
      const dx = Math.sin(yaw), dz = Math.cos(yaw);
      poses.push({ part: 'arena_ramp_truss', x: -38 * dx, y: 0, z: -38 * dz, yaw });
      for (const side of [-6.4, 6.4]) {
        for (let d = 55; d <= 90; d += 5) {
          poses.push({ part: 'arena_landing_strip', x: d * dx + side * dz,
            y: 0, z: d * dz - side * dx, yaw });
        }
      }
    }
    return poses;
  }
  // Positions tied to the 520-sample bay spline and the 20 m deck.
  if (samples.length !== 520) return poses;
  function along(part: string, index: number, offset: number, yaw?: number) {
    const { x, y, z, tx, tz } = samples[index];
    poses.push({ part, x: x - tz * offset, y, z: z + tx * offset, yaw: yaw ?? Math.atan2(-tx, -tz) });
  }
  along('port_etc_gate', 119, 0);
  for (const i of [342, 382]) {
    for (const side of [-1, 1]) along('port_cable_tower', i, side * 12);
  }
  for (const i of [16, 24, 40, 48, 56, 80, 88, 96, 112, 120, 336, 344, 352, 360]) {
    along('port_bridge_joint', i, 0);
  }
  // Stagger to avoid arch posts (every third sample), payphones and ramps.
  for (let i = 37; i <= 103; i += 3) {
    if (i >= 58 && i <= 70) continue;
    const side = i % 2 ? 1 : -1;
    const { tx, tz } = samples[i];
    along('port_escape_gallery', i, side * 11.95, Math.atan2(side * tz, -side * tx));
  }
  // Level parts of the eastern and western islands, safely inside their flat radii.
  for (const [x, y, z, sign] of [[790, 5, 365, 1], [-788, 4.5, -307, -1]]) {
    const yaw = sign > 0 ? Math.PI : 0;
    for (const a of [-30, 30]) {
      poses.push({ part: 'port_quay_crane', x: x + a, y, z, yaw });
    }
    for (let row = 0; row < 2; row++) {
      for (let i = -1; i <= 1; i++) {
        for (let level = 0; level < 1 + ((i + row + 1) % 2); level++) {
          poses.push({ part: 'port_freight_box', x: x + i * 12.7,
            y: y + level * 2.59, z: z + sign * (row * 3.1 - 6), yaw });
        }
      }
    }
  }
  return poses;
}
