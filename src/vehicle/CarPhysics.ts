import * as THREE from 'three';
import {
  BoostPad,
  BuildingBox,
  CarTelemetry,
  InputState,
  StageId,
  TrafficBox,
  VehicleId,
} from '../types';
import { localToStageLatLon } from '../geo/GeoCoords';
import { VEHICLE_SPECS } from './ExtraVehicles';

export interface CollisionEvent {
  x: number;
  y: number;
  z: number;
  intensity: number;
}

export interface TrafficHitEvent {
  index: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  awayNx: number;
  awayNz: number;
  intensity: number;
}

export class CarPhysics {
  public x = -5.2;
  public y = 0;
  public z = 112;
  public heading = Math.PI;
  public vx = 0;
  public vz = 0;
  public angularVel = 0;

  private stageId: StageId = 'tokyo';
  private waterLevel: number | null = null;
  private spawnX = -5.2;
  private spawnZ = 112;
  private spawnHeading = Math.PI;

  private steeringAngle = 0;
  private boostFuel = 1.0;
  private wheelSpin = 0;
  private bodyPitch = 0;
  private bodyRoll = 0;
  private groundPitch = 0;
  private groundRoll = 0;
  private gear = 1;
  private rpm = 1050;
  private backfireFlash = 0;

  private driftScore = 0;
  private driftMultiplier = 1;
  private totalDriftScore = 0;
  private bestDriftCombo = 0;
  private driftTimer = 0;
  private driftCooldown = 0;
  private topSpeedKmh = 0;
  private distanceKm = 0;
  private isDrifting = false;
  private driftAngleDeg = 0;
  private driftSlipRad = 0;
  private vy = 0;
  private isAirborne = false;
  private airTime = 0;
  private airStartX = 0;
  private airStartZ = 0;
  private boostPadCooldown = 0;
  private surfaceGrip = 1.0;
  private vehicleId: VehicleId = 'ferrari';
  private turretYaw = 0;
  private cannonCooldownTimer = 0;
  private cannonRecoil = 0;

  private onBankDrift?: (points: number) => void;
  private onCollision?: (ev: CollisionEvent) => void;
  private onTrafficHit?: (ev: TrafficHitEvent) => void;
  private onPoliceHit?: (ev: TrafficHitEvent) => void;
  private onGearShift?: (newGear: number) => void;
  private onBoostPad?: () => void;
  private onCannonFire?: () => void;
  private onBigAir?: (info: {
    distanceM: number;
    airTimeSec: number;
    bonus: number;
    impactVy: number;
  }) => void;

  constructor(callbacks?: {
    onBankDrift?: (points: number) => void;
    onCollision?: (ev: CollisionEvent) => void;
    onTrafficHit?: (ev: TrafficHitEvent) => void;
    onPoliceHit?: (ev: TrafficHitEvent) => void;
    onGearShift?: (newGear: number) => void;
    onBoostPad?: () => void;
    onCannonFire?: () => void;
    onBigAir?: (info: {
      distanceM: number;
      airTimeSec: number;
      bonus: number;
      impactVy: number;
    }) => void;
  }) {
    this.onBankDrift = callbacks?.onBankDrift;
    this.onCollision = callbacks?.onCollision;
    this.onTrafficHit = callbacks?.onTrafficHit;
    this.onPoliceHit = callbacks?.onPoliceHit;
    this.onGearShift = callbacks?.onGearShift;
    this.onBoostPad = callbacks?.onBoostPad;
    this.onCannonFire = callbacks?.onCannonFire;
    this.onBigAir = callbacks?.onBigAir;
  }

  public setVehicle(id: VehicleId): void {
    this.vehicleId = id;
    this.turretYaw = 0;
    this.cannonCooldownTimer = 0;
    this.cannonRecoil = 0;
  }

  public addBoost(amount: number): void {
    this.boostFuel = Math.min(1, this.boostFuel + amount);
  }

  public haltForBusted(): void {
    this.vx = 0;
    this.vz = 0;
    this.angularVel = 0;
  }

  public setStage(stageId: StageId, waterLevel: number | null, surfaceGrip = 1.0): void {
    this.stageId = stageId;
    this.waterLevel = waterLevel;
    this.surfaceGrip = surfaceGrip;
  }

