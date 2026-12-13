import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface TrafficVisual {
  rollGroup: THREE.Group;
  paint: THREE.Color;
  isVan: boolean;
  taxi: boolean;
  braking: boolean;
}

interface Part {
  van: boolean;
  kind: string;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  mesh?: THREE.InstancedMesh;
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
  for (const van of [false, true]) {
    const width = van ? 1.72 : 1.82, length = van ? 3.85 : 4.35;
    parts.push(
      { van, kind: 'paint', material: pearl, geometry: new THREE.BoxGeometry(width, .78, length).translate(0, -.13, 0) },
      { van, kind: 'glass', material: glass,
        geometry: new THREE.BoxGeometry(width * .84, van ? .96 : .54, length * (van ? .82 : .55))
          .translate(0, van ? .73 : .52, -.14) },
      { van, kind: 'brake', material: lights,
        geometry: new THREE.BoxGeometry(width * .76, .12, .035).translate(0, .04, -length / 2) },
    );
  }
  return parts;
}

export class TrafficFleet {
  private readonly distant = silhouettes();
  private readonly detailed: Part[] = [];
  private capacity = 0;

  constructor(private readonly scene: THREE.Scene) {
    const draco = new DRACOLoader().setDecoderPath('/draco/').setWorkerLimit(1);
    const loader = new GLTFLoader().setDRACOLoader(draco);
    loader.loadAsync('/models/traffic.glb').then(({ scene }) => {
      const parts: Part[] = [];
      const led = new THREE.MeshBasicMaterial();
      scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const [model, kind] = obj.name.split('_');
        if (kind === 'brake') obj.material.dispose();
        parts.push({ van: model === 'van', kind, geometry: obj.geometry, material: kind === 'brake' ? led : obj.material });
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
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, this.capacity);
      mesh.name = 'Traffic ' + (part.van ? 'van ' : 'sedan ') + part.kind;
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
      if (part.van !== car.isVan || (part.kind === 'taxi' && !car.taxi)) continue;
      const mesh = part.mesh!;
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
