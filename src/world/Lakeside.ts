import type { SplineSample } from './ExtraStages';
import type { StageAssetPose } from './ScenicKit';

type Point = { x: number; y: number; z: number };

// All linear modules are eight metres long along local +Z, with midpoint origins.
function span(part: string, a: Point, b: Point): StageAssetPose {
  const dx = b.x-a.x, dy = b.y-a.y, dz = b.z-a.z;
  const run = Math.hypot(dx, dz);
  return { part, x: (a.x+b.x)/2, y: (a.y+b.y)/2, z: (a.z+b.z)/2,
    yaw: Math.atan2(dx, dz), pitch: -Math.atan2(dy, run), scaleZ: Math.hypot(run, dy)/8 };
}

function offset(s: SplineSample, across: number, up = 0): Point {
  return { x: s.x-s.tz*across, z: s.z+s.tx*across, y: s.y+up };
}

export function suspensionPlacements(samples: readonly SplineSample[]): StageAssetPose[] {
  const deck = samples.filter(s => s.isBridge), n = deck.length;
  if (n < 8) return [];
  const out: StageAssetPose[] = [];
  const a = Math.floor(n*.25), b = Math.floor(n*.75);
  const towerHeight = 36.76;
  const cable = (i: number, side: number) => {
    const outer = i < a || i > b;
    const f = i < a ? i/a : (n-1-i)/(n-1-b);
    const t = (i-a)/(b-a);
    const height = outer ? 2.96 + (towerHeight-2.96)*f : towerHeight - 26*4*t*(1-t);
    return offset(deck[i], side*(outer ? 10.2-.8*f : 9.4), height);
  };
  for (const i of [a,b]) {
    const s = deck[i];
    out.push({ part:'hakone_portal', ...offset(s,0,-2), yaw:Math.atan2(s.tx,s.tz) });
  }
  for (let i=0; i<n; i++) {
    const s = deck[i];
    if (i) out.push(span('hakone_truss', offset(deck[i-1],0,-1.16), offset(s,0,-1.16)));
    for (const side of [-1,1]) {
      if (i) out.push(span('hakone_main_cable', cable(i-1,side), cable(i,side)));
      if (!i || i === n-1) {
        out.push({ part:'hakone_anchor', ...offset(s,side*10.2,-.3), yaw:Math.atan2(s.tx,s.tz) });
      } else if (i !== a && i !== b) {
        out.push(span('hakone_drop_cable', offset(s,side*8.9,-.3), cable(i,side)));
      }
    }
  }
  return out;
}

export function lakesidePlacements(stage: string, samples: readonly SplineSample[],
  ground: (x:number,z:number) => number): StageAssetPose[] {
  const out: StageAssetPose[] = [];
  if (stage === 'fuji') {
    // Northern shore of the frozen basin. Piles extend through the shallow edge.
    for (let i=-3; i<=3; i++) {
      const x = 160 + 8*i;
      out.push({part:'fuji_boardwalk',x,y:1.59,z:367,yaw:0});
      out.push({part:'fuji_ice_shelf',x,y:1.67,z:374+Math.abs(i)*.75,yaw:i*.42});
      out.push({part:'fuji_reeds',x:x+2,y:1.86,z:369.8+Math.abs(i)*.24,yaw:i*.73});
    }
    return out;
  }
  if (stage !== 'hakone' || samples.length < 23) return out;
  for (const [part, index, width, depth] of [
    ['hakone_pullout', 20, 8.8, 5.8], ['hakone_belvedere', 21, 6, 4],
  ] as const) {
    const s = samples[index];
    const { x,z } = offset(s,16.8);
    const yaw = Math.atan2(s.tz, -s.tx);
    const heights: number[] = [];
    for (const u of [-width/2,0,width/2]) for (const v of [-depth/2,0,depth/2]) {
      heights.push(ground(x+u*Math.cos(yaw)+v*Math.sin(yaw),z-u*Math.sin(yaw)+v*Math.cos(yaw)));
    }
    const peak = Math.max(...heights);
    if (Number.isFinite(peak) && peak-Math.min(...heights)<1.93 && peak>2.2) {
      out.push({part,x,z,y:peak-1.94,yaw});
    }
  }
  return out;
}

export function railPlacements(samples: readonly SplineSample[]): StageAssetPose[] {
  const out: StageAssetPose[] = [];
  for (let i=0; i<samples.length; i++) {
    const s=samples[i], prev=samples[(i+samples.length-1)%samples.length];
    for (const side of [-1,1]) {
      const yaw = Math.atan2(s.tz*side,-s.tx*side);
      if (!(i%2)) out.push({part:'hakone_rail_post',...offset(s,side*9.2),yaw});
      // The closed course has no open ends. Finish both transitions to the bridge rail.
      if (s.isBridge !== prev.isBridge) {
        const edge=s.isBridge ? samples[(i+samples.length-2)%samples.length] : samples[(i+1)%samples.length];
        out.push({part:'hakone_rail_end', ...offset(edge,side*9.42), yaw:yaw+Math.PI});
      }
    }
  }
  return out;
}
