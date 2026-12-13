/// <reference types="vite/client" />
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

type Prop = 'Shelter' | 'Bicycle' | 'Drinks' | 'PostBox' | 'Utility' | 'Wayfinder' | 'Tactile';
type Pose = [x: number, z: number, yaw: number];
const sidewalkHeight = .34;

/** One batch per Blender part. All props are decorative, within existing pavement bounds. */
export class CityKit {
  private readonly poses = new Map<Prop, Pose[]>();
  private readonly batches: THREE.InstancedMesh[] = [];
  private readonly materials = new Set<THREE.Material>();
  private requested = false;
  private disposed = false;

  constructor(private readonly root: THREE.Group, private readonly ginza: boolean) {}

  block(minX: number, maxX: number, minZ: number, maxZ: number): void {
    const x = (minX + maxX) / 2, z = (minZ + maxZ) / 2;
    if (maxX - minX < 60 || maxZ - minZ < 60) return;
    const add = (name: Prop, px: number, pz: number, yaw: number) => {
      const rows = this.poses.get(name) ?? [];
      rows.push([px, pz, yaw]);
      this.poses.set(name, rows);
    };
    // Vary block rhythm, without Math.random or adding anything in the carriageway.
    const ix = Math.floor(x / 136), iz = Math.floor(z / 136);
    const right = ((ix + iz + Number(this.ginza)) & 1) === 0;
    const curb = right ? maxX : minX;
    const side = right ? 1 : -1;
    const yaw = side * Math.PI / 2;
    add('Utility', x + 10, minZ + 2.05, Math.PI);
    add('Wayfinder', x + (right ? 18 : -18), maxZ - 1.12, 0);
    if ((ix - iz) % 3 !== 0) add('PostBox', x - 7, maxZ - 1.9, 0);

    // Concentrate the more detailed furniture near the station and shopping boulevards.
    if (Math.abs(x) > 250 || Math.abs(z) > 250) return;
    const busZ = z + (right ? -6 : 6);
    add('Shelter', curb - side * 2.1, busZ, yaw);
    for (let i = -2; i <= 2; i++) add('Tactile', curb - side * .77, busZ + 2.4 * i, yaw);
    add('Bicycle', curb - side * 1.95, busZ - 5.2, yaw + .14);
    const opposite = right ? minX : maxX;
    add('Drinks', opposite + side * 2.25, z + 8, -yaw);
    add('Bicycle', opposite + side * 1.9, z + 10.2, -yaw - .2);
    add('PostBox', opposite + side * 1.6, z - 11, -yaw);
  }

  async load(): Promise<void> {
    if (this.disposed || this.requested || !this.poses.size) return;
    this.requested = true;
    const base = import.meta.env.BASE_URL;
    const decoder = new DRACOLoader().setDecoderPath(base + 'draco/').setWorkerLimit(1);
    try {
      const gltf = await new GLTFLoader().setDRACOLoader(decoder).loadAsync(base + 'models/city-kit.glb');
      const matrix = new THREE.Matrix4();
      gltf.scene.traverse(part => {
        if (!(part instanceof THREE.Mesh)) return;
        // Glass and under-canopy lights anchor to their shell, without extra poses.
        const name = part.name.replace(/(Glass|Light)$/, '') as Prop;
        const rows = this.poses.get(name);
        const material = part.material as THREE.MeshStandardMaterial;
        if (this.disposed || !rows) {
          part.geometry.dispose();
          if (this.disposed) material.dispose();
          return;
        }
        this.materials.add(material);
        if (material.transparent) {
          material.depthWrite = false;
          material.forceSinglePass = true;
        }
        const batch = new THREE.InstancedMesh(part.geometry, material, rows.length);
        batch.name = 'Sidewalk / ' + part.name;
        batch.receiveShadow = true;
        rows.forEach(([x, z, yaw], i) => {
          matrix.makeRotationY(yaw).setPosition(x, sidewalkHeight, z);
          batch.setMatrixAt(i, matrix);
        });
        batch.computeBoundingSphere();
        this.batches.push(batch);
        this.root.add(batch);
      });
    } catch {
      // Optional scenery must never prevent driving or changing stages.
      this.requested = false;
    } finally {
      decoder.dispose();
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const mesh of this.batches) {
      mesh.removeFromParent();
      mesh.dispose();
      mesh.geometry.dispose();
    }
    this.materials.forEach(mat => mat.dispose());
    this.materials.clear();
    this.batches.length = 0;
    this.poses.clear();
  }
}
