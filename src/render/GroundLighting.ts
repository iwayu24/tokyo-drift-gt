import * as THREE from 'three';
import type { CarTelemetry, VehicleId } from '../types';

type RoadCar = Exclude<VehicleId, 'tank'>;

// Wheel centres in chassis space, matching the rotated GLB and ExtraVehicles.
const footprints = {
  ferrari: { front: 1.16, rear: -1.50, track: .83, tire: .17, width: .94, length: 2.13, opacity: .54 },
  formula: { front: 1.72, rear: -1.62, track: .98, tire: .23, width: .68, length: 2.23, opacity: .62 },
  monster: { front: 1.62, rear: -1.62, track: 1.46, tire: .45, width: 1.15, length: 2.28, opacity: .31 },
} satisfies Record<RoadCar, object>;

// Bake the soft edges once, not per pixel per frame. DataTexture's first row
// is the bottom of the plane (vehicle +Z after the plane is laid flat).
function mask(width: number, height: number, sample: (x: number, z: number) => number) {
  const pixels = new Uint8Array(width * height * 4).fill(255);
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const x = (col + .5) * 2 / width - 1;
      const z = 1 - (row + .5) * 2 / height;
      pixels[(row * width + col) * 4 + 3] = Math.round(255 * sample(x, z));
    }
  }
  const map = new THREE.DataTexture(pixels, width, height);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function contactMask(vehicle: RoadCar) {
  const f = footprints[vehicle];
  return mask(128, 192, (u, v) => {
    const x = Math.abs(u * 2.6), z = v * 3.4;
    const chassis = (x / f.width) ** 4 + (z / f.length) ** 4;
    const underbody = f.opacity * Math.exp(-.74 * chassis);
    const axleDistance = Math.min(Math.abs(z - f.front), Math.abs(z - f.rear));
    const tire = ((x - f.track) / f.tire) ** 2 + (axleDistance / (f.tire + .12)) ** 2;
    const contact = .62 * Math.exp(-tire) + .21 * Math.exp(-.32 * tire);
    return 1 - (1 - underbody) * (1 - contact);
  });
}

/** A single ground-aligned draw, independent of suspension and body lean. */
export class ContactShadow extends THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  private readonly maps = {
    ferrari: contactMask('ferrari'),
    formula: contactMask('formula'),
    monster: contactMask('monster'),
  };

  constructor() {
    super(new THREE.PlaneGeometry(5.2, 6.8), new THREE.MeshBasicMaterial({
      color: 0x000000, transparent: true, depthWrite: false, toneMapped: false,
    }));
    this.material.map = this.maps.ferrari;
    this.rotation.x = -Math.PI / 2;
    this.position.y = .035;
    this.name = 'Road vehicle contact shadow';
  }

  update({ vehicleId, isAirborne }: Pick<CarTelemetry, 'vehicleId' | 'isAirborne'>) {
    this.visible = !isAirborne && vehicleId !== 'tank';
    if (vehicleId !== 'tank') this.material.map = this.maps[vehicleId];
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    for (const map of Object.values(this.maps)) map.dispose();
  }
}

/** Shared by all instanced lamps. Soft cutoff keeps adjacent pools seamless. */
export function createLampPoolMaterial() {
  const map = mask(96, 96, (x, z) => {
    const d2 = x * x + z * z;
    return Math.max(0, 1 - d2) ** 2 / (1 + 2 * d2);
  });
  const material = new THREE.MeshBasicMaterial({
    map, color: 0xffd7a2, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false,
  });
  // The stage owner disposes materials, not their textures.
  material.addEventListener('dispose', () => map.dispose());
  return material;
}
