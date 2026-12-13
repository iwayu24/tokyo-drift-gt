import * as THREE from 'three';
import { RealRoadSegment, TrafficBox } from '../types';

interface TrafficVehicle {
  group: THREE.Group;
  rollGroup: THREE.Group;
  segment: RealRoadSegment;
  pointIndex: number;
  dir: 1 | -1;
  laneOffset: number;
  x: number;
  y: number;
  z: number;
  speed: number;
  baseSpeed: number;
  heading: number;
  halfW: number;
  halfL: number;
  brakeMesh: THREE.Mesh;

  // Dynamic crash & rollover physics state
  crashed: boolean;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotZ: number;
  angVx: number;
  angVy: number;
  angVz: number;
  crashTimer: number;
  smokeAccum: number;
}

export class TrafficManager {
  private scene: THREE.Scene;
  private vehicles: TrafficVehicle[] = [];
  private getElevationAt: (x: number, z: number) => number;
  private onCrashBounce?: (x: number, y: number, z: number, intensity: number) => void;
  private onCrashedSmoke?: (x: number, y: number, z: number) => void;

  constructor(
    scene: THREE.Scene,
    getElevationAt: (x: number, z: number) => number,
    callbacks?: {
      onCrashBounce?: (x: number, y: number, z: number, intensity: number) => void;
      onCrashedSmoke?: (x: number, y: number, z: number) => void;
    }
  ) {
    this.scene = scene;
    this.getElevationAt = getElevationAt;
    this.onCrashBounce = callbacks?.onCrashBounce;
    this.onCrashedSmoke = callbacks?.onCrashedSmoke;
  }

