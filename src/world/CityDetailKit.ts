/// <reference types="vite/client" />
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

type Model = 'MetroStairs' | 'ParkingGate' | 'ParkingPay' | 'StationLantern' | 'Hydrant'
  | 'StationHedge' | 'SortBin' | 'DrainSump' | 'CastCover' | 'TaxiRank' | 'CycleRack';
type Pose = [x: number, z: number, yaw: number];

/** On the raised paving bordering the Tokyo plaza or Ginza's main avenue.
 * Long props run parallel to the curb. The gate and stairs are scenery only. */
export function detailPoses(ginza: boolean) {
  const poses = new Map<Model, Pose[]>();
  const add = (id: Model, ...pose: Pose) => {
    const rows = poses.get(id) ?? [];
    rows.push(pose);
    poses.set(id, rows);
  };
  for (const side of [-1, 1]) {
    const curb = ginza ? 136 + side * 13 : side * 36;
    const yaw = -side * Math.PI / 2;
    const x = curb + side * 1.85;
    for (const block of [-1, 1]) {
      const z = block * (ginza && side > 0 ? 68 : 79.5);
      add('StationLantern', x, z - 17, yaw);
      add('StationLantern', x, z + 21, yaw);
      add('Hydrant', x, z + 13, yaw);
      add('SortBin', x, z - 14, yaw);
      add('StationHedge', x, z - 20, yaw);
      add('DrainSump', curb + side * .81, z - 15, yaw);
      add('CastCover', x, z + 19.5, yaw);
      if (side === block) {
        add('MetroStairs', x, z + 16, block > 0 ? Math.PI : 0);
      } else {
        add('ParkingGate', x, z + 16, yaw);
        add('ParkingPay', x, z + 16 - side * 2.20, yaw);
      }
      if (ginza) {
        add(block > 0 ? 'TaxiRank' : 'CycleRack', x, z - 23.7, yaw);
      }
    }
  }
  return poses;
}

/** One instanced batch per mesh; the combined GLB's display offsets are ignored. */
export async function addCityDetails(root: THREE.Group, ginza: boolean): Promise<void> {
  const poses = detailPoses(ginza);
  const batches: THREE.InstancedMesh[] = [];
  const materials = new Set<THREE.Material>();
  let disposed = false;
  function release() {
    disposed = true;
    root.removeEventListener('removed', release);
    for (const batch of batches) {
      batch.removeFromParent();
      batch.dispose();
      batch.geometry.dispose();
    }
    materials.forEach(m => m.dispose());
    batches.length = 0;
    materials.clear();
  }
  root.addEventListener('removed', release);
  const base = import.meta.env.BASE_URL;
  const decoder = new DRACOLoader().setDecoderPath(base + 'draco/').setWorkerLimit(1);
  try {
    const { scene } = await new GLTFLoader().setDRACOLoader(decoder).loadAsync(base + 'models/city-details.glb');
    const matrix = new THREE.Matrix4();
    scene.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      for (const mat of Array.isArray(node.material) ? node.material : [node.material]) materials.add(mat);
      const rows = poses.get(node.parent?.name as Model);
      if (disposed || !rows) {
        node.geometry.dispose();
        return;
      }
      const batch = new THREE.InstancedMesh(node.geometry, node.material, rows.length);
      batch.name = 'City detail / ' + node.name;
      rows.forEach(([x,z,yaw], i) => {
        matrix.makeRotationY(yaw).setPosition(x, .34, z);
        batch.setMatrixAt(i, matrix);
      });
      batch.receiveShadow = true;
      batch.computeBoundingSphere();
      batches.push(batch);
    });
    if (disposed || !batches.length) release();
    else root.add(...batches);
  } catch {
    release(); // Network errors must not block entering the stage.
  } finally {
    decoder.dispose();
  }
}
