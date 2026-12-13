import * as THREE from 'three';
import { BuildingBox, TrafficBox } from '../types';

export interface BlastHitTarget {
  index: number;
  awayNx: number;
  awayNz: number;
}

export interface CannonExplosionEvent {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  trafficHits: BlastHitTarget[];
  policeHits: BlastHitTarget[];
}

interface ShellProjectile {
  group: THREE.Group;
  light: THREE.PointLight;
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class WeaponSystem {
  private shells: ShellProjectile[] = [];
  private cursor = 0;
  private onExplosion?: (ev: CannonExplosionEvent) => void;

  constructor(
    scene: THREE.Scene,
    callbacks?: {
      onExplosion?: (ev: CannonExplosionEvent) => void;
    }
  ) {
    this.onExplosion = callbacks?.onExplosion;

    const coreGeo = new THREE.CylinderGeometry(0.11, 0.14, 1.45, 10);
    coreGeo.rotateX(Math.PI / 2);
    const haloGeo = new THREE.CylinderGeometry(0.24, 0.3, 2.2, 10);
    haloGeo.rotateX(Math.PI / 2);

    const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff5c0 });
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xff7b1a,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    for (let i = 0; i < 12; i++) {
      const group = new THREE.Group();
      const core = new THREE.Mesh(coreGeo, coreMat);
      const halo = new THREE.Mesh(haloGeo, haloMat);
      const light = new THREE.PointLight(0xff8c24, 10, 26, 1.8);
      group.add(core, halo, light);
      group.visible = false;
      scene.add(group);

      this.shells.push({
        group,
        light,
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 3.2,
      });
    }
  }

  public clear(): void {
    for (const s of this.shells) {
      s.active = false;
      s.group.visible = false;
    }
  }

  public fire(
    pos: THREE.Vector3,
    dir: THREE.Vector3,
    inheritedVx: number,
    inheritedVz: number
  ): void {
    const s = this.shells[this.cursor];
    this.cursor = (this.cursor + 1) % this.shells.length;

    const shellSpeed = 165;
    s.active = true;
    s.life = 0;
    s.maxLife = 3.2;
    s.x = pos.x;
    s.y = pos.y;
    s.z = pos.z;
    s.vx = dir.x * shellSpeed + inheritedVx * 0.45;
    s.vy = dir.y * shellSpeed + 1.8;
    s.vz = dir.z * shellSpeed + inheritedVz * 0.45;

    s.group.position.set(s.x, s.y, s.z);
    s.group.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz);
    s.group.visible = true;
  }

  private detonate(
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    traffic: TrafficBox[],
    police: TrafficBox[]
  ): void {
    const blastR = 15.0;
    const blastRSq = blastR * blastR;
    const trafficHits: BlastHitTarget[] = [];
    const policeHits: BlastHitTarget[] = [];

    for (let i = 0; i < traffic.length; i++) {
      const t = traffic[i];
      if (t.crashed) continue;
      const dx = t.x - x;
      const dz = t.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < blastRSq) {
        const d = Math.max(0.1, Math.sqrt(dSq));
        trafficHits.push({ index: t.index, awayNx: dx / d, awayNz: dz / d });
      }
    }

    for (let i = 0; i < police.length; i++) {
      const p = police[i];
      if (p.crashed) continue;
      const dx = p.x - x;
      const dz = p.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < blastRSq) {
        const d = Math.max(0.1, Math.sqrt(dSq));
        policeHits.push({ index: p.index, awayNx: dx / d, awayNz: dz / d });
      }
    }

    this.onExplosion?.({ x, y, z, vx, vz, trafficHits, policeHits });
  }

  public update(
    dt: number,
    getElevationAt: (x: number, z: number) => number,
    colliders: BuildingBox[],
    traffic: TrafficBox[],
    police: TrafficBox[]
  ): void {
    for (let i = 0; i < this.shells.length; i++) {
      const s = this.shells[i];
      if (!s.active) continue;

      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        s.group.visible = false;
        continue;
      }

      // 2 substeps per frame to prevent fast 165 m/s shells tunneling through vehicles or walls
      const steps = 2;
      const subDt = dt / steps;
      let hit = false;

      for (let step = 0; step < steps && !hit; step++) {
        s.vy -= 9.5 * subDt;
        s.x += s.vx * subDt;
        s.y += s.vy * subDt;
        s.z += s.vz * subDt;

        // Check non-crashed traffic vehicles
        for (let k = 0; k < traffic.length; k++) {
          const t = traffic[k];
          if (t.crashed) continue;
          const tY = getElevationAt(t.x, t.z) + 0.9;
          if (Math.hypot(s.x - t.x, s.z - t.z) < 3.6 && Math.abs(s.y - tY) < 3.2) {
            hit = true;
            break;
          }
        }

        // Check non-crashed police interceptors
        if (!hit) {
          for (let k = 0; k < police.length; k++) {
            const p = police[k];
            if (p.crashed) continue;
            const pY = getElevationAt(p.x, p.z) + 0.9;
            if (Math.hypot(s.x - p.x, s.z - p.z) < 3.8 && Math.abs(s.y - pY) < 3.4) {
              hit = true;
              break;
            }
          }
        }

        // Check buildings
        if (!hit) {
          for (let c = 0; c < colliders.length; c++) {
            const b = colliders[c];
            if (
              s.x >= b.minX &&
              s.x <= b.maxX &&
              s.z >= b.minZ &&
              s.z <= b.maxZ &&
              s.y <= b.height
            ) {
              hit = true;
              break;
            }
          }
        }

        // Check terrain / road surface
        if (!hit) {
          const groundY = getElevationAt(s.x, s.z);
          if (s.y <= groundY + 0.15) {
            s.y = groundY + 0.15;
            hit = true;
          }
        }
      }

      if (hit) {
        s.active = false;
        s.group.visible = false;
        this.detonate(s.x, s.y, s.z, s.vx * 0.35, s.vz * 0.35, traffic, police);
      } else {
        s.group.position.set(s.x, s.y, s.z);
        s.group.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz);
      }
    }
  }
}
