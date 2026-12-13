import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { CarTelemetry, VehicleId } from '../types';
import { ProceduralTextures } from '../textures/ProceduralTextures';
import {
  createFormulaAssembly,
  createMonsterAssembly,
  createTankAssembly,
  SimpleVehicleAssembly,
  TankAssembly,
} from './ExtraVehicles';

export class CarModel {
  public readonly root = new THREE.Group();
  public readonly groundGroup = new THREE.Group();
  public readonly chassisGroup = new THREE.Group();

  private activeVehicle: VehicleId = 'ferrari';
  private ferrariGroup = new THREE.Group();
  private tankAssembly: TankAssembly;
  private formulaAssembly: SimpleVehicleAssembly;
  private monsterAssembly: SimpleVehicleAssembly;

  private paintMat: THREE.MeshPhysicalMaterial;
  private glassMat: THREE.MeshPhysicalMaterial;
  private taillightMat: THREE.MeshStandardMaterial;
  private headlightLedMat: THREE.MeshStandardMaterial;
  private underglowMat: THREE.MeshBasicMaterial;

  private spotLeft: THREE.SpotLight;
  private spotRight: THREE.SpotLight;
  private beamLeft: THREE.Mesh;
  private beamRight: THREE.Mesh;
  private flames: THREE.Mesh[] = [];

  private ferrariSteerPivots: THREE.Group[] = [];
  private ferrariWheelSpins: THREE.Group[] = [];
  private steeringSpinGroup: THREE.Group | null = null;

  private lightsOn = true;
  private cockpitMode = false;

