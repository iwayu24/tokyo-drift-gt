import type { SplineSample } from './ExtraStages';
import type { StageAssetPose } from './ScenicKit';

export const shonanModels = [
  'beach_kiosk', 'beach_shower', 'beach_aid', 'beach_rope_fence', 'beach_steps', 'harbor_bollard',
] as const;

export function shonanPlacements(
  road: readonly SplineSample[], width: number, start: number, ground: (x: number, z: number) => number,
): StageAssetPose[] {
  if (road.length === 0) return [];
  const placements: StageAssetPose[] = [];
  // Different amenities at separate stops. Shelters face passing traffic and never occupy a lane.
  const stations = [
    [7, 'beach_kiosk', 6.2], [8, 'beach_shower', 5.5], [12, 'beach_aid', 5.9],
    [17, 'beach_rope_fence', 3.4], [19, 'beach_steps', 4.9], [21, 'harbor_bollard', 3.7],
    [40, 'beach_kiosk', 6.3], [41, 'beach_shower', 5.9], [46, 'beach_aid', 6.1],
    [47, 'beach_rope_fence', 3.5], [49, 'beach_steps', 5.0], [52, 'harbor_bollard', 3.9],
  ] as const;
  for (const [advance, part, clearance] of stations) {
    // If one shoulder is submerged or steep, prefer a nearby dry segment.
    for (let slide = 0; slide <= 7; slide++) {
      const s = road[(start + advance + slide) % road.length];
      if (s.isBridge) continue;
      let found = false;
      for (const side of [-1, 1]) {
        const nx = -s.tz * side, nz = s.tx * side;
        const distance = width / 2 + clearance;
        const x = s.x + nx * distance, z = s.z + nz * distance;
        const y = ground(x, z);
        if (y < 1.02 || Math.abs(y - s.y) > 5.5) continue;
        if (Math.abs(ground(x + 1.1, z) - y) > 1 || Math.abs(ground(x, z + 1.1) - y) > 1) continue;
        if (road.some(p => (p.x-x)**2 + (p.z-z)**2 < (width*.5+1.85)**2)) continue;
        if (placements.some(p => (p.x-x)**2 + (p.z-z)**2 < 4.8**2)) continue;
        placements.push({ part, x, y, z, yaw: Math.atan2(-nx, -nz) });
        found = true;
        break;
      }
      if (found) break;
    }
  }
  return placements;
}
