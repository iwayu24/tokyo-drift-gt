import * as THREE from 'three';
import { CameraMode, CarTelemetry } from '../types';
import { CarModel } from '../vehicle/CarModel';

const CAMERA_MODES: CameraMode[] = ['chase', 'cockpit', 'hood', 'bumper', 'cinematic'];

export class CameraController {
  public mode: CameraMode = 'chase';
  private camera: THREE.PerspectiveCamera;
  private smoothPos = new THREE.Vector3(-140, 8, -360);
  private smoothTarget = new THREE.Vector3(-120, 4, -360);
  private shakeIntensity = 0;
  private orbitAngle = 0.85;
  private initialized = false;
  private smoothDriftSlip = 0;
  private tmpPos = new THREE.Vector3();
  private tmpTarget = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  public cycleMode(): CameraMode {
    const idx = CAMERA_MODES.indexOf(this.mode);
    this.mode = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    return this.mode;
  }

  public toggleDriverView(): CameraMode {
    this.mode = this.mode === 'cockpit' ? 'chase' : 'cockpit';
    return this.mode;
  }

  public getLabel(): string {
    return this.mode.toUpperCase();
  }

  public addShake(amount: number): void {
    this.shakeIntensity = Math.min(0.95, this.shakeIntensity + amount);
  }

  public triggerCrashPunch(intensity: number): void {
    this.shakeIntensity = Math.min(1.15, this.shakeIntensity + Math.min(0.95, intensity * 0.032));
    this.camera.fov = Math.min(96, this.camera.fov + Math.min(7, intensity * 0.15));
    this.camera.updateProjectionMatrix();
  }

  public snapTo(t: CarTelemetry): void {
    const fwdX = Math.sin(t.heading);
    const fwdZ = Math.cos(t.heading);
    this.smoothPos.set(t.x - fwdX * 6.0, t.y + 2.1, t.z - fwdZ * 6.0);
    this.smoothTarget.set(t.x + fwdX * 7.5, t.y + 0.95, t.z + fwdZ * 7.5);
    this.smoothDriftSlip = 0;
    this.initialized = true;
  }

