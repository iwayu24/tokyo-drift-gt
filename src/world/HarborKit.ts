/// <reference types="vite/client" />

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import type { SplineSample } from './ExtraStages';

type Part = 'bay_acoustic_walk' | 'bay_route_gantry' | 'pit_apron'
  | 'pit_service_cart' | 'pit_team_trailer' | 'pit_grandstand';
type Pose = { part: Part; x: number; y: number; z: number; yaw: number };

export function harborPlacements(
  stage: 'wangan' | 'stunt', samples: readonly SplineSample[], width: number, spawn: number,
): Pose[] {
  const out: Pose[] = [];
  if (stage === 'stunt') {
    // Aprons extend the existing seawall out into the harbor. Nothing on the drift pad.
    for (const side of [-1, 1]) {
      const yaw = side === 1 ? Math.PI : 0;
      for (let i = -3; i <= 3; i++) {
        const x = 12 * i;
        out.push({ part: 'pit_apron', x, y: 1.6, z: side * 434, yaw });
        if (Math.abs(i) < 2) {
          out.push({ part: 'pit_grandstand', x, y: 1.6, z: side * 434, yaw });
        } else {
          out.push({ part: 'pit_team_trailer', x, y: 1.6, z: side * 436, yaw },
            { part: 'pit_service_cart', x, y: 1.6, z: side * 432.7, yaw });
        }
      }
    }
    return out;
  }
  // The gantry has fixed 23.6 m post spacing. Stay clear of the neon arches from index 36.
  if (width !== 20) return out;
  const gate = samples[spawn + 3];
  if (!gate) return out;
  out.push({ part: 'bay_route_gantry', x: gate.x, y: gate.y, z: gate.z, yaw: Math.atan2(-gate.tx, -gate.tz) });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const along = -7 - 8 * i, across = side * (width / 2 + 1.82);
      out.push({ part: 'bay_acoustic_walk',
        x: gate.x + gate.tx * along - gate.tz * across, y: gate.y,
        z: gate.z + gate.tz * along + gate.tx * across, yaw: Math.atan2(gate.tz * side, -gate.tx * side) });
    }
  }
  return out;
}

let asset: Promise<THREE.Group> | undefined;
function loadHarbor(): Promise<THREE.Group> {
  if (asset) return asset;
  const base = import.meta.env.BASE_URL;
  const draco = new DRACOLoader().setDecoderPath(base + 'draco/').setWorkerLimit(1);
  asset = new GLTFLoader().setDRACOLoader(draco).loadAsync(base + 'models/harbor-kit.glb')
    .then(({ scene }) => { scene.updateMatrixWorld(true); return scene; })
    .catch((err) => { asset = undefined; throw err; })
    .finally(() => draco.dispose());
  return asset;
}

/** One asset cache for both harbor stages. Only active-stage instances are allocated. */
export class HarborKit {
  private readonly root = new THREE.Group();
  private disposed = false;

  constructor(parent: THREE.Group) {
    this.root.name = 'Blender harbor props';
    parent.add(this.root);
  }

  async populate(poses: Pose[]) {
    if (poses.length === 0 || this.disposed) return;
    try {
      const model = await loadHarbor();
      if (this.disposed) return;
      const pivot = new THREE.Object3D();
      const baked = new THREE.Matrix4();
      const local = new THREE.Matrix4();
      for (const part of new Set(poses.map(p => p.part))) {
        const node = model.getObjectByName(part);
        if (!node) continue;
        const locations = poses.filter(p => p.part === part);
        const inv = node.matrixWorld.clone().invert();
        node.traverse(obj => {
          if (!(obj instanceof THREE.Mesh)) return;
          const mesh = new THREE.InstancedMesh(obj.geometry, obj.material, locations.length);
          mesh.name = 'Harbor / ' + part;
          mesh.receiveShadow = true;
          mesh.castShadow = part === 'pit_team_trailer';
          local.multiplyMatrices(inv, obj.matrixWorld);
          locations.forEach(({ x, y, z, yaw }, i) => {
            pivot.position.set(x, y, z);
            pivot.rotation.set(0, yaw, 0);
            pivot.updateMatrix();
            baked.multiplyMatrices(pivot.matrix, local);
            mesh.setMatrixAt(i, baked);
          });
          mesh.computeBoundingSphere();
          this.root.add(mesh);
        });
      }
    } catch (err) {
      console.warn('Optional harbor models could not be loaded.', err);
    }
  }

  dispose() {
    this.disposed = true;
    this.root.children.forEach(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    this.root.removeFromParent();
    this.root.clear();
  }
}
