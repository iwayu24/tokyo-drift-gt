import * as THREE from 'three';
import { wheelInstance, type WheelMotion } from './TrafficWheels';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Outer envelope in meters, including side mirrors, LED lenses and cargo step.
// Measured from the exported mesh extrema; shared by collision, spawn spacing and LOD.
export const trafficBodies = {
  sedan: [2.17, 4.48, 1.47], van: [2.07, 3.98, 1.89],
  hatch: [2.05, 3.81, 1.485], wagon: [2.20, 4.68, 1.53],
  bus: [2.42, 6.41, 2.73], delivery: [2.24, 5.04, 2.63],
} as const;
export type Body = keyof typeof trafficBodies;
export interface TrafficVisual {
  wheelMotion: WheelMotion;
  rollGroup: THREE.Group;
  paint: THREE.Color;
  model: Body;
  taxi: boolean;
  braking: boolean;
}

interface Part {
  model: Body;
  kind: string;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  mesh?: THREE.InstancedMesh;
  hubs?: THREE.Matrix4[];
}

const brake = new THREE.Color(0xff283c);
const running = new THREE.Color(0xa60f20);
const detailRangeSq = 160 * 160;

// A handful of low-detail instances for the horizon and while the single GLB is loading.
// All meshes share the same local origin: the existing rollover pivot, 0.65 m off the road.
function silhouettes(): Part[] {
  const parts: Part[] = [];
  const pearl = new THREE.MeshStandardMaterial({ metalness: .32, roughness: .3 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x132633, roughness: .18 });
  const lights = new THREE.MeshBasicMaterial();
  for (const model of Object.keys(trafficBodies) as Body[]) {
    const [width, length, height] = trafficBodies[model];
    const wide = model === 'van' || model === 'bus' || model === 'delivery';
    const depth = wide ? .89 : model === 'sedan' ? .55 : .7;
    parts.push(
      { model, kind: 'paint', material: pearl,
        geometry: new THREE.BoxGeometry(width - .34, .78, length).translate(0, -.13, 0) },
      { model, kind: model === 'delivery' ? 'paint' : 'glass', material: model === 'delivery' ? pearl : glass,
        geometry: new THREE.BoxGeometry(width * .74, height - .9, length * depth)
          .translate(0, height / 2 - .2, wide ? 0 : -.14) },
      { model, kind: 'brake', material: lights,
        geometry: new THREE.BoxGeometry(width * .68, .12, .035).translate(0, .04, -length / 2) },
    );
  }
  return parts;
}

export class TrafficFleet {
  private readonly distant = silhouettes();
  private readonly detailed: Part[] = [];
  private capacity = 0;
  private readonly wheelMatrix = new THREE.Matrix4();

  constructor(private readonly scene: THREE.Scene) {
    const draco = new DRACOLoader().setDecoderPath('/draco/').setWorkerLimit(1);
    const loader = new GLTFLoader().setDRACOLoader(draco);
    loader.loadAsync('/models/traffic.glb').then(({ scene }) => {
      const parts: Part[] = [];
      const led = new THREE.MeshBasicMaterial();
      scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const [model, kind] = obj.name.split('_');
        if (kind === 'wheelrubber' || kind === 'wheelalloy') {
          // Share each corner's geometry and material, drawing all tires in one batch
          // per body type and all rims in a second one. Preserve individual hub offsets.
          let batch = parts.find(p => p.model === model && p.kind === kind);
          if (!batch) {
            batch = { model: model as Body, kind, geometry: obj.geometry, material: obj.material, hubs: [] };
            parts.push(batch);
          }
          obj.updateMatrix();
          batch.hubs!.push(obj.matrix.clone());
          return;
        }
        if (kind === 'windows') obj.material.depthWrite = false;
        if (kind === 'brake') obj.material.dispose();
        parts.push({ model: model as Body, kind, geometry: obj.geometry, material: kind === 'brake' ? led : obj.material });
      });
      this.detailed.push(...parts);
      this.allocate(this.detailed);
    }).catch((error) => {
      console.warn('Traffic: using lightweight silhouettes because the street fleet could not load.', error);
    }).finally(() => draco.dispose());
  }

  // Buffers outlive the stage: changing routes never fetches the asset or reallocates at the same count.
  private allocate(parts: Part[]) {
    if (!this.capacity) return;
    for (const part of parts) {
      if (part.mesh) {
        this.scene.remove(part.mesh);
        part.mesh.dispose();
      }
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, this.capacity * (part.hubs?.length ?? 1));
      mesh.name = 'Traffic ' + part.model + ' ' + part.kind;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.castShadow = part.kind === 'paint' || part.kind === 'glass';
      mesh.receiveShadow = true;
      // A moving fleet has no stationary bounding sphere. Range selection happens below.
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      part.mesh = mesh;
    }
  }

  private append(parts: Part[], car: TrafficVisual) {
    for (const part of parts) {
      if (part.model !== car.model || (part.kind === 'taxi' && !car.taxi)) continue;
      const mesh = part.mesh!;
      if (part.hubs) {
        for (const hub of part.hubs) {
          mesh.setMatrixAt(mesh.count++, wheelInstance(this.wheelMatrix, car.rollGroup.matrixWorld, hub, car.wheelMotion));
        }
        continue;
      }
      const slot = mesh.count++;
      mesh.setMatrixAt(slot, car.rollGroup.matrixWorld);
      if (part.kind === 'paint') mesh.setColorAt(slot, car.paint);
      if (part.kind === 'brake') mesh.setColorAt(slot, car.braking ? brake : running);
    }
  }

  draw(cars: TrafficVisual[], playerX: number, playerZ: number) {
    if (cars.length > this.capacity) {
      this.capacity = cars.length;
      this.allocate(this.distant);
      this.allocate(this.detailed);
    }
    for (const parts of [this.distant, this.detailed]) {
      for (const part of parts) if (part.mesh) part.mesh.count = 0;
    }
    for (const car of cars) {
      car.rollGroup.updateWorldMatrix(true, false);
      const m = car.rollGroup.matrixWorld.elements;
      const close = (m[12] - playerX) ** 2 + (m[14] - playerZ) ** 2 < detailRangeSq;
      this.append(close && this.detailed.length ? this.detailed : this.distant, car);
    }
    for (const parts of [this.distant, this.detailed]) {
      for (const { mesh } of parts) {
        if (!mesh) continue;
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
  }
}