  public teleportTo(
    x: number,
    z: number,
    heading: number,
    getElevationAt: (px: number, pz: number) => number
  ): void {
    this.spawnX = x;
    this.spawnZ = z;
    this.spawnHeading = heading;
    this.x = x;
    this.z = z;
    this.heading = heading;
    this.vx = 0;
    this.vz = 0;
    this.angularVel = 0;
    this.steeringAngle = 0;
    this.gear = 1;
    this.rpm = 1050;
    this.bodyPitch = 0;
    this.bodyRoll = 0;
    this.driftScore = 0;
    this.driftMultiplier = 1;
    this.driftTimer = 0;
    this.isDrifting = false;
    this.driftAngleDeg = 0;
    this.driftSlipRad = 0;
    this.vy = 0;
    this.isAirborne = false;
    this.airTime = 0;
    this.boostPadCooldown = 0;

    const g = this.sampleFourWheelGround(getElevationAt);
    this.y = g.groundY;
    this.groundPitch = g.pitch;
    this.groundRoll = g.roll;
  }

  public reset(getElevationAt: (px: number, pz: number) => number): void {
    this.teleportTo(this.spawnX, this.spawnZ, this.spawnHeading, getElevationAt);
  }

  private sampleFourWheelGround(getElevationAt: (px: number, pz: number) => number): {
    groundY: number;
    pitch: number;
    roll: number;
  } {
    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const leftX = Math.cos(this.heading);
    const leftZ = -Math.sin(this.heading);

    const hFL = getElevationAt(this.x + fwdX * 1.16 + leftX * 0.84, this.z + fwdZ * 1.16 + leftZ * 0.84);
    const hFR = getElevationAt(this.x + fwdX * 1.16 - leftX * 0.84, this.z + fwdZ * 1.16 - leftZ * 0.84);
    const hRL = getElevationAt(this.x - fwdX * 1.5 + leftX * 0.82, this.z - fwdZ * 1.5 + leftZ * 0.82);
    const hRR = getElevationAt(this.x - fwdX * 1.5 - leftX * 0.82, this.z - fwdZ * 1.5 - leftZ * 0.82);
    const hCenter = getElevationAt(this.x, this.z);

    const avgFront = (hFL + hFR) * 0.5;
    const avgRear = (hRL + hRR) * 0.5;
    const avgLeft = (hFL + hRL) * 0.5;
    const avgRight = (hFR + hRR) * 0.5;

    const pitch = THREE.MathUtils.clamp(Math.atan2(avgRear - avgFront, 2.66), -0.35, 0.35);
    const roll = THREE.MathUtils.clamp(Math.atan2(avgLeft - avgRight, 1.66), -0.35, 0.35);

    const planeY = (hFL + hFR + hRL + hRR) * 0.25;
    const sinP = Math.sin(pitch);
    const sinR = Math.sin(roll);

    const pFL = planeY - sinP * 1.16 + sinR * 0.84;
    const pFR = planeY - sinP * 1.16 - sinR * 0.84;
    const pRL = planeY + sinP * 1.5 + sinR * 0.82;
    const pRR = planeY + sinP * 1.5 - sinR * 0.82;

    const deficit = Math.max(0, hFL - pFL, hFR - pFR, hRL - pRL, hRR - pRR, hCenter - planeY);
    return {
      groundY: planeY + deficit + 0.02,
      pitch,
      roll,
    };
  }

  public step(
    dt: number,
    input: InputState,
    getElevationAt: (px: number, pz: number) => number,
    colliders: BuildingBox[],
    traffic: TrafficBox[],
    police: TrafficBox[] = [],
    boostPads: BoostPad[] = []
  ): CarTelemetry {
    const curSpeedKmh = Math.hypot(this.vx, this.vz) * 3.6;
    const subSteps = dt > 0 && curSpeedKmh > 220 ? 2 : 1;
    const subDt = dt / subSteps;

    let latest!: CarTelemetry;
    for (let s = 0; s < subSteps; s++) {
      latest = this.stepSingle(subDt, input, getElevationAt, colliders, traffic, police, boostPads);
    }
    return latest;
  }

