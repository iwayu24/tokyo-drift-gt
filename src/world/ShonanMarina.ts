import type { SplineSample } from './ExtraStages';
import type { StageAssetPose } from './ScenicKit';

export const shonanMarinaModels = [
  'marina_lighthouse', 'marina_terrace', 'marina_girder', 'marina_abutment',
  'marina_palm', 'marina_dunes', 'marina_yacht', 'marina_pontoon', 'marina_fender',
] as const;

export function shonanMarinaPlacements(
  road: readonly SplineSample[], width: number, ground: (x: number, z: number) => number,
): StageAssetPose[] {
  if (road.length < 2) return [];
  const poses: StageAssetPose[] = [];
  function add(part: typeof shonanMarinaModels[number], x: number, y: number, z: number, yaw = 0) {
    poses.push({ part, x, y, z, yaw });
  }
  // Keep the complete footprint clear of every lane, including between spline samples.
  function clear(x: number, z: number, radius: number) {
    return road.every((a, i) => {
      const b = road[(i + 1) % road.length];
      const dx = b.x - a.x, dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x-a.x)*dx+(z-a.z)*dz) / (dx*dx+dz*dz || 1)));
      return Math.hypot(x-a.x-dx*t, z-a.z-dz*t) > width*.5 + radius;
    });
  }
  // Summit shell and cantilever gallery surround the smaller geometric fallback.
  const base = ground(660, 410);
  if (base > .5 && clear(660, 410, 9)) {
    add('marina_lighthouse', 660, base, 410);
    add('marina_terrace', 660, base + 43.76, 410);
  }
  // Floating pontoons in the sheltered bay. Waterline anchors, not seafloor anchors.
  for (const [x, z] of [[-624, 126], [-400, 132], [-164, 154], [110, 177], [205, 199]]) {
    if (!clear(x, z, 12) || ground(x, z) > -.45 || ground(x+5, z-6) > -.45) continue;
    add('marina_pontoon', x, .5, z);
    add('marina_yacht', x + 3.99, .5, z);
    for (const offset of [-4, 0, 4]) add('marina_fender', x + 1.83, .5, z + offset);
  }
  for (const side of [1, -1]) {
    let carry = 0;
    for (let i = 0; i < road.length; i++) {
      const a = road[i], b = road[(i+1) % road.length];
      if (!a.isBridge) {
        if (side < 0 || i > 150 || i % 4 !== 1) continue;
        const offset = width*.5 + 12 + Math.sin(i)*1.9;
        const x = a.x - a.tz*offset, z = a.z + a.tx*offset;
        const y = ground(x,z);
        if (y > .9 && clear(x,z,4) && Math.abs(ground(x+1,z)-y)<.5)
          add(i%12===1 ? 'marina_palm' : 'marina_dunes',x,y,z,i*.74);
        continue;
      }
      const offset = (width*.5 + 1.59)*side;
      const x = a.x - a.tz*offset, z = a.z + a.tx*offset;
      const dx = b.x - b.tz*offset - x, dz = b.z + b.tx*offset - z;
      const length = Math.hypot(dx,dz), yaw = Math.atan2(dx,dz);
      if (!road[(i+road.length-1)%road.length].isBridge) carry = 2;
      if (a.isBridge !== b.isBridge || !road[(i+road.length-1)%road.length].isBridge) {
        if (clear(x,z,1.12)) add('marina_abutment',x,a.y,z,yaw);
      }
      // Four-meter outboard sections. Preserve spacing around bends and use the
      // local deck elevation instead of sampling the water under the causeway.
      while (carry < length) {
        const t = carry / length;
        if (clear(x+dx*t,z+dz*t,.74)) add('marina_girder',x+dx*t,a.y+(b.y-a.y)*t,z+dz*t,yaw);
        carry += 4;
      }
      carry -= length;
    }
  }
  return poses;
}
