import type { StageAssetPose } from './ScenicKit';

export const streetTreeTypes = ['street_zelkova', 'street_ginkgo', 'street_cherry', 'street_pine', 'street_holly'] as const;
type Site = { x: number; y: number; z: number };

/** Replace only a bounded subset of the *existing* curbside sites. No street or collision edits. */
export function detailedStreetTrees<T extends Site>(sites: readonly T[], ginza: boolean) {
  const origin = ginza ? { x: 136, z: -18 } : { x: -5, z: 112 };
  const eligible = [...sites].filter(p => Math.hypot(p.x-origin.x,p.z-origin.z) < 255)
    .sort((a,b) => Math.hypot(a.x-origin.x,a.z-origin.z)-Math.hypot(b.x-origin.x,b.z-origin.z))
    .slice(0, 18);
  const retained = sites.filter(site => !eligible.includes(site));
  const poses: StageAssetPose[] = eligible.map(({x,y,z},i) => ({
    part: streetTreeTypes[(i+(ginza?1:0))%streetTreeTypes.length],
    x,y,z,yaw: (i*2.399963 + (ginza?.27:0)) % (2*Math.PI),
  }));
  return { eligible, retained, poses };
}