  constructor(textures: ProceduralTextures, initialColor = 0xd4001f) {
    // Hierarchy: root (world pos + yaw) -> groundGroup (terrain slope) -> chassisGroup (suspension pitch/roll)
    this.root.add(this.groundGroup);
    this.groundGroup.add(this.chassisGroup);
    this.chassisGroup.add(this.ferrariGroup);

    // 1. Ultra-Realistic Clearcoat Supercar Materials
    this.paintMat = new THREE.MeshPhysicalMaterial({
      color: initialColor,
      metalness: 0.46,
      roughness: 0.21,
      ior: 1.52,
      clearcoat: 1.0,
      clearcoatRoughness: 0.055,
      envMapIntensity: 1.85,
    });

    this.glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c1622,
      metalness: 0.2,
      roughness: 0.04,
      transmission: 0.45,
      opacity: 0.86,
      transparent: true,
      clearcoat: 1.0,
      envMapIntensity: 2.4,
    });

    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0xff1624,
      emissive: new THREE.Color(0xff1220),
      emissiveIntensity: 1.6,
      roughness: 0.15,
      metalness: 0.2,
    });

    this.headlightLedMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xe8f5ff),
      emissiveIntensity: 3.2,
      roughness: 0.1,
    });

    // 2. Load Local Ferrari 458 Italia GLB + Draco
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('/draco/');
    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader(dracoLoader);

    gltfLoader.load('/models/ferrari.glb', (gltf) => {
      const model = gltf.scene;

      // ferrari.glb natively faces -Z; rotate PI inside chassisGroup so nose faces +Z
      const modelWrapper = new THREE.Group();
      modelWrapper.rotation.y = Math.PI;
      modelWrapper.add(model);

      // Apply photorealistic PBR overrides and enable shadows on every mesh
      model.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;

        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const mat = mesh.material as THREE.MeshStandardMaterial;
        const matName = mat?.name ?? '';

        if (matName === 'Body_Color' || mesh.name === 'body') {
          mesh.material = this.paintMat;
        } else if (matName === 'Glass_Gray' || mesh.name === 'glass') {
          mesh.material = this.glassMat;
        } else if (matName === 'Taillight_Glass' || mesh.name === 'lights_red') {
          mesh.material = this.taillightMat;
        } else if (
          matName === 'Projector_Glass' ||
          matName === 'Turn_Signal_LED' ||
          mesh.name === 'lights' ||
          mesh.name === 'leds'
        ) {
          mesh.material = this.headlightLedMat;
        } else if (mat && mat.isMeshStandardMaterial) {
          mat.envMapIntensity = 1.6;
        }
      });

      // Articulate all 4 wheels with dedicated steer pivots & spin groups
      const wheelNames = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'] as const;
      for (const name of wheelNames) {
        const wheel = model.getObjectByName(name);
        if (!wheel || !wheel.parent) continue;

        const isFront = name === 'wheel_fl' || name === 'wheel_fr';
        const parent = wheel.parent;

        const steerPivot = new THREE.Group();
        steerPivot.position.copy(wheel.position);

        const spinGroup = new THREE.Group();
        steerPivot.add(spinGroup);

        wheel.position.set(0, 0, 0);
        spinGroup.add(wheel);
        parent.add(steerPivot);

        if (isFront) {
          this.ferrariSteerPivots.push(steerPivot);
        }
        this.ferrariWheelSpins.push(spinGroup);
      }

      // Articulate cockpit steering wheel around its local Y shaft
      const steeringWheel = model.getObjectByName('steering_wheel');
      if (steeringWheel && steeringWheel.parent) {
        const swParent = steeringWheel.parent;
        const swBasePivot = new THREE.Group();
        swBasePivot.position.copy(steeringWheel.position);
        swBasePivot.quaternion.copy(steeringWheel.quaternion);

        const swSpin = new THREE.Group();
        swBasePivot.add(swSpin);

        steeringWheel.position.set(0, 0, 0);
        steeringWheel.quaternion.identity();
        swSpin.add(steeringWheel);
        swParent.add(swBasePivot);
        this.steeringSpinGroup = swSpin;
      }

      // Exact tire-bottom calibration so wheels sit flush on y=0 with zero bottom clipping
      modelWrapper.updateMatrixWorld(true);
      const bbox = new THREE.Box3().setFromObject(modelWrapper);
      if (Number.isFinite(bbox.min.y)) {
        modelWrapper.position.y = -bbox.min.y + 0.012;
      }

      this.ferrariGroup.add(modelWrapper);
      dracoLoader.dispose();
    });

    // 3. Ferrari Contact Ambient Occlusion Shadow Plane (inside ferrariGroup)
    const texLoader = new THREE.TextureLoader();
    texLoader.load('/models/ferrari_ao.png', (aoTex) => {
      const aoMat = new THREE.MeshBasicMaterial({
        map: aoTex,
        blending: THREE.MultiplyBlending,
        toneMapped: false,
        transparent: true,
        depthWrite: false,
      });
      const aoPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.62, 5.2), aoMat);
      aoPlane.rotation.x = -Math.PI / 2;
      aoPlane.position.y = 0.03;
      this.ferrariGroup.add(aoPlane);
    });

    // 4. Japanese License Plate (Rear Bumper)
    const plateMat = new THREE.MeshStandardMaterial({
      map: textures.licensePlate,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: textures.licensePlate,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.175), plateMat);
    rearPlate.position.set(0, 0.50, -2.28);
    rearPlate.rotation.y = Math.PI;
    this.ferrariGroup.add(rearPlate);

    // 5. Triple Center Exhaust Backfire Flame Cones
    const flameGeo = new THREE.ConeGeometry(0.068, 0.56, 10);
    flameGeo.rotateX(-Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x45c8ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (const fx of [-0.13, 0, 0.13]) {
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(fx, 0.32, -2.42);
      flame.visible = false;
      this.chassisGroup.add(flame);
      this.flames.push(flame);
    }

    // 5b. Extra Selectable Vehicles (Type-10 Tank, Apex F1, Giga Monster Truck)
    this.tankAssembly = createTankAssembly(this.headlightLedMat, this.taillightMat);
    this.tankAssembly.root.visible = false;
    this.chassisGroup.add(this.tankAssembly.root);

    this.formulaAssembly = createFormulaAssembly(
      this.paintMat,
      this.headlightLedMat,
      this.taillightMat
    );
    this.formulaAssembly.root.visible = false;
    this.chassisGroup.add(this.formulaAssembly.root);

    this.monsterAssembly = createMonsterAssembly(
      this.paintMat,
      this.headlightLedMat,
      this.taillightMat
    );
    this.monsterAssembly.root.visible = false;
    this.chassisGroup.add(this.monsterAssembly.root);

    // 6. Real SpotLights & Ground-Skimming Headlight Projection Pools
    this.spotLeft = new THREE.SpotLight(0xeef6ff, 22, 110, Math.PI / 5.0, 0.55, 1.35);
    this.spotLeft.position.set(0.70, 0.62, 2.08);
    this.spotLeft.target.position.set(0.85, 0.0, 28);
    this.spotRight = new THREE.SpotLight(0xeef6ff, 22, 110, Math.PI / 5.0, 0.55, 1.35);
    this.spotRight.position.set(-0.70, 0.62, 2.08);
    this.spotRight.target.position.set(-0.85, 0.0, 28);
    this.chassisGroup.add(this.spotLeft, this.spotLeft.target, this.spotRight, this.spotRight.target);

    const beamGeo = new THREE.PlaneGeometry(3.4, 15);
    beamGeo.rotateX(-Math.PI / 2);
    beamGeo.translate(0, 0, 7.5);
    const beamMat = new THREE.MeshBasicMaterial({
      map: textures.glowSprite,
      color: 0xdcf0ff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.beamLeft = new THREE.Mesh(beamGeo, beamMat);
    this.beamLeft.position.set(0.70, 0.11, 2.15);
    this.beamRight = new THREE.Mesh(beamGeo, beamMat);
    this.beamRight.position.set(-0.70, 0.11, 2.15);
    this.groundGroup.add(this.beamLeft, this.beamRight);

    // 7. Subtle Ground Underglow
    this.underglowMat = new THREE.MeshBasicMaterial({
      map: textures.glowSprite,
      color: 0x00c8ff,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const underglow = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 5.2), this.underglowMat);
    underglow.rotation.x = -Math.PI / 2;
    underglow.position.set(0, 0.025, 0);
    this.groundGroup.add(underglow);
  }

  public setVehicle(id: VehicleId): void {
    this.activeVehicle = id;
    this.ferrariGroup.visible = id === 'ferrari';
    this.tankAssembly.root.visible = id === 'tank';
    this.formulaAssembly.root.visible = id === 'formula';
    this.monsterAssembly.root.visible = id === 'monster';

    if (id === 'tank') {
      this.spotLeft.position.set(1.15, 1.18, 2.95);
      this.spotRight.position.set(-1.15, 1.18, 2.95);
      this.beamLeft.position.set(1.15, 0.11, 3.0);
      this.beamRight.position.set(-1.15, 0.11, 3.0);
    } else if (id === 'monster') {
      this.spotLeft.position.set(0.8, 1.68, 2.55);
      this.spotRight.position.set(-0.8, 1.68, 2.55);
      this.beamLeft.position.set(0.8, 0.11, 2.6);
      this.beamRight.position.set(-0.8, 0.11, 2.6);
    } else {
      this.spotLeft.position.set(0.7, 0.62, 2.08);
      this.spotRight.position.set(-0.7, 0.62, 2.08);
      this.beamLeft.position.set(0.7, 0.11, 2.15);
      this.beamRight.position.set(-0.7, 0.11, 2.15);
    }
  }

  public getCannonMuzzlePose(outPos: THREE.Vector3, outDir: THREE.Vector3): boolean {
    if (this.activeVehicle !== 'tank') return false;
    this.root.updateMatrixWorld(true);
    this.tankAssembly.muzzleTip.getWorldPosition(outPos);
    this.tankAssembly.turretGroup.getWorldDirection(outDir);
    outDir.normalize();
    return true;
  }

  public setPaintColor(hex: number): void {
    this.paintMat.color.setHex(hex);
  }

  public toggleHeadlights(): boolean {
    this.lightsOn = !this.lightsOn;
    return this.lightsOn;
  }

  public isLightsOn(): boolean {
    return this.lightsOn;
  }

  public setCockpitMode(inCockpit: boolean): void {
    if (this.cockpitMode === inCockpit) return;
    this.cockpitMode = inCockpit;
    this.glassMat.visible = !inCockpit;
    this.glassMat.opacity = inCockpit ? 0.08 : 0.86;
    this.glassMat.depthWrite = !inCockpit;
    this.glassMat.needsUpdate = true;
  }

  public getCockpitCameraPose(
    outPos: THREE.Vector3,
    outTarget: THREE.Vector3,
    steeringAngle: number,
    driftSlipRad = 0,
    turretYaw = 0
  ): void {
    this.root.updateMatrixWorld(true);
    const lookX = steeringAngle * 4.0 + Math.sin(driftSlipRad) * 9.5;
    if (this.activeVehicle === 'tank') {
      void turretYaw;
      outPos.set(0.0, 1.24, 0.55).applyMatrix4(this.tankAssembly.turretGroup.matrixWorld);
      outTarget.set(0.0, 0.55, 42.0).applyMatrix4(this.tankAssembly.turretGroup.matrixWorld);
    } else if (this.activeVehicle === 'formula') {
      outPos.set(0.0, 0.84, 0.52).applyMatrix4(this.chassisGroup.matrixWorld);
      outTarget.set(lookX, 0.80, 28.0).applyMatrix4(this.chassisGroup.matrixWorld);
    } else if (this.activeVehicle === 'monster') {
      outPos.set(0.0, 2.48, 0.92).applyMatrix4(this.chassisGroup.matrixWorld);
      outTarget.set(lookX, 2.2, 28.0).applyMatrix4(this.chassisGroup.matrixWorld);
    } else {
      // Positioned ahead of the windshield over the hood so zero interior or steering wheel obstructs the view
      outPos.set(0.0, 1.06, 0.78).applyMatrix4(this.chassisGroup.matrixWorld);
      // Subtle look-to-travel pan during deep drifts so the hood angles visibly while keeping road sightlines clear
      outTarget.set(lookX, 0.98, 28.0).applyMatrix4(this.chassisGroup.matrixWorld);
    }
  }

  public updateVisuals(t: CarTelemetry, nightFactor: number, elapsedTime: number): void {
    this.root.position.set(t.x, t.y, t.z);
    this.root.rotation.y = t.heading;

    this.groundGroup.rotation.set(t.groundPitch, 0, t.groundRoll);
    this.chassisGroup.rotation.set(t.bodyPitch, 0, t.bodyRoll);
    this.chassisGroup.position.y = Math.sin(t.wheelSpin * 2.0) * 0.003 * Math.min(1, t.speedKmh / 240);

    const visualSteer = t.isDrifting
      ? THREE.MathUtils.clamp(t.steeringAngle * 0.45 + t.driftSlipRad * 0.85, -0.62, 0.62)
      : t.steeringAngle;

    if (t.vehicleId === 'ferrari') {
      for (const pivot of this.ferrariSteerPivots) pivot.rotation.y = visualSteer;
      for (const spin of this.ferrariWheelSpins) spin.rotation.x = -t.wheelSpin;
      if (this.steeringSpinGroup) {
        this.steeringSpinGroup.rotation.y = -t.steeringAngle * 2.2;
      }
    } else if (t.vehicleId === 'formula') {
      for (const pivot of this.formulaAssembly.frontSteerPivots) pivot.rotation.y = visualSteer;
      for (const spin of this.formulaAssembly.wheelSpins) spin.rotation.x = t.wheelSpin;
    } else if (t.vehicleId === 'monster') {
      for (const pivot of this.monsterAssembly.frontSteerPivots) pivot.rotation.y = visualSteer;
      for (const spin of this.monsterAssembly.wheelSpins) spin.rotation.x = t.wheelSpin * 0.42;
    } else if (t.vehicleId === 'tank') {
      for (const spin of this.tankAssembly.wheelSpins) spin.rotation.x = t.wheelSpin;
      this.tankAssembly.trackTex.offset.y = -t.wheelSpin * 0.18;
      this.tankAssembly.turretGroup.rotation.y = t.turretYaw;
      this.tankAssembly.barrelRecoilGroup.position.z = 1.55 - t.cannonRecoil * 0.58;

      const swayZ = THREE.MathUtils.clamp(-t.lateralG * 0.03, -0.22, 0.22);
      const swayX = -t.cannonRecoil * 0.25 - Math.min(0.28, (t.speedKmh / 240) * 0.28);
      this.tankAssembly.antennaL.rotation.set(swayX, 0, swayZ);
      this.tankAssembly.antennaR.rotation.set(swayX * 0.9, 0, swayZ * 1.1);

      const flashActive = t.cannonRecoil > 0.72;
      this.tankAssembly.muzzleFlashMesh.visible = flashActive;
      if (flashActive) {
        const sc = 0.8 + (t.cannonRecoil - 0.72) * 3.5;
        this.tankAssembly.muzzleFlashMesh.scale.setScalar(sc);
        this.tankAssembly.muzzleFlashMesh.rotation.z = elapsedTime * 28;
        this.tankAssembly.muzzleLight.intensity = 28 * ((t.cannonRecoil - 0.72) / 0.28);
      } else {
        this.tankAssembly.muzzleLight.intensity = 0;
      }
    }

    const baseTail = this.lightsOn ? 1.6 : 0.4;
    this.taillightMat.emissiveIntensity = t.brakeLight ? 5.0 : baseTail;

    const beamActive = this.lightsOn && nightFactor > 0.3;
    this.headlightLedMat.emissiveIntensity = this.lightsOn ? 3.2 : 0.2;
    this.spotLeft.intensity = this.lightsOn ? 22 * Math.max(0.25, nightFactor) : 0;
    this.spotRight.intensity = this.lightsOn ? 22 * Math.max(0.25, nightFactor) : 0;
    this.beamLeft.visible = beamActive;
    this.beamRight.visible = beamActive;
    this.underglowMat.opacity =
      this.lightsOn && t.vehicleId !== 'tank' ? 0.20 * nightFactor : 0;

    const flameAmt = t.isBoosting ? 0.78 + Math.sin(elapsedTime * 52) * 0.22 : t.backfireFlash;
    const showFlame = t.vehicleId !== 'tank' && flameAmt > 0.08;
    for (const flame of this.flames) {
      flame.visible = showFlame;
      if (showFlame) {
        const s = 0.68 + flameAmt * 0.9;
        flame.scale.set(s, s, s * (t.isBoosting ? 1.65 : 1.0));
        (flame.material as THREE.MeshBasicMaterial).color.setHex(t.isBoosting ? 0x35d4ff : 0xff8c2b);
      }
    }
  }
}