  private stepSingle(
    dt: number,
    input: InputState,
    getElevationAt: (px: number, pz: number) => number,
    colliders: BuildingBox[],
    traffic: TrafficBox[],
    police: TrafficBox[],
    boostPads: BoostPad[]
  ): CarTelemetry {
    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const leftX = Math.cos(this.heading);
    const leftZ = -Math.sin(this.heading);

    let vForward = this.vx * fwdX + this.vz * fwdZ;
    let vLateral = this.vx * leftX + this.vz * leftZ;
    const speedMs = Math.hypot(vForward, vLateral);
    const speedKmh = speedMs * 3.6;

    // 1. Steering input
    const rawSteer = (input.steerLeft ? 1 : 0) - (input.steerRight ? 1 : 0);
    const baseMaxSteer = THREE.MathUtils.lerp(0.64, 0.22, Math.min(1, speedKmh / 500));
    const driftMaxSteer = THREE.MathUtils.lerp(0.70, 0.38, Math.min(1, speedKmh / 500));
    const maxSteer = (this.isDrifting || input.handbrake) ? Math.max(baseMaxSteer, driftMaxSteer) : baseMaxSteer;
    const targetSteer = rawSteer * maxSteer;
    // Take up steering and yaw faster on a deliberate handbrake turn. This
    // changes response, not momentum: there is no button-edge impulse to stack.
    // Ease out as slip builds so countersteer and deep-angle recovery stay stock.
    const entry = input.handbrake && rawSteer !== 0 && !this.isAirborne &&
      this.vehicleId !== 'tank' && rawSteer * vLateral <= 0.5
      ? THREE.MathUtils.smoothstep(vForward, 7, 15) *
        (1 - THREE.MathUtils.smoothstep(this.driftAngleDeg, 8, 30))
      : 0;
    const steerRate = rawSteer !== 0 ? 9.0 + 12 * entry : 10.5;
    this.steeringAngle += (targetSteer - this.steeringAngle) * Math.min(1, dt * steerRate);

    // 2. Nitrous Boost
    const wantsBoost = input.boost && input.throttle && this.boostFuel > 0.02;
    if (wantsBoost) {
      this.boostFuel = Math.max(0, this.boostFuel - dt * 0.18);
    } else {
      const recharge = this.isDrifting ? 0.16 : 0.08;
      this.boostFuel = Math.min(1, this.boostFuel + dt * recharge);
    }

    const spec = VEHICLE_SPECS[this.vehicleId];

    // 3. Longitudinal Force (per-vehicle powertrain curve)
    let accelForce = 0;
    let brakeLight = false;
    let reverseLight = false;
    let throttleVal = 0;

    if (input.throttle) {
      throttleVal = 1;
      if (wantsBoost) {
        const boostNorm = THREE.MathUtils.clamp(
          Math.max(0, vForward) / (spec.maxSpeedMs * 1.06),
          0,
          1.05
        );
        accelForce += 48.0 * spec.boostAccelMult * (1 - boostNorm * 0.55);
      } else {
        const speedNorm = THREE.MathUtils.clamp(
          Math.max(0, vForward) / spec.maxSpeedMs,
          0,
          1.05
        );
        accelForce += 34.0 * spec.accelMult * (1 - speedNorm * 0.58);
      }
      if (vForward < -1) {
        accelForce += 44;
        brakeLight = true;
      }
    }

    if (input.brake) {
      if (vForward > 1.2) {
        accelForce -= 62;
        brakeLight = true;
      } else {
        reverseLight = true;
        const revNorm = Math.min(1, Math.max(0, -vForward) / 26);
        accelForce -= 16 * (1 - revNorm * 0.8);
      }
    }

    if (input.handbrake) {
      brakeLight = true;
      if (Math.abs(vForward) > 2) {
        const hbDecel = input.throttle ? 2.2 : 8.5;
        accelForce -= Math.sign(vForward) * hbDecel;
      }
    }

    const drag = -0.00055 * vForward * Math.abs(vForward) - 0.04 * vForward;
    const prevForward = vForward;
    vForward += (accelForce + drag) * dt;

    // 4. Lateral Grip & Deep-Angle Drifting Physics
    const absLat = Math.abs(vLateral);
    const signedSlipRad =
      speedMs > 3 && vForward > 0.5 ? Math.atan2(vLateral, Math.max(2.0, vForward)) : 0;
    const slipDeg = Math.abs(THREE.MathUtils.radToDeg(signedSlipRad));

    const driftingNow =
      vForward > 6.5 &&
      (input.handbrake ||
        slipDeg > 9.5 ||
        (Math.abs(this.steeringAngle) > 0.26 && speedKmh > 65 && absLat > 2.0));

    // Low lateral grip during drift lets the tail swing wide (35°–58°), recovering smoothly when steer & handbrake are released
    let lateralGrip = 8.8 * this.surfaceGrip * spec.gripMult;
    if (this.isAirborne) {
      lateralGrip = 0.2;
    } else if (input.handbrake && vForward > 6.5) {
      lateralGrip = 0.55 * this.surfaceGrip * spec.gripMult;
    } else if (driftingNow) {
      lateralGrip = (rawSteer === 0 ? 1.85 : 1.12) * this.surfaceGrip * spec.gripMult;
    }
    const latDamp = vLateral * Math.min(1, lateralGrip * dt);
    vLateral -= latDamp;

    // Preserve cornering momentum when powering through a deep drift on throttle
    if (!this.isAirborne && driftingNow && input.throttle && vForward > 5) {
      vForward += Math.abs(latDamp) * 0.45;
    }

    // Turbo Boost Pad overlap check
    this.boostPadCooldown = Math.max(0, this.boostPadCooldown - dt);
    if (this.boostPadCooldown <= 0 && !this.isAirborne && boostPads.length > 0 && dt > 0) {
      for (let i = 0; i < boostPads.length; i++) {
        const pad = boostPads[i];
        const dx = this.x - pad.x;
        const dz = this.z - pad.z;
        const pFwdX = Math.sin(pad.heading);
        const pFwdZ = Math.cos(pad.heading);
        const along = dx * pFwdX + dz * pFwdZ;
        const across = dx * pFwdZ - dz * pFwdX;
        if (Math.abs(along) <= pad.length * 0.55 && Math.abs(across) <= pad.width * 0.58) {
          vForward = Math.min(152, Math.max(vForward + pad.boostSpeedMs, 85));
          this.addBoost(0.45);
          this.backfireFlash = 1.0;
          this.boostPadCooldown = 0.65;
          this.onBoostPad?.();
          break;
        }
      }
    }

    const directionSign = vForward >= -0.3 ? 1 : -1;
    const speedSteerFactor = Math.min(1, speedMs / 8.0);
    // driftDir: +1 = left-turn drift (vLateral < 0, nose left of velocity), -1 = right-turn drift (vLateral > 0)
    const driftDir = vLateral < -0.5 ? 1 : vLateral > 0.5 ? -1 : 0;
    const isCounterSteering = driftingNow && driftDir !== 0 && rawSteer === -driftDir && slipDeg > 14;
    const isDeepeningDrift = driftingNow && driftDir !== 0 && rawSteer === driftDir;

    let driftTurnBoost = 1.0;
    if (this.isAirborne) {
      driftTurnBoost = 0.22;
    } else if (input.handbrake && vForward > 6.5) {
      // Aggressive tail-kick when initiating with Space + steer
      driftTurnBoost = slipDeg < 38 ? 1.85 : 1.45;
    } else if (driftingNow) {
      driftTurnBoost = isCounterSteering ? 0.78 : 1.42;
    }

    let targetAngVel =
      this.steeringAngle * 3.45 * speedSteerFactor * driftTurnBoost * directionSign;

    // Tank neutral pivot turn when nearly stationary
    if (spec.pivotTurn && speedMs < 4.0 && rawSteer !== 0) {
      targetAngVel = rawSteer * 1.45;
    }

    // Tank 360-deg turret traverse & 120mm cannon firing
    this.cannonRecoil = Math.max(0, this.cannonRecoil - dt * 2.8);
    this.cannonCooldownTimer = Math.max(0, this.cannonCooldownTimer - dt);
    if (spec.hasCannon && dt > 0) {
      const turretInput = (input.turretLeft ? 1 : 0) - (input.turretRight ? 1 : 0);
      if (turretInput !== 0) {
        this.turretYaw += turretInput * 1.85 * dt;
        if (this.turretYaw > Math.PI) this.turretYaw -= Math.PI * 2;
        if (this.turretYaw < -Math.PI) this.turretYaw += Math.PI * 2;
      }
      if (input.fireCannon && this.cannonCooldownTimer <= 0) {
        this.cannonCooldownTimer = 1.05;
        this.cannonRecoil = 1.0;
        this.bodyPitch = Math.max(-0.085, this.bodyPitch - 0.065);
        this.onCannonFire?.();
      }
    }

    // Soft angle cap (~42°–58° sweet spot) so deep drifts feel dramatic and controllable without spinning 180°
    if (driftingNow && slipDeg > 42 && isDeepeningDrift) {
      const atten = THREE.MathUtils.clamp(1 - (slipDeg - 42) / 24, 0.18, 1.0);
      targetAngVel *= atten;
    }

    // Self-aligning restoring torque: sign matches vLateral (vLateral < 0 => turn right => negative angularVel)
    let driftAlignTorque = 0;
    if (driftingNow) {
      if (slipDeg > 54) {
        driftAlignTorque += Math.sign(vLateral) * Math.min(3.2, (slipDeg - 54) * 0.18);
      }
      if (rawSteer === 0 && !input.handbrake) {
        driftAlignTorque += Math.sign(vLateral) * Math.min(2.1, slipDeg * 0.055);
      }
    }

    const yawResp = input.handbrake ? 11.0 + 12 * entry : driftingNow ? 9.5 : 8.5;
    this.angularVel += (targetAngVel + driftAlignTorque - this.angularVel) * Math.min(1, dt * yawResp);

    const prevHeading = this.heading;
    this.heading += this.angularVel * dt;
    const dHeading = this.heading - prevHeading;

    // True inertial momentum transfer: rotating heading by +dHeading rotates velocity in car-local frame by -dHeading
    const slipPreserve = input.handbrake && vForward > 6.5 ? 0.96 : driftingNow ? 0.91 : 0.30;
    const rotAngle = -dHeading * slipPreserve;
    const cosR = Math.cos(rotAngle);
    const sinR = Math.sin(rotAngle);
    const newFwd = vForward * cosR - vLateral * sinR;
    const newLat = vForward * sinR + vLateral * cosR;
    vForward = newFwd;
    vLateral = newLat;

    const newFwdX = Math.sin(this.heading);
    const newFwdZ = Math.cos(this.heading);
    const newLeftX = Math.cos(this.heading);
    const newLeftZ = -Math.sin(this.heading);

    this.vx = newFwdX * vForward + newLeftX * vLateral;
    this.vz = newFwdZ * vForward + newLeftZ * vLateral;

    const prevX = this.x;
    const prevZ = this.z;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // Shoreline guard for Ocean / Lake stages (skipped while airborne or climbing/launching off ramps)
    const centerElev = getElevationAt(this.x, this.z);
    if (
      !this.isAirborne &&
      this.waterLevel !== null &&
      this.y <= this.waterLevel + 1.2 &&
      this.vy <= 1.8 &&
      centerElev < this.waterLevel - 0.15
    ) {
      const prevY = getElevationAt(prevX, prevZ);
      if (prevY >= this.waterLevel - 0.25) {
        this.x = prevX;
        this.z = prevZ;
        this.vx *= -0.25;
        this.vz *= -0.25;
      }
    }

    // 4-wheel plane fit + true 3D ramp launch & airborne physics
    const prevY = this.y;
    const ground = this.sampleFourWheelGround(getElevationAt);
    if (dt <= 0) {
      this.y = ground.groundY;
      this.vy = 0;
      this.isAirborne = false;
      this.groundPitch += (ground.pitch - this.groundPitch) * 0.5;
      this.groundRoll += (ground.roll - this.groundRoll) * 0.5;
    } else if (!this.isAirborne) {
      if ((ground.groundY < this.y - 0.14 && this.vy > 2.4) || ground.groundY < this.y - 0.95) {
        this.isAirborne = true;
        this.airTime = 0;
        this.airStartX = this.x;
        this.airStartZ = this.z;
        this.vy = Math.max(this.vy, 0.5);
      } else {
        const nextY =
          this.y < ground.groundY
            ? ground.groundY
            : this.y + (ground.groundY - this.y) * Math.min(1, dt * 32);
        const climbVy = (nextY - prevY) / dt;
        if (climbVy >= -0.8) {
          this.vy +=
            (THREE.MathUtils.clamp(climbVy, -2, 30) - this.vy) * Math.min(1, dt * 18);
        } else {
          this.vy = 0;
        }
        this.y = nextY;
        this.groundPitch += (ground.pitch - this.groundPitch) * Math.min(1, dt * 20);
        this.groundRoll += (ground.roll - this.groundRoll) * Math.min(1, dt * 20);
      }
    } else {
      this.airTime += dt;
      this.vy -= 21.5 * dt;
      this.y += this.vy * dt;
      const airPitch = THREE.MathUtils.clamp(
        -Math.atan2(this.vy, Math.max(14, speedMs)),
        -0.42,
        0.42
      );
      this.groundPitch += (airPitch - this.groundPitch) * Math.min(1, dt * 8);
      this.groundRoll += (0 - this.groundRoll) * Math.min(1, dt * 6);

      if (this.y <= ground.groundY) {
        const impactVy = Math.abs(this.vy);
        this.y = ground.groundY;
        if (this.airTime > 0.45) {
          const distanceM = Math.round(Math.hypot(this.x - this.airStartX, this.z - this.airStartZ));
          const bonus = Math.round(distanceM * 20 + this.airTime * 450);
          this.totalDriftScore += bonus;
          this.addBoost(0.28);
          this.onBigAir?.({ distanceM, airTimeSec: this.airTime, bonus, impactVy });
        }
        this.isAirborne = false;
        this.vy = 0;
        this.airTime = 0;
      }
    }

    // 5. Collisions (Buildings + Opponent Traffic Rollover + Police + Map Bounds)
    const impact = this.resolveCollisions(colliders, traffic, police);
    if (impact > 7 && this.driftScore > 0) {
      this.driftScore = 0;
      this.driftMultiplier = 1;
      this.driftTimer = 0;
    }

    const postSpeedMs = Math.hypot(this.vx, this.vz);
    const postSpeedKmh = postSpeedMs * 3.6;
    if (postSpeedKmh > this.topSpeedKmh) this.topSpeedKmh = postSpeedKmh;
    this.distanceKm += (postSpeedMs * dt) / 1000;

    // 6. 8-Speed Hypercar DCT Gearbox & 9,000 RPM
    const prevGear = this.gear;
    const gearThresholds = [0, 75, 130, 185, 245, 310, 375, 440, 540];
    if (vForward < -0.5 && input.brake) {
      this.gear = 0;
    } else {
      let g = 1;
      for (let i = 1; i <= 8; i++) {
        if (postSpeedKmh >= gearThresholds[i] * 0.92 && i < 8) {
          g = i + 1;
        }
      }
      this.gear = g;
    }

    if (this.gear !== prevGear && this.gear > 0 && prevGear > 0) {
      this.backfireFlash = 1.0;
      this.onGearShift?.(this.gear);
    }
    this.backfireFlash = Math.max(0, this.backfireFlash - dt * 6.5);

    const lowGearKmh = this.gear <= 1 ? 0 : gearThresholds[this.gear - 1] * 0.65;
    const highGearKmh = this.gear === 0 ? 75 : gearThresholds[this.gear];
    const ratio = THREE.MathUtils.clamp((postSpeedKmh - lowGearKmh) / Math.max(35, highGearKmh - lowGearKmh), 0, 1);
    const wheelSpinSlip = input.handbrake && input.throttle ? 0.22 : driftingNow ? 0.14 : 0;
    const targetRpm = 1050 + (ratio + wheelSpinSlip) * 7950;
    this.rpm += (Math.min(9200, targetRpm) - this.rpm) * Math.min(1, dt * 12);

    // 7. Chassis Weight Transfer
    const longAccel = (vForward - prevForward) / Math.max(0.001, dt);
    const targetPitch = THREE.MathUtils.clamp(-longAccel * 0.0018, -0.048, 0.055);
    const lateralG = (vForward * this.angularVel) / 9.81;
    const targetRoll = THREE.MathUtils.clamp(
      lateralG * 0.026 - Math.sin(signedSlipRad) * 0.032,
      -0.085,
      0.085
    );
    this.bodyPitch += (targetPitch - this.bodyPitch) * Math.min(1, dt * 9);
    this.bodyRoll += (targetRoll - this.bodyRoll) * Math.min(1, dt * 9);

    this.wheelSpin += (vForward * dt) / 0.358;

    // 8. Drift Scoring
    const postSignedSlipRad =
      postSpeedMs > 4 && vForward > 0.5 ? Math.atan2(vLateral, Math.max(2.0, vForward)) : 0;
    const postSlipDeg = Math.abs(THREE.MathUtils.radToDeg(postSignedSlipRad));
    this.driftSlipRad = postSignedSlipRad;
    this.driftAngleDeg = postSlipDeg;
    this.isDrifting = !this.isAirborne && postSpeedKmh > 25 && vForward > 5 && postSlipDeg > 10.5;

    if (this.isDrifting) {
      this.driftTimer += dt;
      this.driftCooldown = 0.85;
      this.driftMultiplier = Math.min(5, 1 + Math.floor(this.driftTimer / 2.4));
      const rate = (postSpeedKmh * 0.55 + postSlipDeg * 3.4) * this.driftMultiplier;
      this.driftScore += rate * dt;
    } else if (this.driftScore > 0) {
      this.driftCooldown -= dt;
      if (this.driftCooldown <= 0) {
        const banked = Math.round(this.driftScore);
        if (banked >= 50) {
          this.totalDriftScore += banked;
          if (banked > this.bestDriftCombo) this.bestDriftCombo = banked;
          this.onBankDrift?.(banked);
        }
        this.driftScore = 0;
        this.driftMultiplier = 1;
        this.driftTimer = 0;
      }
    }

    const geo = localToStageLatLon(this.stageId, this.x, this.z, this.y);

    return {
      x: this.x,
      y: this.y,
      z: this.z,
      altitudeM: geo.altitudeM,
      lat: geo.lat,
      lon: geo.lon,
      heading: this.heading,
      speedKmh: postSpeedKmh,
      signedSpeedMs: vForward,
      rpm: this.rpm,
      maxRpm: 9000,
      gear: this.gear,
      boost: this.boostFuel,
      isBoosting: wantsBoost,
      isDrifting: this.isDrifting,
      driftAngleDeg: this.driftAngleDeg,
      driftSlipRad: this.driftSlipRad,
      driftScore: Math.round(this.driftScore),
      driftMultiplier: this.driftMultiplier,
      totalDriftScore: this.totalDriftScore,
      bestDriftCombo: this.bestDriftCombo,
      topSpeedKmh: Math.round(this.topSpeedKmh),
      distanceKm: this.distanceKm,
      steeringAngle: this.steeringAngle,
      brakeLight,
      reverseLight,
      throttle: throttleVal,
      bodyPitch: this.bodyPitch,
      bodyRoll: this.bodyRoll,
      groundPitch: this.groundPitch,
      groundRoll: this.groundRoll,
      backfireFlash: this.backfireFlash,
      wheelSpin: this.wheelSpin,
      lateralG,
      isAirborne: this.isAirborne,
      vehicleId: this.vehicleId,
      turretYaw: this.turretYaw,
      cannonCooldown: this.cannonCooldownTimer / 1.05,
      cannonRecoil: this.cannonRecoil,
    };
  }

