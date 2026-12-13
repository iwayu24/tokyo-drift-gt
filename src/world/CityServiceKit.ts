/// <reference types="vite/client" />

import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const parts = ['service_crates', 'service_cabinet', 'service_condenser', 'service_cart', 'service_stop'] as const;
type Part = typeof parts[number];
type Placement = { part: Part; x: number; z: number; yaw: number };
type Box = { minX: number; maxX: number; minZ: number; maxZ: number };

export function servicePlacements(bounds: Box, ginza: boolean): Placement[] {
  const { minX, maxX, minZ, maxZ } = bounds;
  const w = maxX - minX, d = maxZ - minZ, cx = (maxX + minX) * .5, cz = (maxZ + minZ) * .5;
  if (w < 32 || d < 32 || Math.abs(cx) > 230 || Math.abs(cz) > 230) return [];
  // Leave principal north/south sidewalk edges to the passenger/public furniture kit.
  const edge = ginza ? (cx >= 136 ? minX : maxX) : (cx < 0 ? maxX : minX);
  const inward = edge === minX ? 1 : -1;
  const yaw = -inward * Math.PI / 2;
  const x = edge + inward * 4.2;
  const z = cz + (ginza ? .21 : -.24) * d;
  return [
    { part: 'service_cabinet', x, z: z - 3.4, yaw },
    { part: ginza ? 'service_cart' : 'service_condenser', x: x + inward * .12, z: z - 1.1, yaw },
    { part: 'service_crates', x: x + inward * .22, z: z + .65, yaw },
    { part: 'service_stop', x: x - inward * .9, z: z + 2.5, yaw },
  ];
}

export class CityServiceKit {
  private readonly group = new THREE.Group();
  private readonly batch: Placement[] = [];
  private source: THREE.Group | null = null;
  private disposed = false;

  constructor(sceneRoot: THREE.Group) {
    this.group.name = 'Blender equipment at service entrances';
    sceneRoot.add(this.group);
  }

  block(minX: number, maxX: number, minZ: number, maxZ: number, ginza: boolean) {
    this.batch.push(...servicePlacements({ minX, maxX, minZ, maxZ }, ginza));
  }

  load() {
    if (this.batch.length === 0) return;
    const draco = new DRACOLoader().setDecoderPath(import.meta.env.BASE_URL + 'draco/').setWorkerLimit(1);
    new GLTFLoader().setDRACOLoader(draco).load(
      import.meta.env.BASE_URL + 'models/city-service-kit.glb',
      ({ scene }) => {
        draco.dispose();
        if (this.disposed) {
          this.disposeResources(scene);
          return;
        }
        this.source = scene;
        scene.updateMatrixWorld(true);
        const holder = new THREE.Object3D();
        const m = new THREE.Matrix4();
        const invOrigin = new THREE.Matrix4();
        const fromMesh = new THREE.Matrix4();
        for (const part of parts) {
          const node = scene.getObjectByName(part);
          if (!node) continue;
          const locations = this.batch.filter(p => p.part === part);
          if (locations.length === 0) continue;
          invOrigin.copy(node.matrixWorld).invert();
          node.traverse(child => {
            if (!(child instanceof THREE.Mesh)) return;
            const instances = new THREE.InstancedMesh(child.geometry, child.material, locations.length);
            fromMesh.multiplyMatrices(invOrigin, child.matrixWorld);
            locations.forEach(({ x, z, yaw }, i) => {
              holder.position.set(x, .34, z);
              holder.rotation.set(0, yaw, 0);
              holder.updateMatrix();
              m.multiplyMatrices(holder.matrix, fromMesh);
              instances.setMatrixAt(i, m);
            });
            instances.receiveShadow = true;
            if (part === 'service_cabinet' || part === 'service_crates') instances.castShadow = true;
            instances.computeBoundingSphere();
            this.group.add(instances);
          });
        }
      },
      undefined,
      () => { draco.dispose(); }, // Decorations must not block stage loading.
    );
  }

  dispose() {
    this.disposed = true;
    for (const child of this.group.children) {
      if (child instanceof THREE.InstancedMesh) child.dispose();
    }
    this.group.removeFromParent();
    this.group.clear();
    if (this.source) this.disposeResources(this.source);
    this.source = null;
  }

  private disposeResources(source: THREE.Group) {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    source.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      geometries.add(child.geometry);
      for (const material of Array.isArray(child.material) ? child.material : [child.material]) materials.add(material);
    });
    geometries.forEach(g => g.dispose());
    materials.forEach(m => m.dispose());
  }
}
