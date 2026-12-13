import * as THREE from 'three';
import {
  BuildingBox,
  CarTelemetry,
  PoliceState,
  PoliceStatus,
  RealRoadSegment,
  TrafficBox,
} from '../types';

type PursuitRole = 'chase' | 'flank_left' | 'flank_right' | 'intercept';

interface PoliceUnit {
  group: THREE.Group;
  rollGroup: THREE.Group;
  redLightMat: THREE.MeshBasicMaterial;
  blueLightMat: THREE.MeshBasicMaterial;
  headMat: THREE.MeshBasicMaterial;
  brakeMat: THREE.MeshBasicMaterial;

  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  role: PursuitRole;
  farTimer: number;
  halfW: number;
  halfL: number;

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

const HEAT_MAX_UNITS = [0, 2, 3, 4, 5, 6];
const HEAT_MAX_SPEED_MS = [0, 68, 82, 98, 114, 130]; // ~245 km/h to ~468 km/h
const HEAT_THRESHOLDS = [0, 0, 35, 95, 180, 290];
const PURSUIT_ROLES: PursuitRole[] = ['chase', 'flank_left', 'flank_right', 'intercept'];

export class PoliceManager {
  private scene: THREE.Scene;
  private getElevationAt: (x: number, z: number) => number;
  private roadSegments: RealRoadSegment[] = [];
  private colliders: BuildingBox[] = [];
  private waterLevel: number | null = null;

  private units: PoliceUnit[] = [];
  private strobeLightA: THREE.PointLight;
  private strobeLightB: THREE.PointLight;

  private enabled = false;
  private status: PoliceStatus = 'inactive';
  private heatLevel = 1;
  private heatPoints = 0;
  private takedowns = 0;
  private bounty = 0;
  private chaseTimeSec = 0;
  private closestDist = Infinity;
  private evadeProgress = 0;
  private bustedProgress = 0;
  private escapedTimer = 0;

  // Shared static geometries & materials for crisp Japanese patrol cars
  private sharedWheelGeo: THREE.CylinderGeometry;
  private blackMat: THREE.MeshPhysicalMaterial;
  private whiteMat: THREE.MeshPhysicalMaterial;
  private glassMat: THREE.MeshPhysicalMaterial;
  private wheelMat: THREE.MeshStandardMaterial;
  private chromeMat: THREE.MeshStandardMaterial;
  private goldMat: THREE.MeshStandardMaterial;

  private onCrashBounce?: (x: number, y: number, z: number, intensity: number) => void;
  private onCrashedSmoke?: (x: number, y: number, z: number) => void;
  private onTakedown?: (info: {
    x: number;
    y: number;
    z: number;
    bonus: number;
    totalTakedowns: number;
  }) => void;
  private onEscaped?: (info: { bonus: number; heatLevel: number; takedowns: number }) => void;
  private onBusted?: (state: PoliceState) => void;
  private onHeatUp?: (newHeat: number) => void;

  constructor(
    scene: THREE.Scene,
    getElevationAt: (x: number, z: number) => number,
    callbacks?: {
      onCrashBounce?: (x: number, y: number, z: number, intensity: number) => void;
      onCrashedSmoke?: (x: number, y: number, z: number) => void;
      onTakedown?: (info: {
        x: number;
        y: number;
        z: number;
        bonus: number;
        totalTakedowns: number;
      }) => void;
      onEscaped?: (info: { bonus: number; heatLevel: number; takedowns: number }) => void;
      onBusted?: (state: PoliceState) => void;
      onHeatUp?: (newHeat: number) => void;
    }
  ) {
    this.scene = scene;
    this.getElevationAt = getElevationAt;
    this.onCrashBounce = callbacks?.onCrashBounce;
    this.onCrashedSmoke = callbacks?.onCrashedSmoke;
    this.onTakedown = callbacks?.onTakedown;
    this.onEscaped = callbacks?.onEscaped;
    this.onBusted = callbacks?.onBusted;
    this.onHeatUp = callbacks?.onHeatUp;

    this.sharedWheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14);
    this.sharedWheelGeo.rotateZ(Math.PI / 2);

