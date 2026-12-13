/// <reference types="vite/client" />
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

type Site = readonly [model: string, x: number, z: number, quarterTurns: number];
type Sink = { root: THREE.Group; emissives: THREE.MeshStandardMaterial[] };
type Pose = readonly [model: string, x: number, y: number, z: number, quarterTurns: number];

/** These details belong to particular lots and require the real landmark meshes.
 * Never infer an anchor from a procedural building or the road surface. */
export function frontagePoses(sites: readonly Site[]): Pose[] {
  const poses: Pose[] = [];
  function has(...site: Site) {
    return sites.some(s => s.every((value,i) => value === site[i]));
  }
  if (has('TokiHall', -57.75, 101.25, 1)) {
    poses.push(['RailWing', -43.49, .34, 114.9, 1], ['RotaryGarden', 0, .90, 0, 0]);
  }
  if (has('NagiArcade', 57.75, 57.75, -1) && has('MidoriCourt', 57.75, 101.25, -1)) {
    poses.push(['SkyPortico', 49, .34, 81.25, -1]);
  }
  // Plant deck is 22.62 m above the pavement. Offset from the central antenna room.
  for (const [model,x,z,turns] of sites) {
    if (model === 'MidoriCourt' && Math.abs(turns) === 1) {
      poses.push(['AirPlant', x + turns * 6.13, 22.96, z, turns]);
    }
  }
  if (has('NagiArcade', 176.5, -95.5, -1)) {
    poses.push(['PearlFacade', 159.71, 5.37, -95.5, -1]);
    if (has('MidoriCourt', 176.5, -40.5, -1)) {
      // The lane is in the setback between two shops; +Z local points towards -X.
      const shop = (name: string, right: number, up: number, front: number) =>
        poses.push([name, 159.35-front, .34+up, -68+right, -1]);
      shop('MarketAlley', 0, 0, 0);
      shop('CeramicShelf', -2.97, 0, 3.18);
      shop('LeatherDisplay', 2.97, 0, 3.18);
      shop('KiroSign', -3.61, 3.36, 4.01);
      shop('AimuSign', 3.61, 3.36, 4.01);
    }
  }
  return poses;
}

export async function addUrbanFrontages(sink: Sink, sites: readonly Site[]): Promise<void> {
  const poses = frontagePoses(sites);
  if (!poses.length || typeof window === 'undefined') return;
  const { root, emissives } = sink;
  const batches: THREE.InstancedMesh[] = [];
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.MeshStandardMaterial>();
  let gone = false;
  function release() {
    gone = true;
    root.removeEventListener('removed', release);
    for (const batch of batches) {
      batch.removeFromParent();
      batch.dispose();
    }
    for (const material of materials) {
      const index = emissives.indexOf(material);
      if (index !== -1) emissives.splice(index, 1);
      material.dispose();
    }
    geometries.forEach(g => g.dispose());
    batches.length = 0;
    materials.clear();
    geometries.clear();
  }
  root.addEventListener('removed', release);
  const base = import.meta.env.BASE_URL;
  const decoder = new DRACOLoader().setDecoderPath(base + 'draco/').setWorkerLimit(1);
  try {
    const { scene } = await new GLTFLoader().setDRACOLoader(decoder).loadAsync(base + 'models/urban-frontages.glb');
    scene.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      geometries.add(node.geometry);
      materials.add(node.material);
    });
    if (gone) { release(); return; }
    const matrix = new THREE.Matrix4();
    for (const name of new Set(poses.map(p => p[0]))) {
      const anchor = scene.getObjectByName(name);
      if (!anchor?.children.length) throw new Error('Missing urban prefab: ' + name);
      const rows = poses.filter(p => p[0] === name);
      for (const part of anchor.children) {
        if (!(part instanceof THREE.Mesh)) throw new Error('Invalid urban prefab: ' + name);
        const batch = new THREE.InstancedMesh(part.geometry, part.material, rows.length);
        batch.name = 'Urban / ' + part.name;
        rows.forEach(([,x,y,z,turns],i) => {
          matrix.makeRotationY(turns*Math.PI/2).setPosition(x,y,z);
          batch.setMatrixAt(i, matrix.multiply(part.matrix));
        });
        batch.receiveShadow = true;
        batch.computeBoundingSphere();
        batches.push(batch);
      }
    }
    for (const material of materials) {
      if (material.emissive.getHex()) {
        material.emissiveIntensity = emissives[0]?.emissiveIntensity ?? 1;
        emissives.push(material);
      }
    }
    root.add(...batches);
  } catch {
    release(); // Keep the base buildings intact on a network or decoding error.
  } finally {
    decoder.dispose();
  }
}
