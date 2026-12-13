/// <reference types="vite/client" />
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { addUrbanFrontages } from './UrbanFrontages.ts';

type Model = 'AsterTower' | 'NagiArcade' | 'TokiHall' | 'MidoriCourt';
type Landmark = readonly [name: Model, x: number, z: number, quarterTurns: number];

// Anchors are lot centres, not independent scene props. A changed street grid
// therefore keeps its original buildings instead of spawning misplaced towers.
const tokyo: Landmark[] = [
  ['TokiHall', -57.75, 101.25, 1],
  ['MidoriCourt', 57.75, 101.25, -1],
  ['NagiArcade', 57.75, 57.75, -1],
  ['AsterTower', -57.75, -57.75, 1],
  ['AsterTower', 40.5, -176.5, 0],
  ['MidoriCourt', -176.5, 40.5, 1],
];
const ginza: Landmark[] = [
  ['NagiArcade', 176.5, -95.5, -1],
  ['NagiArcade', 101.25, 57.75, 1],
  ['AsterTower', 101.25, -101.25, 1],
  ['AsterTower', 176.5, 40.5, -1],
  ['MidoriCourt', 176.5, -40.5, -1],
  ['TokiHall', -57.75, 57.75, 1],
];

export function landmarkAt(x: number, z: number, isGinza: boolean) {
  return (isGinza ? ginza : tokyo).find(([, px, pz]) => px === x && pz === z);
}

type Sink = { root: THREE.Group; emissives: THREE.MeshStandardMaterial[] };

export async function loadBlenderBuildings(
  sink: Sink, sites: Landmark[], replaceFallback: () => void,
): Promise<void> {
  if (!sites.length || typeof window === 'undefined') return;
  const base = import.meta.env.BASE_URL;
  const draco = new DRACOLoader().setDecoderPath(base + 'draco/').setWorkerLimit(1);
  const batches: THREE.InstancedMesh[] = [];
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.MeshStandardMaterial>();
  let removed = false;
  const dispose = () => {
    removed = true;
    sink.root.removeEventListener('removed', dispose);
    for (const batch of batches) {
      batch.removeFromParent();
      batch.dispose();
    }
    geometries.forEach(g => g.dispose());
    materials.forEach(m => {
      const index = sink.emissives.indexOf(m);
      if (index >= 0) sink.emissives.splice(index, 1);
      m.dispose();
    });
  };
  sink.root.addEventListener('removed', dispose);
  try {
    const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(base + 'models/city-buildings.glb');
    gltf.scene.traverse(obj => {
      if (obj instanceof THREE.Mesh) {
        geometries.add(obj.geometry);
        materials.add(obj.material);
      }
    });
    if (removed) { dispose(); return; }

    const matrix = new THREE.Matrix4();
    for (const model of new Set(sites.map(([name]) => name))) {
      const pref = gltf.scene.getObjectByName(model);
      if (!pref || pref.children.length !== 4) throw new Error('Incomplete building: ' + model);
      const poses = sites.filter(([name]) => name === model);
      for (const part of pref.children) {
        if (!(part instanceof THREE.Mesh)) throw new Error('Missing part: ' + part.name);
        // Discard the catalogue layout on the prefab root. Children are authored
        // in local metre coordinates relative to its ground-centred pivot.
        const batch = new THREE.InstancedMesh(part.geometry, part.material, poses.length);
        batch.name = 'Architecture / ' + part.name;
        batch.castShadow = part.name.endsWith('_Shell') || part.name.endsWith('_Glass');
        batch.receiveShadow = true;
        poses.forEach(([, x, z, turns], i) => {
          matrix.makeRotationY(turns * Math.PI / 2).setPosition(x, .34, z);
          batch.setMatrixAt(i, matrix.multiply(part.matrix));
        });
        batch.computeBoundingSphere();
        batches.push(batch);
      }
    }
    for (const mat of materials) {
      if (mat.emissive.getHex() !== 0) {
        mat.emissiveIntensity = sink.emissives[0]?.emissiveIntensity ?? 1;
        sink.emissives.push(mat);
      }
    }
    // Commit in one turn, only after every model has decoded successfully.
    replaceFallback();
    sink.root.add(...batches);
    void addUrbanFrontages(sink, sites);
  } catch {
    dispose(); // Retain the existing complete procedural streetscape on network/decoder failure.
  } finally {
    draco.dispose();
  }
}