  private resolveCollisions(
    colliders: BuildingBox[],
    traffic: TrafficBox[],
    police: TrafficBox[]
  ): number {
    const carRadius = 1.42;
    let maxWallImpact = 0;

    // 1. Static Buildings & Guardrails (Circle vs AABB)
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      const closestX = THREE.MathUtils.clamp(this.x, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(this.z, b.minZ, b.maxZ);
      const dx = this.x - closestX;
      const dz = this.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < carRadius * carRadius) {
        const dist = Math.sqrt(distSq);
        let nx = 0;
        let nz = 0;
        let pen = 0;

        if (dist > 0.0001) {
          nx = dx / dist;
          nz = dz / dist;
          pen = carRadius - dist;
        } else {
          const dLeft = Math.abs(this.x - b.minX);
          const dRight = Math.abs(b.maxX - this.x);
          const dTop = Math.abs(this.z - b.minZ);
          const dBot = Math.abs(b.maxZ - this.z);
          const m = Math.min(dLeft, dRight, dTop, dBot);
          if (m === dLeft) nx = -1;
          else if (m === dRight) nx = 1;
          else if (m === dTop) nz = -1;
          else nz = 1;
          pen = carRadius + m;
        }

        this.x += nx * pen;
        this.z += nz * pen;

        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          maxWallImpact = Math.max(maxWallImpact, -vn);
          this.vx -= 1.28 * vn * nx;
          this.vz -= 1.28 * vn * nz;
          this.vx *= 0.93;
          this.vz *= 0.93;
        }
      }
    }

    // 2. Outer Map Bounds (keep car inside 2.1km × 2.1km sculpted terrain)
    const maxBound = 1040;
    if (Math.abs(this.x) > maxBound) {
      const nx = -Math.sign(this.x);
      this.x = Math.sign(this.x) * maxBound;
      const vn = this.vx * nx;
      if (vn < 0) {
        maxWallImpact = Math.max(maxWallImpact, -vn);
        this.vx -= 1.3 * vn * nx;
      }
    }
    if (Math.abs(this.z) > maxBound) {
      const nz = -Math.sign(this.z);
      this.z = Math.sign(this.z) * maxBound;
      const vn = this.vz * nz;
      if (vn < 0) {
        maxWallImpact = Math.max(maxWallImpact, -vn);
        this.vz -= 1.3 * vn * nz;
      }
    }

    if (maxWallImpact > 1.8) {
      this.onCollision?.({ x: this.x, y: this.y, z: this.z, intensity: maxWallImpact });
    }

    // 3. Dynamic Traffic Vehicles -> Massive Crash Explosion + Opponent Car Rollover!
    for (let i = 0; i < traffic.length; i++) {
      const t = traffic[i];
      if (t.crashed) continue;
      const combinedR = carRadius + 1.38;
      const dx = this.x - t.x;
      const dz = this.z - t.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < combinedR * combinedR && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist; // points toward player
        const nz = dz / dist;
        const pen = combinedR - dist;
        this.x += nx * pen * 0.45;
        this.z += nz * pen * 0.45;

        const impactSpeed = Math.hypot(this.vx, this.vz);
        this.onTrafficHit?.({
          index: t.index,
          x: (this.x + t.x) * 0.5,
          y: this.y,
          z: (this.z + t.z) * 0.5,
          vx: this.vx,
          vz: this.vz,
          awayNx: -nx, // points toward opponent car
          awayNz: -nz,
          intensity: Math.max(6, impactSpeed),
        });

        // Keep player momentum scaled by vehicle mass/ramming power
        const ramRetain = VEHICLE_SPECS[this.vehicleId].ramRetain;
        this.vx *= ramRetain;
        this.vz *= ramRetain;
        maxWallImpact = Math.max(maxWallImpact, impactSpeed * 0.5);
      }
    }

    // 4. Police Interceptor Collisions (Takedown Rollover or PIT Shove)
    for (let i = 0; i < police.length; i++) {
      const p = police[i];
      if (p.crashed) continue;
      const combinedR = carRadius + 1.44;
      const dx = this.x - p.x;
      const dz = this.z - p.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < combinedR * combinedR && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const pen = combinedR - dist;
        this.x += nx * pen * 0.5;
        this.z += nz * pen * 0.5;

        const impactSpeed = Math.hypot(this.vx, this.vz);
        this.onPoliceHit?.({
          index: p.index,
          x: (this.x + p.x) * 0.5,
          y: this.y,
          z: (this.z + p.z) * 0.5,
          vx: this.vx,
          vz: this.vz,
          awayNx: -nx,
          awayNz: -nz,
          intensity: Math.max(8, impactSpeed),
        });

        if (impactSpeed > 15) {
          const ramRetain = Math.min(0.98, VEHICLE_SPECS[this.vehicleId].ramRetain + 0.05);
          this.vx *= ramRetain;
          this.vz *= ramRetain;
        } else {
          this.vx = this.vx * 0.82 + nx * 5.5;
          this.vz = this.vz * 0.82 + nz * 5.5;
        }
        maxWallImpact = Math.max(maxWallImpact, impactSpeed * 0.45);
      }
    }

    return maxWallImpact;
  }
}
