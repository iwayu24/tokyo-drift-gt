import type { StageAssetPose } from './ScenicKit';

const repairTypes = ['ginza_utility_cut', 'ginza_cold_patch', 'ginza_resurface_strip', 'ginza_crack_mosaic'] as const;

/** Keep new repairs mid-block, apart from junction markings, end-block ironwork and the drift plaza. */
export function ginzaRepairPoses(centers: readonly number[]): StageAssetPose[] {
  const out: StageAssetPose[] = [];
  for (let r = 0; r < centers.length; r++) for (let i = 0; i+1 < centers.length; i++) {
    const road = centers[r], mid = (centers[i]+centers[i+1])/2;
    for (const ew of [false, true]) {
      const k = (r+2*i+Number(ew)) % 4;
      // Repeat the material of a few adjacent blocks, not exactly the same pose in every lane.
      const u = (1-2*((r+i+Number(ew))%2)) * (k === 2 ? 9.4 : 3.6);
      const v = mid + [1.5,-7,4.5,-3][(r+3*i)%4];
      if (Math.hypot(road,v) < 40) continue;
      out.push({ part: repairTypes[k], x: ew ? v : road+u, y: .023,
        z: ew ? road-u : v, yaw: (ew ? Math.PI/2 : 0) + [.04,-.15,0,.22][k] });
    }
  }
  out.push(
    { part: 'ginza_utility_cut',x: 139.7,y: .023,z: -33.4,yaw: -.08 },
    { part: 'ginza_cold_patch',x: 132.4,y: .023,z: -31.2,yaw: .20 },
    { part: 'ginza_crack_mosaic',x: 138.8,y: .023,z: -44.6,yaw: -.23 },
  );
  return out;
}