    this.blackMat = new THREE.MeshPhysicalMaterial({
      color: 0x10141c,
      metalness: 0.6,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    this.whiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xf3f6fb,
      metalness: 0.35,
      roughness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    this.glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c1420,
      roughness: 0.08,
      metalness: 0.35,
      clearcoat: 1.0,
    });
    this.wheelMat = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.72 });
    this.chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd9e2ef,
      metalness: 0.9,
      roughness: 0.16,
    });
    this.goldMat = new THREE.MeshStandardMaterial({
      color: 0xf5c542,
      metalness: 0.85,
      roughness: 0.22,
    });

    this.strobeLightA = new THREE.PointLight(0xff1838, 0, 28, 1.8);
    this.strobeLightB = new THREE.PointLight(0x1c78ff, 0, 28, 1.8);
    this.scene.add(this.strobeLightA, this.strobeLightB);
  }

  public setWorld(
    segments: RealRoadSegment[],
    colliders: BuildingBox[],
    waterLevel: number | null
  ): void {
    this.roadSegments = segments.filter((s) => s.isMajor && s.length >= 40 && s.points.length >= 2);
    this.colliders = colliders;
    this.waterLevel = waterLevel;
    this.clearUnits();

    if (this.enabled) {
      this.heatLevel = 1;
      this.heatPoints = 0;
      this.evadeProgress = 0;
      this.bustedProgress = 0;
      this.escapedTimer = 0;
      this.closestDist = Infinity;
      this.status = 'pursuit';
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(
    enabled: boolean,
    playerX?: number,
    playerZ?: number,
    playerHeading?: number
  ): boolean {
    this.enabled = enabled;
    this.clearUnits();

    if (!enabled) {
      this.status = 'inactive';
      this.heatLevel = 1;
      this.heatPoints = 0;
      this.evadeProgress = 0;
      this.bustedProgress = 0;
      this.closestDist = Infinity;
      return false;
    }

    this.restartChase(playerX ?? 0, playerZ ?? 0, playerHeading ?? Math.PI, playerX !== undefined);
    return true;
  }

  public restartChase(
    playerX: number,
    playerZ: number,
    playerHeading: number,
    spawnImmediately = true
  ): void {
    this.clearUnits();
    this.enabled = true;
    this.status = 'pursuit';
    this.heatLevel = 1;
    this.heatPoints = 0;
    this.takedowns = 0;
    this.bounty = 0;
    this.chaseTimeSec = 0;
    this.closestDist = Infinity;
    this.evadeProgress = 0;
    this.bustedProgress = 0;
    this.escapedTimer = 0;

    if (spawnImmediately) {
      this.spawnInterceptorNear(playerX, playerZ, playerHeading, 60, true, 0);
      this.spawnInterceptorNear(playerX, playerZ, playerHeading, 48, false, 1);
    }
  }

  public addHeatAction(points: number): void {
    if (!this.enabled || this.status === 'busted') return;
    if (this.status === 'standby' || this.status === 'escaped') {
      this.status = 'pursuit';
      this.evadeProgress = 0;
      this.escapedTimer = 0;
    }
    this.heatPoints += points;
    this.evaluateHeatLevelUp();
  }

  private evaluateHeatLevelUp(): void {
    let nextHeat = this.heatLevel;
    for (let lvl = 5; lvl >= 2; lvl--) {
      if (this.heatPoints >= HEAT_THRESHOLDS[lvl]) {
        nextHeat = Math.max(nextHeat, lvl);
        break;
      }
    }
    if (nextHeat > this.heatLevel) {
      this.heatLevel = nextHeat;
      this.onHeatUp?.(this.heatLevel);
    }
  }

  private clearUnits(): void {
    for (const u of this.units) {
      this.scene.remove(u.group);
    }
    this.units = [];
    this.strobeLightA.intensity = 0;
    this.strobeLightB.intensity = 0;
  }

  private createPoliceCarMesh(roleIndex: number): {
    group: THREE.Group;
    rollGroup: THREE.Group;
    redLightMat: THREE.MeshBasicMaterial;
    blueLightMat: THREE.MeshBasicMaterial;
    headMat: THREE.MeshBasicMaterial;
    brakeMat: THREE.MeshBasicMaterial;
  } {
    const bodyW = 1.92;
    const bodyL = 4.58;

    const group = new THREE.Group();
    const rollGroup = new THREE.Group();
    // Center of mass pivot at y = 0.65m for realistic 3D rollover
    rollGroup.position.y = 0.65;
    group.add(rollGroup);

    // Lower glossy black chassis (Japanese Highway Patrol panda livery)
    const lowerChassis = new THREE.Mesh(new THREE.BoxGeometry(bodyW, 0.44, bodyL), this.blackMat);
    lowerChassis.position.y = 0.46 - 0.65;
    lowerChassis.castShadow = true;
    rollGroup.add(lowerChassis);

    // Upper crisp white hood, trunk & beltline
    const upperBody = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW * 0.96, 0.28, bodyL * 0.95),
      this.whiteMat
    );
    upperBody.position.y = 0.78 - 0.65;
    upperBody.castShadow = true;
    rollGroup.add(upperBody);

    // White doors/side highlight stripe contrast block + front gold emblem
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.06), this.goldMat);
    emblem.position.set(0, 0.74 - 0.65, bodyL * 0.5 + 0.01);
    rollGroup.add(emblem);

    // Tinted sports cabin glass
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW * 0.84, 0.48, bodyL * 0.48),
      this.glassMat
    );
    cabin.position.set(0, 1.12 - 0.65, -0.14);
    rollGroup.add(cabin);

    // White roof cap
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW * 0.80, 0.08, bodyL * 0.36),
      this.whiteMat
    );
    roof.position.set(0, 1.37 - 0.65, -0.16);
    rollGroup.add(roof);

    // Black sports rear spoiler
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.9, 0.06, 0.28), this.blackMat);
    wingBlade.position.set(0, 1.06 - 0.65, -bodyL * 0.44);
    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.14), this.blackMat);
    strutL.position.set(-0.56, 0.96 - 0.65, -bodyL * 0.44);
    const strutR = strutL.clone();
    strutR.position.x = 0.56;
    rollGroup.add(wingBlade, strutL, strutR);

    // Roof Lightbar (Chrome center + glowing Red Left & Blue Right beacons)
    const barCenter = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.26), this.chromeMat);
    barCenter.position.set(0, 1.48 - 0.65, -0.12);

    const redLightMat = new THREE.MeshBasicMaterial({ color: 0xff1a3c });
    const blueLightMat = new THREE.MeshBasicMaterial({ color: 0x1f82ff });

    const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.15, 0.28), redLightMat);
    redPod.position.set(-0.38, 1.48 - 0.65, -0.12);
    const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.15, 0.28), blueLightMat);
    bluePod.position.set(0.38, 1.48 - 0.65, -0.12);
    rollGroup.add(barCenter, redPod, bluePod);

    // Headlights & Taillights
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff9e6 });
    const hlL = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.15), headMat);
    hlL.position.set(-0.62, 0.68 - 0.65, bodyL * 0.5 + 0.01);
    const hlR = hlL.clone();
    hlR.position.x = 0.62;
    rollGroup.add(hlL, hlR);

    const brakeMat = new THREE.MeshBasicMaterial({ color: 0xff1e33 });
    const tailBar = new THREE.Mesh(new THREE.PlaneGeometry(bodyW * 0.84, 0.15), brakeMat);
    tailBar.position.set(0, 0.72 - 0.65, -bodyL * 0.5 - 0.01);
    tailBar.rotation.y = Math.PI;
    rollGroup.add(tailBar);

    // 4 Wheels
    const wheelPositions = [
      [-bodyW * 0.48, 0.34 - 0.65, bodyL * 0.31],
      [bodyW * 0.48, 0.34 - 0.65, bodyL * 0.31],
      [-bodyW * 0.48, 0.34 - 0.65, -bodyL * 0.31],
      [bodyW * 0.48, 0.34 - 0.65, -bodyL * 0.31],
    ];
    for (const [wx, wy, wz] of wheelPositions) {
      const w = new THREE.Mesh(this.sharedWheelGeo, this.wheelMat);
      w.position.set(wx, wy, wz);
      rollGroup.add(w);
    }

    // Stagger initial phase subtly by roleIndex if needed
    void roleIndex;
    return {
      group,
      rollGroup,
      redLightMat,
      blueLightMat,
      headMat,
      brakeMat,
    };
  }

  private isSpawnValid(x: number, z: number): boolean {
    if (Math.abs(x) > 1015 || Math.abs(z) > 1015) return false;
    if (this.waterLevel !== null && this.getElevationAt(x, z) < this.waterLevel + 0.25) {
      return false;
    }
    const pad = 2.0;
    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];
      if (x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad) {
        return false;
      }
    }
    return true;
  }

  private findSpawnPoseNear(
    playerX: number,
    playerZ: number,
    playerHeading: number,
    targetDist: number,
    ahead: boolean
  ): { x: number; z: number; heading: number } {
    const fwdX = Math.sin(playerHeading);
    const fwdZ = Math.cos(playerHeading);
    const sign = ahead ? 1 : -1;
    const idealX = playerX + fwdX * targetDist * sign;
    const idealZ = playerZ + fwdZ * targetDist * sign;

    // Try snapping to the nearest major road point near idealX/idealZ
    let bestX = idealX;
    let bestZ = idealZ;
    let bestHeading = ahead ? playerHeading + Math.PI : playerHeading;
    let bestScore = Infinity;

    for (let s = 0; s < this.roadSegments.length; s++) {
      const pts = this.roadSegments[s].points;
      for (let k = 0; k < pts.length; k++) {
        const pt = pts[k];
        const dPlayer = Math.hypot(pt.x - playerX, pt.z - playerZ);
        if (dPlayer < 38 || dPlayer > 145) continue;
        const dIdeal = (pt.x - idealX) ** 2 + (pt.z - idealZ) ** 2;
        if (dIdeal < bestScore && this.isSpawnValid(pt.x, pt.z)) {
          bestScore = dIdeal;
          bestX = pt.x;
          bestZ = pt.z;
          bestHeading = Math.atan2(playerX - pt.x, playerZ - pt.z);
        }
      }
    }

    if (bestScore < Infinity) {
      return { x: bestX, z: bestZ, heading: bestHeading };
    }

    // Fallback: angular offsets around ideal distance avoiding colliders/water
    for (let attempt = 0; attempt < 10; attempt++) {
      const angle = (attempt === 0 ? 0 : (attempt % 2 === 1 ? 1 : -1) * Math.ceil(attempt / 2) * 0.35);
      const a = playerHeading + (ahead ? 0 : Math.PI) + angle;
      const cx = playerX + Math.sin(a) * targetDist;
      const cz = playerZ + Math.cos(a) * targetDist;
      if (this.isSpawnValid(cx, cz)) {
        return {
          x: cx,
          z: cz,
          heading: Math.atan2(playerX - cx, playerZ - cz),
        };
      }
    }

    return {
      x: THREE.MathUtils.clamp(idealX, -1000, 1000),
      z: THREE.MathUtils.clamp(idealZ, -1000, 1000),
      heading: Math.atan2(playerX - idealX, playerZ - idealZ),
    };
  }

  private spawnInterceptorNear(
    playerX: number,
    playerZ: number,
    playerHeading: number,
    dist: number,
    ahead: boolean,
    roleIdx: number
  ): void {
    const pose = this.findSpawnPoseNear(playerX, playerZ, playerHeading, dist, ahead);
    const meshSet = this.createPoliceCarMesh(roleIdx);
    const y = this.getElevationAt(pose.x, pose.z);

    meshSet.group.position.set(pose.x, y, pose.z);
    meshSet.group.rotation.y = pose.heading;
    this.scene.add(meshSet.group);

    const role = PURSUIT_ROLES[roleIdx % PURSUIT_ROLES.length];
    this.units.push({
      group: meshSet.group,
      rollGroup: meshSet.rollGroup,
      redLightMat: meshSet.redLightMat,
      blueLightMat: meshSet.blueLightMat,
      headMat: meshSet.headMat,
      brakeMat: meshSet.brakeMat,
      x: pose.x,
      y,
      z: pose.z,
      heading: pose.heading,
      speed: 22,
      role,
      farTimer: 0,
      halfW: 1.92 * 0.5,
      halfL: 4.58 * 0.5,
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

  private relocateUnit(u: PoliceUnit, playerX: number, playerZ: number, playerHeading: number): void {
    const dist = 75 + Math.random() * 50;
    const ahead = Math.random() > 0.35;
    const pose = this.findSpawnPoseNear(playerX, playerZ, playerHeading, dist, ahead);
    u.x = pose.x;
    u.z = pose.z;
    u.y = this.getElevationAt(u.x, u.z);
    u.heading = pose.heading;
    u.speed = Math.max(24, Math.min(HEAT_MAX_SPEED_MS[this.heatLevel] * 0.72, 48));
    u.farTimer = 0;
    u.crashed = false;
    u.rotX = 0;
    u.rotZ = 0;
    u.rollGroup.rotation.set(0, 0, 0);
  }

  public handlePlayerHit(
    index: number,
    hitVx: number,
    hitVz: number,
    impactSpeed: number,
    awayNx: number,
    awayNz: number,
    playerBoosting: boolean
  ): boolean {
    const u = this.units[index];
    if (!u || u.crashed) return false;

    const isTakedown = impactSpeed > 15 || playerBoosting;
    if (!isTakedown) {
      // Heavy nudge / PIT bump — unit takes knockback but keeps chasing
      u.x += awayNx * 1.1;
      u.z += awayNz * 1.1;
      u.speed *= 0.65;
      u.heading += (Math.random() - 0.5) * 0.35;
      return false;
    }

    // POLICE TAKEDOWN! Launch police interceptor into dramatic 3D rollover
    u.crashed = true;
    u.crashTimer = 0;
    u.smokeAccum = 0;

    const launch = Math.max(12, Math.min(44, impactSpeed * 0.8));
    u.vx = awayNx * launch + hitVx * 0.45;
    u.vz = awayNz * launch + hitVz * 0.45;
    u.vy = 5.4 + Math.min(11.5, impactSpeed * 0.18);

    const leftX = Math.cos(u.heading);
    const leftZ = -Math.sin(u.heading);
    const sideDot = awayNx * leftX + awayNz * leftZ;
    const rollSign = sideDot >= 0 ? 1 : -1;

    u.angVz = rollSign * (6.8 + Math.min(6.5, impactSpeed * 0.13));
    u.angVx = (Math.random() - 0.5) * 4.8;
    u.angVy = (Math.random() - 0.5) * 5.6;

    this.takedowns += 1;
    const bonus = 2500 * this.heatLevel;
    this.bounty += bonus;
    this.heatPoints += 28;
    this.evaluateHeatLevelUp();

    this.onTakedown?.({
      x: u.x,
      y: u.y,
      z: u.z,
      bonus,
      totalTakedowns: this.takedowns,
    });
    return true;
  }

  public update(dt: number, elapsed: number, playerTel: CarTelemetry): void {
    if (!this.enabled) {
      this.strobeLightA.intensity = 0;
      this.strobeLightB.intensity = 0;
      return;
    }

    const px = playerTel.x;
    const pz = playerTel.z;
    const pHeading = playerTel.heading;
    const playerSpeedMs = playerTel.speedKmh / 3.6;
    const playerVx = Math.sin(pHeading) * playerSpeedMs;
    const playerVz = Math.cos(pHeading) * playerSpeedMs;

    // Standby / Escaped transitions
    if (this.status === 'escaped') {
      this.escapedTimer -= dt;
      if (this.escapedTimer <= 0) {
        this.status = 'standby';
        this.heatLevel = 1;
        this.heatPoints = 0;
      }
      this.strobeLightA.intensity = 0;
      this.strobeLightB.intensity = 0;
      return;
    }

    if (this.status === 'standby') {
      this.strobeLightA.intensity = 0;
      this.strobeLightB.intensity = 0;
      if (playerTel.speedKmh > 175) {
        this.status = 'pursuit';
        this.evadeProgress = 0;
        this.bustedProgress = 0;
        this.spawnInterceptorNear(px, pz, pHeading, 65, true, 0);
        this.spawnInterceptorNear(px, pz, pHeading, 50, false, 1);
      }
      return;
    }

    // Ensure target unit count for current heat level during active pursuit
    if (this.status === 'pursuit') {
      const maxUnits = HEAT_MAX_UNITS[this.heatLevel];
      if (this.units.length < maxUnits) {
        const idx = this.units.length;
        const dist = 62 + (idx % 3) * 18;
        this.spawnInterceptorNear(px, pz, pHeading, dist, idx % 2 === 0, idx);
      }
    }

    // Update each unit (crashed rollover or pursuit steering + collision)
    let minActiveDist = Infinity;
    let activeCount = 0;
    let closestA: PoliceUnit | null = null;
    let closestB: PoliceUnit | null = null;
    let distA = Infinity;
    let distB = Infinity;

    const strobePhase = Math.floor(elapsed * 9) % 2 === 0;

    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];

      if (u.crashed) {
        u.crashTimer += dt;
        u.vy -= 22 * dt;
        u.x += u.vx * dt;
        u.y += u.vy * dt;
        u.z += u.vz * dt;

        u.rotX += u.angVx * dt;
        u.heading += u.angVy * dt;
        u.rotZ += u.angVz * dt;

        const floorY = this.getElevationAt(u.x, u.z);
        if (u.y < floorY) {
          u.y = floorY;
          if (u.vy < -3.0) {
            this.onCrashBounce?.(u.x, floorY, u.z, Math.abs(u.vy) * 1.4);
          }
          u.vy = Math.abs(u.vy) * 0.32;
          if (u.vy < 0.8) u.vy = 0;
          u.vx *= 0.82;
          u.vz *= 0.82;
          u.angVx *= 0.72;
          u.angVy *= 0.76;
          const targetRoll =
            Math.abs(u.rotZ) > Math.PI * 0.72
              ? Math.sign(u.rotZ) * Math.PI
              : Math.sign(u.rotZ || 1) * (Math.PI * 0.5);
          u.angVz *= 0.75;
          u.rotZ += (targetRoll - u.rotZ) * Math.min(1, dt * 4.2);
          u.rotX *= 0.85;
        }

        u.smokeAccum += dt;
        if (u.smokeAccum > 0.14 && u.crashTimer < 7.5) {
          u.smokeAccum = 0;
          this.onCrashedSmoke?.(u.x, u.y + 0.4, u.z);
        }

        // Erratic damaged lightbar flicker while overturned
        const flicker = Math.sin(elapsed * 37 + i * 2.1) > 0.1;
        u.redLightMat.color.setHex(flicker ? 0xff1a3c : 0x2a080f);
        u.blueLightMat.color.setHex(!flicker && Math.sin(elapsed * 19 + i) > 0 ? 0x1f82ff : 0x09162e);

        u.group.position.set(u.x, u.y, u.z);
        u.group.rotation.y = u.heading;
        u.rollGroup.rotation.set(u.rotX, 0, u.rotZ);

        if (u.crashTimer > 8.5) {
          if (this.status === 'pursuit' && this.units.length <= HEAT_MAX_UNITS[this.heatLevel]) {
            this.relocateUnit(u, px, pz, pHeading);
          } else {
            this.scene.remove(u.group);
            this.units.splice(i, 1);
            i--;
          }
        }
        continue;
      }

      // Alternating high-brightness red & blue roof strobe
      const alt = (strobePhase && i % 2 === 0) || (!strobePhase && i % 2 === 1);
      u.redLightMat.color.setHex(alt ? 0xff1e42 : 0x3a0812);
      u.blueLightMat.color.setHex(!alt ? 0x268cff : 0x091b38);

      const dToPlayer = Math.hypot(px - u.x, pz - u.z);
      activeCount++;
      if (dToPlayer < minActiveDist) minActiveDist = dToPlayer;
      if (dToPlayer < distA) {
        distB = distA;
        closestB = closestA;
        distA = dToPlayer;
        closestA = u;
      } else if (dToPlayer < distB) {
        distB = dToPlayer;
        closestB = u;
      }

      if (this.status === 'busted') {
        // Hold surrounding position with lights flashing
        u.speed += (0 - u.speed) * Math.min(1, dt * 6);
        u.group.position.set(u.x, u.y, u.z);
        u.group.rotation.y = u.heading;
        u.rollGroup.rotation.set(0, 0, 0);
        continue;
      }

      // Tactical Target Selection
      const pLeftX = Math.cos(pHeading);
      const pLeftZ = -Math.sin(pHeading);
      const pFwdX = Math.sin(pHeading);
      const pFwdZ = Math.cos(pHeading);

      let aimX = px;
      let aimZ = pz;
      if (u.role === 'flank_left') {
        aimX = px + pLeftX * 3.2 + pFwdX * 2.0;
        aimZ = pz + pLeftZ * 3.2 + pFwdZ * 2.0;
      } else if (u.role === 'flank_right') {
        aimX = px - pLeftX * 3.2 + pFwdX * 2.0;
        aimZ = pz - pLeftZ * 3.2 + pFwdZ * 2.0;
      } else if (u.role === 'intercept') {
        aimX = px + playerVx * 0.9;
        aimZ = pz + playerVz * 0.9;
      }

      const toX = aimX - u.x;
      const toZ = aimZ - u.z;
      const desiredHeading = Math.atan2(toX, toZ);
      const headingDiff = Math.atan2(
        Math.sin(desiredHeading - u.heading),
        Math.cos(desiredHeading - u.heading)
      );
      const turnRate = 3.2 + this.heatLevel * 0.25;
      u.heading += THREE.MathUtils.clamp(headingDiff * 3.5, -turnRate, turnRate) * dt;

      // Speed control with cornering slow-down and mild mid-range rubber-banding (never >155m)
      const baseMax = HEAT_MAX_SPEED_MS[this.heatLevel];
      const rubberBoost =
        this.status === 'pursuit' && dToPlayer > 55 && dToPlayer < 155 ? 1.18 : 1.0;
      const cornerFactor = Math.max(0.42, Math.cos(headingDiff * 0.75));
      const targetSpeed =
        dToPlayer < 7.5 && playerTel.speedKmh < 22
          ? Math.max(4, playerSpeedMs * 0.85)
          : baseMax * rubberBoost * cornerFactor;

      const accel = 26 + this.heatLevel * 4;
      if (u.speed < targetSpeed) {
        u.speed = Math.min(targetSpeed, u.speed + accel * dt);
      } else {
        u.speed = Math.max(targetSpeed, u.speed - accel * 1.1 * dt);
      }

      // Separation force from other active police units
      let sepX = 0;
      let sepZ = 0;
      for (let j = 0; j < this.units.length; j++) {
        if (i === j || this.units[j].crashed) continue;
        const o = this.units[j];
        const sdx = u.x - o.x;
        const sdz = u.z - o.z;
        const sd = Math.hypot(sdx, sdz);
        if (sd < 4.5 && sd > 0.01) {
          const push = ((4.5 - sd) / 4.5) * 14 * dt;
          sepX += (sdx / sd) * push;
          sepZ += (sdz / sd) * push;
        }
      }

      const prevX = u.x;
      const prevZ = u.z;
      u.x += Math.sin(u.heading) * u.speed * dt + sepX;
      u.z += Math.cos(u.heading) * u.speed * dt + sepZ;

      // Keep inside sculpted arena
      u.x = THREE.MathUtils.clamp(u.x, -1032, 1032);
      u.z = THREE.MathUtils.clamp(u.z, -1032, 1032);

      // Shoreline / water guard
      if (this.waterLevel !== null && this.getElevationAt(u.x, u.z) < this.waterLevel + 0.1) {
        u.x = prevX;
        u.z = prevZ;
        u.heading += 0.65 * dt * 4;
        u.speed *= 0.75;
      }

      // Building AABB Collision + Tangential Slide
      const policeRadius = 1.45;
      for (let c = 0; c < this.colliders.length; c++) {
        const b = this.colliders[c];
        const cx = THREE.MathUtils.clamp(u.x, b.minX, b.maxX);
        const cz = THREE.MathUtils.clamp(u.z, b.minZ, b.maxZ);
        const dx = u.x - cx;
        const dz = u.z - cz;
        const dSq = dx * dx + dz * dz;
        if (dSq < policeRadius * policeRadius) {
          const d = Math.sqrt(dSq);
          let nx = 0;
          let nz = 0;
          let pen = 0;
          if (d > 0.0001) {
            nx = dx / d;
            nz = dz / d;
            pen = policeRadius - d;
          } else {
            nx = 1;
            pen = policeRadius;
          }
          u.x += nx * pen;
          u.z += nz * pen;
          // Deflect heading tangentially toward player side along the wall
          const tx1 = -nz;
          const tz1 = nx;
          const dot = tx1 * toX + tz1 * toZ;
          const tanHeading = dot >= 0 ? Math.atan2(tx1, tz1) : Math.atan2(-tx1, -tz1);
          const diff = Math.atan2(
            Math.sin(tanHeading - u.heading),
            Math.cos(tanHeading - u.heading)
          );
          u.heading += diff * Math.min(1, dt * 8);
          u.speed *= 0.9;
        }
      }

      // Elevation & subtle slope pitch
      const fwdProbeX = u.x + Math.sin(u.heading) * 1.4;
      const fwdProbeZ = u.z + Math.cos(u.heading) * 1.4;
      const rearProbeX = u.x - Math.sin(u.heading) * 1.4;
      const rearProbeZ = u.z - Math.cos(u.heading) * 1.4;
      const yFwd = this.getElevationAt(fwdProbeX, fwdProbeZ);
      const yRear = this.getElevationAt(rearProbeX, rearProbeZ);
      u.y = this.getElevationAt(u.x, u.z);
      const slopePitch = THREE.MathUtils.clamp(Math.atan2(yRear - yFwd, 2.8), -0.28, 0.28);

      u.group.position.set(u.x, u.y, u.z);
      u.group.rotation.y = u.heading;
      u.rollGroup.rotation.set(slopePitch, 0, 0);

      // Reposition stuck/far units ONLY during 'pursuit' (never cheat during 'evading')
      if (this.status === 'pursuit' && dToPlayer > 260) {
        u.farTimer += dt;
        if (u.farTimer > 3.0) {
          this.relocateUnit(u, px, pz, pHeading);
        }
      } else {
        u.farTimer = 0;
      }
    }

    this.closestDist = minActiveDist;

    // Position the 2 shared dynamic red/blue PointLights over the 1–2 closest police cars
    const strobeIntensity = strobePhase ? 14 : 11;
    if (closestA) {
      this.strobeLightA.position.set(closestA.x, closestA.y + 2.2, closestA.z);
      this.strobeLightA.color.setHex(strobePhase ? 0xff1838 : 0x1c78ff);
      this.strobeLightA.intensity = strobeIntensity;
    } else {
      this.strobeLightA.intensity = 0;
    }

    if (closestB) {
      this.strobeLightB.position.set(closestB.x, closestB.y + 2.2, closestB.z);
      this.strobeLightB.color.setHex(strobePhase ? 0x1c78ff : 0xff1838);
      this.strobeLightB.intensity = strobeIntensity * 0.85;
    } else {
      this.strobeLightB.intensity = 0;
    }

    // Update Pursuit / Evading / Escaped / Busted State Machine
    if (this.status === 'pursuit') {
      this.chaseTimeSec += dt;
      this.heatPoints +=
        dt *
        (1.8 +
          (playerTel.speedKmh > 180 ? 2.5 : 0) +
          (playerTel.isDrifting ? 2.2 : 0));
      this.evaluateHeatLevelUp();
      this.bounty += dt * this.heatLevel * 18;

      if (minActiveDist > 155 || activeCount === 0) {
        this.status = 'evading';
        this.evadeProgress = 0;
      } else if (minActiveDist < 10.5 && playerTel.speedKmh < 20) {
        this.bustedProgress = Math.min(1, this.bustedProgress + dt / 3.4);
        if (this.bustedProgress >= 1) {
          this.status = 'busted';
          this.onBusted?.(this.getState());
        }
      } else {
        this.bustedProgress = Math.max(0, this.bustedProgress - dt * 0.8);
      }
    } else if (this.status === 'evading') {
      this.bustedProgress = Math.max(0, this.bustedProgress - dt * 1.2);
      if (minActiveDist < 120) {
        this.status = 'pursuit';
        this.evadeProgress = 0;
      } else {
        this.evadeProgress = Math.min(1, this.evadeProgress + dt / 6.5);
        if (this.evadeProgress >= 1) {
          const escapeBonus = this.heatLevel * 5000;
          this.bounty += escapeBonus;
          const info = {
            bonus: escapeBonus,
            heatLevel: this.heatLevel,
            takedowns: this.takedowns,
          };
          this.status = 'escaped';
          this.escapedTimer = 4.5;
          this.clearUnits();
          this.onEscaped?.(info);
        }
      }
    }
  }

  public getBoxes(): TrafficBox[] {
    return this.units.map((u, index) => ({
      index,
      x: u.x,
      z: u.z,
      halfW: u.halfW,
      halfL: u.halfL,
      heading: u.heading,
      crashed: u.crashed,
    }));
  }

  public getState(): PoliceState {
    let activeUnits = 0;
    const units = this.units.map((u) => {
      if (!u.crashed) activeUnits++;
      return {
        x: u.x,
        z: u.z,
        heading: u.heading,
        crashed: u.crashed,
      };
    });

    return {
      enabled: this.enabled,
      status: this.status,
      heatLevel: this.heatLevel,
      activeUnits,
      takedowns: this.takedowns,
      bounty: Math.round(this.bounty),
      chaseTimeSec: this.chaseTimeSec,
      closestDist: this.closestDist,
      evadeProgress: this.evadeProgress,
      bustedProgress: this.bustedProgress,
      units,
    };
  }
}
