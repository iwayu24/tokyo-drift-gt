/// <reference types="vite/client" />

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import type { SplineSample } from './ExtraStages';

export const scenery = {
  hakone: ['mountain_mirror', 'mountain_map'],
  shonan: ['coast_board_rack', 'coast_marker'],
  wangan: ['bay_callbox', 'bay_chevron'],
  fuji: ['snow_lantern', 'snow_guide'],
  stunt: ['stunt_marshal', 'stunt_barrier'],
} as const;
export type ScenicStage = keyof typeof scenery;
type Part = typeof scenery[ScenicStage][number];
export type StageAssetPose = { part: string; x: number; y: number; z: number; yaw: number; pitch?: number; scaleZ?: number };
type Pose = StageAssetPose & { part: Part };

export function inspectableScenicPlacements(
  stage: ScenicStage, samples: readonly SplineSample[], roadWidth: number, spawn: number,
  ground: (x: number, z: number) => number,
): Pose[] {
  const [focus, marker] = scenery[stage];
  if (stage === 'stunt') {
    // Along the exterior wall, behind the existing barrier, not on an open driving line.
    return [
      { part: focus, x: -396, y: 0.02, z: 272, yaw: Math.PI / 2 },
      { part: focus, x: 396, y: 0.02, z: 272, yaw: -Math.PI / 2 },
      ...[-23, -20.8, -18.6, 18.6, 20.8, 23].map(x => ({ part: marker, x, y: 0.02, z: 367.5, yaw: Math.PI })),
    ];
  }

  const out: Pose[] = [];
  if (!samples.length) return out;
  for (const [i, ahead] of [5, 9, 14, 23, 38, 58, 88, 122, 172, 264].entries()) {
    const s = samples[(spawn + ahead) % samples.length];
    if (s.isBridge && stage !== 'wangan') continue;
    const onRail = stage === 'wangan';
    const part = i % 3 === 0 ? focus : marker;
    const offset = roadWidth / 2 + (onRail ? 1.15 : 2.75);
    const preference = i % 2 ? 1 : -1;
    for (const side of [preference, -preference]) {
      const dx = -s.tz * side, dz = s.tx * side;
      const x = s.x + dx * offset, z = s.z + dz * offset;
      const y = onRail ? s.y + 0.42 : ground(x, z);
      // Avoid placing on a cliff, under the water plane, or on a nearby part of a hairpin.
      if (!onRail && (y < (stage === 'shonan' ? 0.7 : 2.1) || Math.abs(y - s.y) > 4)) continue;
      if (samples.some(o => (o.x - x) ** 2 + (o.z - z) ** 2 < (roadWidth / 2 + .65) ** 2)) continue;
      out.push({ part, x, y, z, yaw: Math.atan2(-dx, -dz) - (onRail ? 0 : .40) });
      break;
    }
  }
  return out;
}

const packs = new Map<string, Promise<THREE.Group>>();
function loadScenery(file: string): Promise<THREE.Group> {
  const cached = packs.get(file);
  if (cached) return cached;
  const base = import.meta.env.BASE_URL;
  const draco = new DRACOLoader().setDecoderPath(base + 'draco/').setWorkerLimit(1);
  const asset = new GLTFLoader().setDRACOLoader(draco).loadAsync(base + 'models/' + file)
    .then(({ scene }) => { scene.updateMatrixWorld(true); return scene; })
    .catch((err) => { packs.delete(file); throw err; })
    .finally(() => draco.dispose());
  packs.set(file, asset);
  return asset;
}

/** Shared origin-preserving GLB loader. CPU/GPU buffers for instances are stage-owned. */
export class StageAssetKit {
  private readonly root = new THREE.Group();
  private disposed = false;

  private readonly file: string;

  constructor(parent: THREE.Group, file: string, name: string) {
    this.file = file;
    this.root.name = name;
    parent.add(this.root);
  }

  async populate(poses: StageAssetPose[]): Promise<boolean> {
    if (poses.length === 0 || this.disposed) return false;
    try {
      const model = await loadScenery(this.file);
      if (this.disposed) return false;
      const pivot = new THREE.Object3D();
      const baked = new THREE.Matrix4();
      const local = new THREE.Matrix4();
      const loadedParts = new Set<string>();
      for (const part of new Set(poses.map(p => p.part))) {
        const node = model.getObjectByName(part);
        if (!node) continue;
        const locations = poses.filter(p => p.part === part);
        const inv = node.matrixWorld.clone().invert();
        node.traverse(obj => {
          if (!(obj instanceof THREE.Mesh)) return;
          const mesh = new THREE.InstancedMesh(obj.geometry, obj.material, locations.length);
          mesh.name = 'Roadside / ' + part;
          mesh.receiveShadow = true;
          loadedParts.add(part);
          mesh.castShadow = part === 'stunt_marshal' || part === 'coast_board_rack' || part === 'hakone_portal';
          local.multiplyMatrices(inv, obj.matrixWorld);
          locations.forEach(({ x, y, z, yaw, pitch = 0, scaleZ = 1 }, i) => {
            pivot.position.set(x, y, z);
            pivot.rotation.set(pitch, yaw, 0, 'YXZ');
            pivot.scale.set(1, 1, scaleZ);
            pivot.updateMatrix();
            baked.multiplyMatrices(pivot.matrix, local);
            mesh.setMatrixAt(i, baked);
          });
          mesh.computeBoundingSphere();
          this.root.add(mesh);
        });
      }
      const complete = poses.every(p => loadedParts.has(p.part));
      if (!complete) this.dispose();
      return complete;
    } catch (err) {
      console.warn('Optional roadside models could not be loaded.', err);
      this.dispose();
      return false;
    }
  }

  dispose() {
    this.disposed = true;
    this.root.children.forEach(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    this.root.removeFromParent();
    this.root.clear();
  }
}

export class ScenicKit extends StageAssetKit {
  constructor(parent: THREE.Group) {
    super(parent, 'scenic-kit.glb', 'Blender roadside props');
  }
}