  public update(dt: number, t: CarTelemetry, isTitleShowcase: boolean, carModel: CarModel): void {
    if (!this.initialized) {
      this.snapTo(t);
    }

    const sin = Math.sin(t.heading);
    const cos = Math.cos(t.heading);
    const fwdX = sin;
    const fwdZ = cos;

    this.smoothDriftSlip += (t.driftSlipRad - this.smoothDriftSlip) * (1 - Math.exp(-6.5 * dt));

    let targetFov = 58;
    const activeMode: CameraMode = isTitleShowcase ? 'cinematic' : this.mode;

    if (activeMode === 'cockpit') {
      carModel.getCockpitCameraPose(
        this.tmpPos,
        this.tmpTarget,
        t.steeringAngle,
        this.smoothDriftSlip,
        t.turretYaw
      );
      targetFov = 72 + Math.min(16, (t.speedKmh / 500) * 16) + (t.isBoosting ? 3 : 0);

      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.6);
      const speedShake = t.speedKmh > 300 ? ((t.speedKmh - 300) / 220) * 0.015 : 0;
      const totalShake = this.shakeIntensity * 0.4 + speedShake;

      this.camera.position.set(
        this.tmpPos.x + (Math.random() - 0.5) * totalShake,
        this.tmpPos.y + (Math.random() - 0.5) * totalShake,
        this.tmpPos.z + (Math.random() - 0.5) * totalShake
      );
      this.camera.lookAt(this.tmpTarget);
      this.smoothPos.copy(this.tmpPos);
      this.smoothTarget.copy(this.tmpTarget);
    } else {
      if (activeMode === 'chase') {
        const speedNorm = Math.min(1, t.speedKmh / 500);
        const camHeading = t.heading + this.smoothDriftSlip * 0.62;
        const camFwdX = Math.sin(camHeading);
        const camFwdZ = Math.cos(camHeading);
        const camLeftX = Math.cos(camHeading);
        const camLeftZ = -Math.sin(camHeading);
        const driftPullBack = Math.min(1.4, Math.abs(this.smoothDriftSlip) * 1.35);
        const driftSideOffset = THREE.MathUtils.clamp(this.smoothDriftSlip * 1.4, -1.35, 1.35);
        const isHeavy = t.vehicleId === 'tank' || t.vehicleId === 'monster';
        const distBack = 5.8 + (isHeavy ? 1.8 : 0) + speedNorm * 1.3 + driftPullBack;
        const height = t.y + 2.02 + (isHeavy ? 0.78 : 0) + speedNorm * 0.22 + driftPullBack * 0.12;

        this.tmpPos.set(
          t.x - camFwdX * distBack + camLeftX * driftSideOffset,
          height,
          t.z - camFwdZ * distBack + camLeftZ * driftSideOffset
        );
        this.tmpTarget.set(
          t.x + camFwdX * 8.0,
          t.y + 0.95,
          t.z + camFwdZ * 8.0
        );
        targetFov = 56 + speedNorm * 30 + Math.min(5, Math.abs(this.smoothDriftSlip) * 5.5) + (t.isBoosting ? 4 : 0);

        this.smoothPos.lerp(this.tmpPos, 1 - Math.exp(-10.0 * dt));
        this.smoothTarget.lerp(this.tmpTarget, 1 - Math.exp(-13.0 * dt));
      } else if (activeMode === 'bumper') {
        this.tmpPos.set(t.x + fwdX * 2.28, t.y + 0.56, t.z + fwdZ * 2.28);
        this.tmpTarget.set(t.x + fwdX * 22, t.y + 0.70, t.z + fwdZ * 22);
        targetFov = 68 + Math.min(22, (t.speedKmh / 500) * 22);
        this.smoothPos.copy(this.tmpPos);
        this.smoothTarget.copy(this.tmpTarget);
      } else if (activeMode === 'hood') {
        this.tmpPos.set(t.x + fwdX * 0.35, t.y + 1.24, t.z + fwdZ * 0.35);
        this.tmpTarget.set(t.x + fwdX * 24, t.y + 0.98, t.z + fwdZ * 24);
        targetFov = 64 + Math.min(20, (t.speedKmh / 500) * 20);
        this.smoothPos.copy(this.tmpPos);
        this.smoothTarget.copy(this.tmpTarget);
      } else {
        this.orbitAngle += dt * (isTitleShowcase ? 0.22 : 0.42);
        const radius = isTitleShowcase ? 6.6 : 7.0;
        this.tmpPos.set(
          t.x + Math.sin(this.orbitAngle) * radius,
          t.y + (isTitleShowcase ? 1.95 : 2.35),
          t.z + Math.cos(this.orbitAngle) * radius
        );
        this.tmpTarget.set(t.x, t.y + 0.85, t.z);
        targetFov = 50;
        this.smoothPos.lerp(this.tmpPos, 1 - Math.exp(-6.0 * dt));
        this.smoothTarget.lerp(this.tmpTarget, 1 - Math.exp(-8.0 * dt));
      }

      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.6);
      const speedShake = t.speedKmh > 280 ? ((t.speedKmh - 280) / 220) * 0.048 : 0;
      const totalShake = this.shakeIntensity + speedShake;

      this.camera.position.set(
        this.smoothPos.x + (Math.random() - 0.5) * totalShake,
        Math.max(t.y + 0.35, this.smoothPos.y + (Math.random() - 0.5) * totalShake * 0.8),
        this.smoothPos.z + (Math.random() - 0.5) * totalShake
      );
      this.camera.lookAt(this.smoothTarget);
    }

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 7);
      this.camera.updateProjectionMatrix();
    }
  }
}