  public setRoads(
    segments: RealRoadSegment[],
    count = 32,
    spawnNear?: { x: number; z: number; heading: number }
  ): void {
    for (const v of this.vehicles) {
      this.scene.remove(v.group);
    }
    this.vehicles = [];

    const drivable = segments.filter((s) => s.isMajor && s.length >= 40 && s.points.length >= 2);
    if (drivable.length === 0) return;

    const palette = [
      { body: 0xe6eaf2, roofLamp: false },
      { body: 0x1a1f28, roofLamp: false },
      { body: 0x168052, roofLamp: true },
      { body: 0xebbc28, roofLamp: true },
      { body: 0x2d4b7a, roofLamp: false },
      { body: 0x8e96a3, roofLamp: false },
    ];

    const sharedWheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
    sharedWheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.7 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x121924,
      roughness: 0.1,
      metalness: 0.3,
      clearcoat: 1.0,
    });
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff6dc });
    const taxiLampMat = new THREE.MeshBasicMaterial({ color: 0xffc83d });

    for (let i = 0; i < count; i++) {
      const seg = drivable[i % drivable.length];
      const ptCount = seg.points.length;

      let startIdx = Math.floor(((i * 17 + 3) % Math.max(1, ptCount - 1)));
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;

      // Guarantee first 2 traffic cars spawn visibly ahead of the player's starting avenue
      if (i < 2 && spawnNear) {
        let bestIdx = 0;
        let bestScore = Infinity;
        const targetX = spawnNear.x + Math.sin(spawnNear.heading) * (i === 0 ? 75 : 155);
        const targetZ = spawnNear.z + Math.cos(spawnNear.heading) * (i === 0 ? 75 : 155);
        for (let k = 0; k < ptCount - 1; k++) {
          const d2 = (seg.points[k].x - targetX) ** 2 + (seg.points[k].z - targetZ) ** 2;
          if (d2 < bestScore) {
            bestScore = d2;
            bestIdx = k;
          }
        }
        startIdx = bestIdx;
      }

      const nextIdx =
        dir === 1
          ? Math.min(ptCount - 1, startIdx + 1)
          : Math.max(0, startIdx - 1);
      const p0 = seg.points[startIdx];
      const p1 = seg.points[nextIdx === startIdx ? Math.min(ptCount - 1, startIdx + 1) : nextIdx];

      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const heading = Math.atan2(dx, dz);
      const leftX = Math.cos(heading);
      const leftZ = -Math.sin(heading);
      const laneOffset = seg.width >= 20 ? 4.2 : 3.2;

      const x = p0.x + leftX * laneOffset;
      const z = p0.z + leftZ * laneOffset;
      const y = this.getElevationAt(x, z);

      const style = palette[i % palette.length];
      const isKeiVan = i % 5 === 4;

      const g = new THREE.Group();
      const rollGroup = new THREE.Group();
      // Pivot rollGroup around center of mass (y = 0.65m) so rollover flips cleanly on side/roof!
      rollGroup.position.y = 0.65;
      g.add(rollGroup);

      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: style.body,
        metalness: 0.55,
        roughness: 0.26,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
      });

      const bodyW = isKeiVan ? 1.72 : 1.82;
      const bodyL = isKeiVan ? 3.85 : 4.35;
      const lowerH = isKeiVan ? 0.75 : 0.62;

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(bodyW, lowerH, bodyL), bodyMat);
      chassis.position.y = 0.58 - 0.65;
      chassis.castShadow = true;
      rollGroup.add(chassis);

      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(bodyW * 0.88, isKeiVan ? 0.72 : 0.52, bodyL * (isKeiVan ? 0.72 : 0.5)),
        glassMat
      );
      cabin.position.set(0, 0.58 + lowerH * 0.5 + (isKeiVan ? 0.32 : 0.22) - 0.65, isKeiVan ? 0.15 : -0.1);
      rollGroup.add(cabin);

      if (style.roofLamp) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.26), taxiLampMat);
        lamp.position.set(0, 1.5 - 0.65, 0.1);
        rollGroup.add(lamp);
      }

      const hlL = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.16), headMat);
      hlL.position.set(-0.58, 0.64 - 0.65, bodyL * 0.5 + 0.01);
      const hlR = hlL.clone();
      hlR.position.x = 0.58;
      rollGroup.add(hlL, hlR);

      const brakeMat = new THREE.MeshBasicMaterial({ color: 0xcc1828 });
      const tailBar = new THREE.Mesh(new THREE.PlaneGeometry(bodyW * 0.82, 0.15), brakeMat);
      tailBar.position.set(0, 0.66 - 0.65, -bodyL * 0.5 - 0.01);
      tailBar.rotation.y = Math.PI;
      rollGroup.add(tailBar);

      const wheelPositions = [
        [-bodyW * 0.47, 0.32 - 0.65, bodyL * 0.31],
        [bodyW * 0.47, 0.32 - 0.65, bodyL * 0.31],
        [-bodyW * 0.47, 0.32 - 0.65, -bodyL * 0.31],
        [bodyW * 0.47, 0.32 - 0.65, -bodyL * 0.31],
      ];
      for (const [wx, wy, wz] of wheelPositions) {
        const w = new THREE.Mesh(sharedWheelGeo, wheelMat);
        w.position.set(wx, wy, wz);
        rollGroup.add(w);
      }

      g.position.set(x, y, z);
      g.rotation.y = heading;
      this.scene.add(g);

      const baseSpeed = 11 + (i % 5) * 1.9;
      this.vehicles.push({
        group: g,
        rollGroup,
        segment: seg,
        pointIndex: nextIdx,
        dir,
        laneOffset,
        x,
        y,
        z,
        speed: baseSpeed,
        baseSpeed,
        heading,
        halfW: bodyW * 0.5,
        halfL: bodyL * 0.5,
        brakeMesh: tailBar,
        crashed: false,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0,
        rotZ: 0,
        angVx: 0,
        angVy: 0,
        angVz: 0,
        crashTimer: 0,
        smokeAccum: 0,
      });
    }
  }

  /**
   * Launches and flips a struck opponent vehicle into a dramatic 3D rollover (横転)!
   */
  public triggerCrash(
    index: number,
    hitVx: number,
    hitVz: number,
    impactSpeed: number,
    awayNx: number,
    awayNz: number
  ): void {
    const v = this.vehicles[index];
    if (!v || v.crashed) return;

    v.crashed = true;
    v.crashTimer = 0;
    v.smokeAccum = 0;

    const launch = Math.max(9, Math.min(38, impactSpeed * 0.72));
    v.vx = awayNx * launch + hitVx * 0.48;
    v.vz = awayNz * launch + hitVz * 0.48;
    v.vy = 4.6 + Math.min(10.5, impactSpeed * 0.16);

    // Determine roll direction relative to car's local side so it flips realistically sideways/over!
    const leftX = Math.cos(v.heading);
    const leftZ = -Math.sin(v.heading);
    const sideDot = awayNx * leftX + awayNz * leftZ;
    const rollSign = sideDot >= 0 ? 1 : -1;

    v.angVz = rollSign * (6.2 + Math.min(6.5, impactSpeed * 0.12));
    v.angVx = (Math.random() - 0.5) * 4.5;
    v.angVy = (Math.random() - 0.5) * 5.2;
    (v.brakeMesh.material as THREE.MeshBasicMaterial).color.setHex(0xff283c);
  }

  public update(dt: number, playerX: number, playerZ: number): void {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];

      // 1. Dynamic Rollover Physics for Crashed Opponent Cars
      if (v.crashed) {
        v.crashTimer += dt;
        v.vy -= 22 * dt;
        v.x += v.vx * dt;
        v.y += v.vy * dt;
        v.z += v.vz * dt;

        v.rotX += v.angVx * dt;
        v.heading += v.angVy * dt;
        v.rotZ += v.angVz * dt;

        const floorY = this.getElevationAt(v.x, v.z);
        if (v.y < floorY) {
          v.y = floorY;
          if (v.vy < -3.0) {
            this.onCrashBounce?.(v.x, floorY, v.z, Math.abs(v.vy) * 1.4);
          }
          v.vy = Math.abs(v.vy) * 0.32;
          if (v.vy < 0.8) v.vy = 0;
          v.vx *= 0.82;
          v.vz *= 0.82;
          v.angVx *= 0.72;
          v.angVy *= 0.76;
          // Settle naturally onto side (±90 deg) or roof (180 deg) once slowed
          const targetRoll =
            Math.abs(v.rotZ) > Math.PI * 0.72
              ? Math.sign(v.rotZ) * Math.PI
              : Math.sign(v.rotZ || 1) * (Math.PI * 0.5);
          v.angVz *= 0.75;
          v.rotZ += (targetRoll - v.rotZ) * Math.min(1, dt * 4.2);
          v.rotX *= 0.85;
        }

        v.smokeAccum += dt;
        if (v.smokeAccum > 0.14 && v.crashTimer < 8.5) {
          v.smokeAccum = 0;
          this.onCrashedSmoke?.(v.x, v.y + 0.4, v.z);
        }

        v.group.position.set(v.x, v.y, v.z);
        v.group.rotation.y = v.heading;
        v.rollGroup.rotation.set(v.rotX, 0, v.rotZ);

        // Respawn cleanly back onto road after 9.5 seconds
        if (v.crashTimer > 9.5) {
          this.respawnVehicle(v);
        }
        continue;
      }

      // 2. Normal Autonomous Driving along Road Polyline
      const targetPt = v.segment.points[v.pointIndex];
      const fwdX = Math.sin(v.heading);
      const fwdZ = Math.cos(v.heading);

      let blocked = false;
      const dxP = playerX - v.x;
      const dzP = playerZ - v.z;
      const distP = Math.hypot(dxP, dzP);
      if (distP < 18 && dxP * fwdX + dzP * fwdZ > 0) {
        const sideDist = Math.abs(dxP * fwdZ - dzP * fwdX);
        if (sideDist < 3.2) blocked = true;
      }

      if (!blocked) {
        for (let j = 0; j < this.vehicles.length; j++) {
          if (i === j) continue;
          const o = this.vehicles[j];
          const dx = o.x - v.x;
          const dz = o.z - v.z;
          const distSq = dx * dx + dz * dz;
          if (distSq < 220) {
            const ahead = dx * fwdX + dz * fwdZ;
            const side = Math.abs(dx * fwdZ - dz * fwdX);
            if (ahead > 0 && ahead < 13 && side < 2.5) {
              blocked = true;
              break;
            }
          }
        }
      }

      const targetSpeed = blocked ? 0 : v.baseSpeed;
      v.speed += (targetSpeed - v.speed) * Math.min(1, dt * (blocked ? 5.5 : 2.2));
      (v.brakeMesh.material as THREE.MeshBasicMaterial).color.setHex(blocked ? 0xff283c : 0x99121e);

      const leftX = Math.cos(v.heading);
      const leftZ = -Math.sin(v.heading);
      const aimX = targetPt.x + leftX * v.laneOffset;
      const aimZ = targetPt.z + leftZ * v.laneOffset;

      const toX = aimX - v.x;
      const toZ = aimZ - v.z;
      const distToTarget = Math.hypot(toX, toZ);

      if (distToTarget < 4.0) {
        const next = v.pointIndex + v.dir;
        if (next >= 0 && next < v.segment.points.length) {
          v.pointIndex = next;
        } else if (v.segment.points.length > 20) {
          // Closed loop wrap for Hakone/Shonan
          v.pointIndex = v.dir === 1 ? 0 : v.segment.points.length - 1;
        } else {
          v.dir = (v.dir * -1) as 1 | -1;
          v.pointIndex = THREE.MathUtils.clamp(v.pointIndex + v.dir, 0, v.segment.points.length - 1);
        }
      } else {
        const desiredHeading = Math.atan2(toX, toZ);
        const diff = Math.atan2(Math.sin(desiredHeading - v.heading), Math.cos(desiredHeading - v.heading));
        v.heading += diff * Math.min(1, dt * 6.5);
      }

      v.x += Math.sin(v.heading) * v.speed * dt;
      v.z += Math.cos(v.heading) * v.speed * dt;
      v.y = this.getElevationAt(v.x, v.z);

      v.group.position.set(v.x, v.y, v.z);
      v.group.rotation.y = v.heading;
      v.rollGroup.rotation.set(0, 0, 0);
    }
  }

  private respawnVehicle(v: TrafficVehicle): void {
    v.crashed = false;
    v.vx = 0;
    v.vy = 0;
    v.vz = 0;
    v.rotX = 0;
    v.rotZ = 0;
    v.angVx = 0;
    v.angVy = 0;
    v.angVz = 0;
    v.crashTimer = 0;

    const ptCount = v.segment.points.length;
    const idx = Math.floor(Math.random() * Math.max(1, ptCount - 1));
    const nextIdx = v.dir === 1 ? (idx + 1) % ptCount : (idx - 1 + ptCount) % ptCount;
    const p0 = v.segment.points[idx];
    const p1 = v.segment.points[nextIdx];
    v.heading = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    const leftX = Math.cos(v.heading);
    const leftZ = -Math.sin(v.heading);
    v.x = p0.x + leftX * v.laneOffset;
    v.z = p0.z + leftZ * v.laneOffset;
    v.y = this.getElevationAt(v.x, v.z);
    v.pointIndex = nextIdx;
    v.speed = v.baseSpeed;
  }

  public getBoxes(): TrafficBox[] {
    return this.vehicles.map((v, index) => ({
      index,
      x: v.x,
      z: v.z,
      halfW: v.halfW,
      halfL: v.halfL,
      heading: v.heading,
      crashed: v.crashed,
    }));
  }
}
