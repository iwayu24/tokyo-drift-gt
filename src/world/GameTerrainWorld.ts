import { ginzaRepairPoses } from './GinzaRepairs';
import * as THREE from 'three';
import { createLampPoolMaterial } from '../render/GroundLighting';
import { BoostPad, BuildingBox, JumpRamp, RealRoadSegment, StageId } from '../types';
import { ProceduralTextures } from '../textures/ProceduralTextures';
import { WaterSurface, WaterWeatherUniforms } from './WaterSurface';
import { CityArchitecture } from './CityArchitecture';
import { CityServiceKit } from './CityServiceKit';
import { CityKit } from './CityKit';
import { detailedStreetTrees } from './CityTrees';
import { addCityDetails } from './CityDetailKit';
import { portPlacements } from './PortKit';
import { HarborKit, harborPlacements } from './HarborKit';
import { ScenicKit, StageAssetKit, inspectableScenicPlacements, type ScenicStage, type StageAssetPose } from './ScenicKit';
import { lakesidePlacements, railPlacements, suspensionPlacements } from './Lakeside';
import { alpinePlacements } from './AlpinePlacements';
import { shonanMarinaPlacements } from './ShonanMarina';
import { mountainPlacements } from './MountainPlacements';
import { shonanPlacements } from './ShonanCoast';
import { buildStreetDetails } from './StreetDetails';
import { buildExtraStage, ExtraStageContext, SplineSample } from './ExtraStages';

interface SailboatEntry {
  group: THREE.Group;
  baseY: number;
  phase: number;
}

export class GameTerrainWorld {
  public readonly stageId: StageId;
  public readonly colliders: BuildingBox[] = [];
  public readonly roadSegments: RealRoadSegment[] = [];
  public readonly jumpRamps: JumpRamp[] = [];
  public readonly boostPads: BoostPad[] = [];
  public surfaceGrip = 1.0;
  public readonly spawn = { x: -5.2, z: 112, heading: Math.PI };

  private scene: THREE.Scene;
  private textures: ProceduralTextures;
  private root = new THREE.Group();
  private serviceKit?: CityServiceKit;
  private cityKit?: CityKit;
  private scenicKit?: ScenicKit;
  private shonanKit?: StageAssetKit;
  private harborKit?: HarborKit;
  private mountainKit?: StageAssetKit;
  private ginzaRepairs?: StageAssetKit;
  private detailedTrees?: StageAssetKit;
  private detailedSignals?: StageAssetKit;
  private alpineKit?: StageAssetKit;
  private marinaKit?: StageAssetKit;
  private portKit?: StageAssetKit;
  private stageDisposals: Array<() => void> = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  private terrainMats: THREE.MeshStandardMaterial[] = [];
  private roadMats: THREE.MeshStandardMaterial[] = [];
  private nightEmissiveMats: THREE.MeshStandardMaterial[] = [];
  private waterSurface: WaterSurface | null = null;
  private sailboats: SailboatEntry[] = [];
  private trafficLightsUpdater: ((elapsed: number) => void) | null = null;
  private extraUpdaters: Array<(elapsed: number, nightFactor: number) => void> = [];

  // Heightfield grid for exact barycentric grounding
  private readonly gridSize = 2200;
  private readonly gridSegs = 180;
  private readonly gridHeights = new Float32Array(181 * 181);
  private readonly isCityWorld: boolean;
  private bridgeSamples: SplineSample[] = [];
  private bridgeWidth = 17;

  constructor(scene: THREE.Scene, textures: ProceduralTextures, stageId: StageId) {
    this.scene = scene;
    this.textures = textures;
    this.stageId = stageId;
    this.isCityWorld = stageId === 'tokyo' || stageId === 'ginza';
    this.scene.add(this.root);
    if (!this.isCityWorld) this.scenicKit = new ScenicKit(this.root);

    if (this.isCityWorld) {
      this.buildCityStage(stageId === 'ginza');
    } else if (stageId === 'hakone') {
      this.buildHakoneStage();
    } else if (stageId === 'shonan') {
      this.buildShonanStage();
    } else {
      buildExtraStage(this.createExtraStageContext(), stageId);
    }
  }

  private createExtraStageContext(): ExtraStageContext {
    return {
      scene: this.scene,
      root: this.root,
      addDispose: (fn) => { this.stageDisposals.push(fn); },
      addScenic: (stage, samples, width, start) => this.addScenic(stage, samples, width, start),
      spawn: this.spawn,
      colliders: this.colliders,
      roadSegments: this.roadSegments,
      jumpRamps: this.jumpRamps,
      boostPads: this.boostPads,
      geometries: this.geometries,
      materials: this.materials,
      terrainMats: this.terrainMats,
      roadMats: this.roadMats,
      nightEmissiveMats: this.nightEmissiveMats,
      getMeshHeightAt: (x, z) => this.getMeshHeightAt(x, z),
      setWaterSurface: (water) => {
        this.waterSurface = water;
      },
      setBridgeSamples: (samples, width) => {
        this.bridgeSamples = samples;
        this.bridgeWidth = width;
      },
      setSurfaceGrip: (grip) => {
        this.surfaceGrip = grip;
      },
      addAnimatedUpdate: (fn) => {
        this.extraUpdaters.push(fn);
      },
      sampleClosedCurve: (curve, count, bridgePredicate) =>
        this.sampleClosedCurve(curve, count, bridgePredicate),
      buildCarvedTerrainMesh: (roadSamples, roadWidth, naturalHeightFn, colorFn) =>
        this.buildCarvedTerrainMesh(roadSamples, roadWidth, naturalHeightFn, colorFn),
      buildSplineHighway: (samples, roadWidth, withKerbs, withGuardrails) =>
        this.buildSplineHighway(samples, roadWidth, withKerbs, withGuardrails),
    };
  }

  public getTerrainMaterials(): THREE.MeshStandardMaterial[] {
    return this.terrainMats;
  }

  public getRoadMaterials(): THREE.MeshStandardMaterial[] {
    return this.roadMats;
  }

  public getNightEmissiveMaterials(): THREE.MeshStandardMaterial[] {
    return this.nightEmissiveMats;
  }

  public getWaterLevel(): number | null {
    if (this.stageId === 'hakone' || this.stageId === 'fuji') return 2.0;
    if (this.stageId === 'shonan' || this.stageId === 'wangan') return 0.5;
    if (this.stageId === 'stunt') return -1.5;
    return null;
  }

  /**
   * Exact barycentric triangle lookup on terrain grid, elevated bridges, and 3D jump ramps.
   */
  public getMeshHeightAt(x: number, z: number): number {
    let baseY = -Infinity;

    // Check elevated bridge/skyway deck first
    if (this.bridgeSamples.length > 0) {
      let bestBridgeD2 = (this.bridgeWidth * 0.55) * (this.bridgeWidth * 0.55);
      for (let i = 0; i < this.bridgeSamples.length; i++) {
        const s = this.bridgeSamples[i];
        const dx = x - s.x;
        const dz = z - s.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestBridgeD2) {
          bestBridgeD2 = d2;
          baseY = s.y;
        }
      }
    }

    if (baseY === -Infinity) {
      if (this.stageId === 'stunt') {
        const dEdge = Math.max(Math.abs(x), Math.abs(z));
        baseY = dEdge <= 430 ? 0 : -5.0;
      } else if (this.isCityWorld) {
        baseY = z > 426 ? Math.max(-3.5, -(z - 426) * 0.14) : 0;
      } else {
        const half = this.gridSize * 0.5;
        const segs = this.gridSegs;
        const stride = segs + 1;

        const gx = THREE.MathUtils.clamp(((x + half) / this.gridSize) * segs, 0, segs);
        const gz = THREE.MathUtils.clamp(((z + half) / this.gridSize) * segs, 0, segs);

        const ix = Math.min(segs - 1, Math.floor(gx));
        const iz = Math.min(segs - 1, Math.floor(gz));
        const fx = gx - ix;
        const fz = gz - iz;

        const h00 = this.gridHeights[iz * stride + ix];
        const h10 = this.gridHeights[iz * stride + ix + 1];
        const h01 = this.gridHeights[(iz + 1) * stride + ix];
        const h11 = this.gridHeights[(iz + 1) * stride + ix + 1];

        if (fx + fz <= 1) {
          baseY = h00 + fx * (h10 - h00) + fz * (h01 - h00);
        } else {
          baseY = h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
        }
      }
    }

    // Check 3D Jump Ramps (smooth upward curved wedge matching ramp mesh exactly)
    for (let i = 0; i < this.jumpRamps.length; i++) {
      const r = this.jumpRamps[i];
      const dx = x - r.x;
      const dz = z - r.z;
      const fwdX = Math.sin(r.heading);
      const fwdZ = Math.cos(r.heading);
      const along = dx * fwdX + dz * fwdZ;
      const across = dx * fwdZ - dz * fwdX;
      if (Math.abs(along) <= r.length * 0.5 && Math.abs(across) <= r.width * 0.5) {
        const t = THREE.MathUtils.clamp((along + r.length * 0.5) / r.length, 0, 1);
        const rampY = r.baseY + r.height * (t * t * 0.45 + t * 0.55);
        if (rampY > baseY) baseY = rampY;
      }
    }

    return baseY;
  }

  public update(elapsedTime: number, nightFactor: number, waterUniforms: WaterWeatherUniforms): void {
    this.waterSurface?.update(elapsedTime, waterUniforms);
    this.trafficLightsUpdater?.(elapsedTime);
    for (let i = 0; i < this.extraUpdaters.length; i++) {
      this.extraUpdaters[i](elapsedTime, nightFactor);
    }
    for (const b of this.sailboats) {
      b.group.position.y = b.baseY + Math.sin(elapsedTime * 1.4 + b.phase) * 0.18;
      b.group.rotation.z = Math.sin(elapsedTime * 1.1 + b.phase) * 0.045;
      b.group.rotation.x = Math.cos(elapsedTime * 0.9 + b.phase) * 0.025;
    }
  }

  public dispose(): void {
    this.serviceKit?.dispose();
    this.cityKit?.dispose();
    this.scenicKit?.dispose();
    this.shonanKit?.dispose();
    this.harborKit?.dispose();
    this.mountainKit?.dispose();
    this.ginzaRepairs?.dispose();
    this.detailedTrees?.dispose();
    this.detailedSignals?.dispose();
    this.alpineKit?.dispose();
    this.marinaKit?.dispose();
    this.portKit?.dispose();
    this.stageDisposals.splice(0).forEach(fn => fn());
    this.waterSurface?.dispose();
    this.waterSurface = null;
    this.scene.remove(this.root);
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.geometries = [];
    this.materials = [];
    this.terrainMats = [];
    this.roadMats = [];
    this.nightEmissiveMats = [];
    this.sailboats = [];
    this.bridgeSamples = [];
    this.extraUpdaters = [];
    this.jumpRamps.length = 0;
    this.boostPads.length = 0;
    this.surfaceGrip = 1.0;
  }

  // =========================================================================
  // STAGE 1 & 4: TOKYO METRO / GINZA NIGHT
  // =========================================================================
  private buildCityStage(isGinza: boolean): void {
    const centers = [-408, -272, -136, 0, 136, 272, 408];
    const roadWidth = 26;
    const blockSize = 110;
    const plazaHalf = 36;
    const roundaboutRadius = 9.5;
    const cityHalfExtent = 421;

    if (isGinza) {
      this.spawn.x = 136 - 5.2;
      this.spawn.z = -18;
      this.spawn.heading = Math.PI;
    } else {
      this.spawn.x = -5.2;
      this.spawn.z = 112;
      this.spawn.heading = Math.PI;
    }

    // Export road network for AI traffic & minimap
    for (const rc of centers) {
      this.roadSegments.push({
        id: `ns-${rc}`,
        points: [
          { x: rc, z: -cityHalfExtent + 16 },
          { x: rc, z: 0 },
          { x: rc, z: cityHalfExtent - 16 },
        ],
        width: roadWidth,
        category: '都市幹線',
        isMajor: true,
        length: cityHalfExtent * 2 - 32,
      });
      this.roadSegments.push({
        id: `ew-${rc}`,
        points: [
          { x: -cityHalfExtent + 16, z: rc },
          { x: 0, z: rc },
          { x: cityHalfExtent - 16, z: rc },
        ],
        width: roadWidth,
        category: '都市幹線',
        isMajor: true,
        length: cityHalfExtent * 2 - 32,
      });
    }

    // Ground & Bayfront Water
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x1a1e26,
      map: this.textures.terrainDetailMap,
      roughness: 0.65,
      metalness: 0.1,
    });
    this.materials.push(groundMat);
    this.terrainMats.push(groundMat);

    const groundGeo = new THREE.PlaneGeometry(cityHalfExtent * 2 + 12, cityHalfExtent * 2 + 12);
    groundGeo.rotateX(-Math.PI / 2);
    this.geometries.push(groundGeo);
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.receiveShadow = true;
    this.root.add(groundMesh);

    // Tokyo Bay animated water on south edge
    this.waterSurface = new WaterSurface(this.scene, -1.2, 'ocean');

    // Crisp Asphalt Road Grid
    const roadTex = this.textures.road;
    roadTex.map.repeat.set(1, 3.8);
    roadTex.roughnessMap.repeat.set(1, 3.8);
    roadTex.bumpMap.repeat.set(1, 3.8);

    const asphaltMat = new THREE.MeshStandardMaterial({
      color: 0xbac4d8,
      map: roadTex.map,
      roughnessMap: roadTex.roughnessMap,
      bumpMap: roadTex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.42,
      metalness: 0.14,
      envMapIntensity: 1.35,
    });
    this.materials.push(asphaltMat);
    this.roadMats.push(asphaltMat);

    const segGeo = new THREE.PlaneGeometry(roadWidth, blockSize);
    segGeo.rotateX(-Math.PI / 2);
    this.geometries.push(segGeo);

    const nsPos: THREE.Vector3[] = [];
    const ewPos: THREE.Vector3[] = [];
    for (const rc of centers) {
      for (let i = 0; i < centers.length - 1; i++) {
        const mid = (centers[i] + centers[i + 1]) * 0.5;
        nsPos.push(new THREE.Vector3(rc, 0.015, mid));
        ewPos.push(new THREE.Vector3(mid, 0.017, rc));
      }
    }

    const nsInst = new THREE.InstancedMesh(segGeo, asphaltMat, nsPos.length);
    nsInst.receiveShadow = true;
    const ewInst = new THREE.InstancedMesh(segGeo, asphaltMat, ewPos.length);
    ewInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    nsPos.forEach((p, idx) => {
      dummy.position.copy(p);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      nsInst.setMatrixAt(idx, dummy.matrix);
    });
    ewPos.forEach((p, idx) => {
      dummy.position.copy(p);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.updateMatrix();
      ewInst.setMatrixAt(idx, dummy.matrix);
    });
    this.root.add(nsInst, ewInst);

    // Crosswalk intersections
    const crossGeo = new THREE.PlaneGeometry(roadWidth, roadWidth);
    crossGeo.rotateX(-Math.PI / 2);
    const crossMat = new THREE.MeshStandardMaterial({
      map: this.textures.crosswalkMap,
      roughness: 0.48,
      metalness: 0.1,
    });
    this.geometries.push(crossGeo);
    this.materials.push(crossMat);
    const crossInst = new THREE.InstancedMesh(crossGeo, crossMat, centers.length * centers.length - 1);
    crossInst.receiveShadow = true;
    let cIdx = 0;
    for (const rx of centers) {
      for (const rz of centers) {
        if (rx === 0 && rz === 0) continue;
        dummy.position.set(rx, 0.02, rz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        crossInst.setMatrixAt(cIdx++, dummy.matrix);
      }
    }
    this.root.add(crossInst);
    this.extraUpdaters.push(buildStreetDetails({ root: this.root, geometries: this.geometries, materials: this.materials }, centers, roadWidth, asphaltMat, isGinza));

    if (isGinza) {
      this.ginzaRepairs = new StageAssetKit(this.root, 'ginza-repairs.glb', 'Blender / Ginza asphalt repairs');
      void this.ginzaRepairs.populate(ginzaRepairPoses(centers));
    }

    // Central Drift Plaza & Monument
    const plazaGeo = new THREE.RingGeometry(roundaboutRadius + 0.5, 34, 48);
    plazaGeo.rotateX(-Math.PI / 2);
    const plazaMat = new THREE.MeshStandardMaterial({ color: 0x222834, roughness: 0.35, metalness: 0.15 });
    const guideGeo = new THREE.RingGeometry(15.5, 16.2, 64);
    guideGeo.rotateX(-Math.PI / 2);
    const guideMat = new THREE.MeshBasicMaterial({ color: 0xffb84d, transparent: true, opacity: 0.72 });
    this.geometries.push(plazaGeo, guideGeo);
    this.materials.push(plazaMat, guideMat);

    const plazaMesh = new THREE.Mesh(plazaGeo, plazaMat);
    plazaMesh.position.y = 0.022;
    plazaMesh.receiveShadow = true;
    const guideMesh = new THREE.Mesh(guideGeo, guideMat);
    guideMesh.position.y = 0.028;
    this.root.add(plazaMesh, guideMesh);

    this.buildCentralMonument(roundaboutRadius);
    this.colliders.push({
      minX: -roundaboutRadius + 0.6,
      maxX: roundaboutRadius - 0.6,
      minZ: -roundaboutRadius + 0.6,
      maxZ: roundaboutRadius - 0.6,
      height: 28,
    });

    // City Blocks & Skyscrapers
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: this.textures.sidewalkMap,
      roughness: 0.78,
      metalness: 0.05,
    });
    this.materials.push(sidewalkMat);

    const buildingMats = this.textures.buildingSets.map((set) => {
      const m = new THREE.MeshStandardMaterial({
        map: set.map,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: set.emissiveMap,
        emissiveIntensity: 1.0,
        roughnessMap: set.roughnessMap,
        roughness: 0.55,
        metalness: 0.35,
        envMapIntensity: 1.2,
      });
      this.materials.push(m);
      this.nightEmissiveMats.push(m);
      return m;
    });

    const neonMats = this.textures.neonSigns.map((tex) => {
      const m = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: tex,
        emissiveIntensity: 1.25,
        roughness: 0.3,
      });
      this.materials.push(m);
      this.nightEmissiveMats.push(m);
      return m;
    });

    const architecture = new CityArchitecture({
      root: this.root, geometries: this.geometries, materials: this.materials,
      emissives: this.nightEmissiveMats,
    }, buildingMats, neonMats, isGinza);
    architecture.carriageway(centers, roadWidth);
    const serviceKit = this.serviceKit = new CityServiceKit(this.root);
    const cityKit = this.cityKit = new CityKit(this.root, isGinza);

    const lampPositions: { x: number; z: number; rotY: number }[] = [];
    const treePositions: THREE.Vector3[] = [];
    const vendingPositions: { x: number; z: number; rotY: number }[] = [];

    let seed = isGinza ? 73219 : 42197;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let ix = 0; ix < centers.length - 1; ix++) {
      for (let iz = 0; iz < centers.length - 1; iz++) {
        let minX = centers[ix] + roadWidth * 0.5;
        let maxX = centers[ix + 1] - roadWidth * 0.5;
        let minZ = centers[iz] + roadWidth * 0.5;
        let maxZ = centers[iz + 1] - roadWidth * 0.5;

        if (centers[ix] === 0 && (centers[iz] === 0 || centers[iz + 1] === 0)) minX = plazaHalf;
        if (centers[ix + 1] === 0 && (centers[iz] === 0 || centers[iz + 1] === 0)) maxX = -plazaHalf;
        if (centers[iz] === 0 && (centers[ix] === 0 || centers[ix + 1] === 0)) minZ = plazaHalf;
        if (centers[iz + 1] === 0 && (centers[ix] === 0 || centers[ix + 1] === 0)) maxZ = -plazaHalf;

        const bw = maxX - minX;
        const bd = maxZ - minZ;
        const cx = (minX + maxX) * 0.5;
        const cz = (minZ + maxZ) * 0.5;

        const plinthGeo = new THREE.BoxGeometry(bw, 0.34, bd);
        this.geometries.push(plinthGeo);
        const plinth = new THREE.Mesh(plinthGeo, sidewalkMat);
        plinth.position.set(cx, 0.17, cz);
        plinth.receiveShadow = true;
        this.root.add(plinth);

        this.colliders.push({ minX, maxX, minZ, maxZ, height: 12 });

        lampPositions.push({ x: minX + 1.6, z: minZ + 14, rotY: -Math.PI / 2 });
        lampPositions.push({ x: maxX - 1.6, z: maxZ - 14, rotY: Math.PI / 2 });
        lampPositions.push({ x: minX + 14, z: maxZ - 1.6, rotY: 0 });
        lampPositions.push({ x: maxX - 14, z: minZ + 1.6, rotY: Math.PI });
        lampPositions.push({ x: cx, z: minZ + 1.6, rotY: Math.PI });
        lampPositions.push({ x: cx, z: maxZ - 1.6, rotY: 0 });

        if (rand() < 0.72) {
          treePositions.push(new THREE.Vector3(minX + 3.2, 0.34, minZ + 3.2));
          treePositions.push(new THREE.Vector3(maxX - 3.2, 0.34, maxZ - 3.2));
        }
        if (rand() < 0.6) {
          vendingPositions.push({ x: cx - 10, z: minZ + 2.4, rotY: Math.PI });
        }

        architecture.block(minX, maxX, minZ, maxZ);
        serviceKit.block(minX, maxX, minZ, maxZ, isGinza);
        cityKit.block(minX, maxX, minZ, maxZ);
      }
    }
    architecture.flush();
    serviceKit.load();
    void cityKit.load();
    void addCityDetails(this.root, isGinza);

    this.buildCityPerimeterAndSkyline(cityHalfExtent, buildingMats);
    this.buildCityGantrySigns();
    this.buildCityStreetLamps(lampPositions);
    const { eligible, retained, poses } = detailedStreetTrees(treePositions, isGinza);
    this.buildCityTrees(retained);
    if (eligible.length) {
      const fallback = new THREE.Group();
      this.root.add(fallback);
      this.buildCityTrees(eligible,fallback);
      this.detailedTrees = new StageAssetKit(this.root, 'city-trees.glb', 'Blender / Varied street trees');
      void this.detailedTrees.populate(poses).then((registered) => {
        if (registered) fallback.visible = false;
      });
    }
    this.buildCityVending(vendingPositions);
    this.buildCityTrafficLights(centers);

  }

  private buildCentralMonument(radius: number): void {
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.4, metalness: 0.3 });
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x101824,
      emissive: new THREE.Color(0x00d9ff),
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });
    const spireMat = new THREE.MeshPhysicalMaterial({
      color: 0x8ea8c8,
      metalness: 0.9,
      roughness: 0.14,
      clearcoat: 1.0,
    });
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xff477e),
      emissiveIntensity: 2.0,
      roughness: 0.1,
    });
    this.materials.push(baseMat, ringMat, spireMat, orbMat);
    this.nightEmissiveMats.push(ringMat, orbMat);

    const baseGeo = new THREE.CylinderGeometry(radius, radius + 0.4, 0.9, 32);
    const torusGeo = new THREE.TorusGeometry(radius - 0.5, 0.18, 12, 48);
    const finGeo = new THREE.BoxGeometry(1.1, 24, 3.2);
    const orbGeo = new THREE.OctahedronGeometry(2.2, 1);
    this.geometries.push(baseGeo, torusGeo, finGeo, orbGeo);

    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.45;
    base.receiveShadow = true;
    const neonRing = new THREE.Mesh(torusGeo, ringMat);
    neonRing.rotation.x = Math.PI / 2;
    neonRing.position.y = 0.92;
    this.root.add(base, neonRing);

    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const fin = new THREE.Mesh(finGeo, spireMat);
      fin.position.set(Math.cos(a) * 2.2, 12.5, Math.sin(a) * 2.2);
      fin.rotation.y = -a;
      fin.rotation.z = 0.08;
      fin.castShadow = true;
      this.root.add(fin);
    }

    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.position.y = 14;
    this.root.add(orb);
  }

  private buildCityPerimeterAndSkyline(extent: number, buildingMats: THREE.MeshStandardMaterial[]): void {
    const railMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, metalness: 0.7, roughness: 0.35 });
    this.materials.push(railMat);
    const railLength = extent * 2;
    const sides = [
      { x: 0, z: -extent, w: railLength, d: 2 },
      { x: 0, z: extent, w: railLength, d: 2 },
      { x: -extent, z: 0, w: 2, d: railLength },
      { x: extent, z: 0, w: 2, d: railLength },
    ];
    for (const s of sides) {
      const g = new THREE.BoxGeometry(s.w, 1.15, s.d);
      this.geometries.push(g);
      const rail = new THREE.Mesh(g, railMat);
      rail.position.set(s.x, 0.58, s.z);
      this.root.add(rail);
      this.colliders.push({
        minX: s.x - s.w * 0.5,
        maxX: s.x + s.w * 0.5,
        minZ: s.z - s.d * 0.5,
        maxZ: s.z + s.d * 0.5,
        height: 4,
      });
    }

    // Outer distant skyline towers (north/east/west; south stays open over Tokyo Bay water!)
    let s = 9137;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 36; i++) {
      const side = i % 3; // 0: north, 1: west, 2: east
      const along = -extent - 40 + rnd() * (extent * 2 + 80);
      const out = extent + 40 + rnd() * 90;
      const x = side === 0 ? along : side === 1 ? -out : out;
      const z = side === 0 ? -out : along;
      const w = 24 + rnd() * 34;
      const d = 24 + rnd() * 34;
      const h = 45 + rnd() * 130;
      const g = new THREE.BoxGeometry(w, h, d);
      this.geometries.push(g);
      const tower = new THREE.Mesh(g, buildingMats[i % buildingMats.length]);
      tower.position.set(x, h * 0.5, z);
      this.root.add(tower);
    }
  }

  private buildCityGantrySigns(): void {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x5c6678, metalness: 0.75, roughness: 0.35 });
    const signMat = new THREE.MeshStandardMaterial({
      map: this.textures.gantrySign,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: this.textures.gantrySign,
      emissiveIntensity: 0.75,
      roughness: 0.35,
    });
    this.materials.push(steelMat, signMat);
    this.nightEmissiveMats.push(signMat);

    const postGeo = new THREE.CylinderGeometry(0.28, 0.32, 8.2, 8);
    const beamGeo = new THREE.BoxGeometry(25.6, 0.45, 0.45);
    const boardGeo = new THREE.PlaneGeometry(11.5, 2.8);
    this.geometries.push(postGeo, beamGeo, boardGeo);

    const spots = [
      { x: 0, z: -68, rotY: 0 },
      { x: 0, z: 204, rotY: 0 },
      { x: -204, z: 0, rotY: Math.PI / 2 },
      { x: 204, z: 0, rotY: Math.PI / 2 },
    ];
    for (const sp of spots) {
      const g = new THREE.Group();
      const postL = new THREE.Mesh(postGeo, steelMat);
      postL.position.set(-12.5, 4.1, 0);
      const postR = new THREE.Mesh(postGeo, steelMat);
      postR.position.set(12.5, 4.1, 0);
      const beam = new THREE.Mesh(beamGeo, steelMat);
      beam.position.set(0, 7.9, 0);
      const bf = new THREE.Mesh(boardGeo, signMat);
      bf.position.set(0, 7.6, 0.35);
      const bb = new THREE.Mesh(boardGeo, signMat);
      bb.position.set(0, 7.6, -0.35);
      bb.rotation.y = Math.PI;
      g.add(postL, postR, beam, bf, bb);
      g.position.set(sp.x, 0, sp.z);
      g.rotation.y = sp.rotY;
      this.root.add(g);
    }
  }

  private buildCityStreetLamps(positions: { x: number; z: number; rotY: number }[]): void {
    const count = positions.length;
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4250, metalness: 0.7, roughness: 0.38 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff0d6,
      emissive: new THREE.Color(0xffc878),
      emissiveIntensity: 1.9,
    });
    const poolMat = createLampPoolMaterial();
    this.extraUpdaters.push((_elapsed, night) => {
      // No sunlit disks at noon; increase the spill on wet, dark roads.
      poolMat.opacity = .16 * THREE.MathUtils.smoothstep(night, .15, 1.28);
    });
    this.materials.push(poleMat, bulbMat, poolMat);
    this.nightEmissiveMats.push(bulbMat);

    const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 7.6, 6);
    const armGeo = new THREE.BoxGeometry(0.14, 0.14, 2.2);
    const bulbGeo = new THREE.BoxGeometry(0.45, 0.14, 0.9);
    const poolGeo = new THREE.PlaneGeometry(15, 12);
    poolGeo.rotateX(-Math.PI / 2);
    this.geometries.push(poleGeo, armGeo, bulbGeo, poolGeo);

    const poles = new THREE.InstancedMesh(poleGeo, poleMat, count);
    const arms = new THREE.InstancedMesh(armGeo, poleMat, count);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, count);
    const pools = new THREE.InstancedMesh(poolGeo, poolMat, count);
    const d = new THREE.Object3D();

    positions.forEach((p, idx) => {
      const fx = Math.sin(p.rotY);
      const fz = Math.cos(p.rotY);
      d.position.set(p.x, 3.8, p.z);
      d.rotation.set(0, p.rotY, 0);
      d.updateMatrix();
      poles.setMatrixAt(idx, d.matrix);
      d.position.set(p.x + fx * 1.0, 7.5, p.z + fz * 1.0);
      d.updateMatrix();
      arms.setMatrixAt(idx, d.matrix);
      d.position.set(p.x + fx * 1.9, 7.36, p.z + fz * 1.9);
      d.updateMatrix();
      bulbs.setMatrixAt(idx, d.matrix);
      d.position.set(p.x + fx * 4.1, 0.04, p.z + fz * 4.1);
      d.updateMatrix();
      pools.setMatrixAt(idx, d.matrix);
    });
    this.root.add(poles, arms, bulbs, pools);
  }

  private buildCityTrees(positions: THREE.Vector3[], parent = this.root): void {
    if (!positions.length) return;
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x264833, roughness: 0.82 });
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.24, 2.8, 6);
    const crownGeo = new THREE.DodecahedronGeometry(1.75, 1);
    this.geometries.push(trunkGeo, crownGeo);
    this.materials.push(trunkMat, leafMat);

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
    const crowns = new THREE.InstancedMesh(crownGeo, leafMat, positions.length);
    crowns.castShadow = true;
    const d = new THREE.Object3D();
    positions.forEach((p, i) => {
      d.position.set(p.x, p.y + 1.4, p.z);
      d.updateMatrix();
      trunks.setMatrixAt(i, d.matrix);
      d.position.set(p.x, p.y + 3.6, p.z);
      d.updateMatrix();
      crowns.setMatrixAt(i, d.matrix);
    });
    parent.add(trunks, crowns);
  }

  private buildCityVending(positions: { x: number; z: number; rotY: number }[]): void {
    if (positions.length === 0) return;
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd9e1ec, roughness: 0.35, metalness: 0.25 });
    const frontMat = new THREE.MeshStandardMaterial({
      color: 0xe6f8ff,
      emissive: new THREE.Color(0x55d8ff),
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const bodyGeo = new THREE.BoxGeometry(1.15, 1.9, 0.78);
    const frontGeo = new THREE.PlaneGeometry(0.95, 1.25);
    this.geometries.push(bodyGeo, frontGeo);
    this.materials.push(bodyMat, frontMat);
    this.nightEmissiveMats.push(frontMat);

    const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, positions.length);
    const fronts = new THREE.InstancedMesh(frontGeo, frontMat, positions.length);
    const d = new THREE.Object3D();
    positions.forEach((p, i) => {
      d.position.set(p.x, 1.29, p.z);
      d.rotation.set(0, p.rotY, 0);
      d.updateMatrix();
      bodies.setMatrixAt(i, d.matrix);
      d.position.set(p.x + Math.sin(p.rotY) * 0.4, 1.42, p.z + Math.cos(p.rotY) * 0.4);
      d.updateMatrix();
      fronts.setMatrixAt(i, d.matrix);
    });
    this.root.add(bodies, fronts);
  }

  private buildCityTrafficLights(centers: number[]): void {
    const intersections: { x: number; z: number }[] = [];
    for (const rx of centers) {
      for (const rz of centers) {
        if (rx === 0 && rz === 0) continue;
        if (Math.abs(rx) > 300 || Math.abs(rz) > 300) continue;
        intersections.push({ x: rx, z: rz });
      }
    }
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x333a47, metalness: 0.65, roughness: 0.4 });
    const nsG = new THREE.MeshBasicMaterial({ color: 0x18ff92 });
    const nsR = new THREE.MeshBasicMaterial({ color: 0x22080a });
    const ewG = new THREE.MeshBasicMaterial({ color: 0x082216 });
    const ewR = new THREE.MeshBasicMaterial({ color: 0xff2844 });
    const nsY = new THREE.MeshBasicMaterial({ color: 0x201208 });
    const ewY = new THREE.MeshBasicMaterial({ color: 0x201208 });
    const pGeo = new THREE.CylinderGeometry(0.12, 0.14, 5.8, 6);
    const bGeo = new THREE.BoxGeometry(1.6, 0.5, 0.4);
    const lGeo = new THREE.SphereGeometry(0.18, 6, 6);
    this.geometries.push(pGeo, bGeo, lGeo);
    this.materials.push(poleMat, nsG, nsR, ewG, ewR, nsY, ewY);

    const poles = new THREE.InstancedMesh(pGeo, poleMat, intersections.length * 2);
    const boxes = new THREE.InstancedMesh(bGeo, poleMat, intersections.length * 2);
    const nsLamps = new THREE.InstancedMesh(lGeo, nsG, intersections.length);
    const nsRedLamps = new THREE.InstancedMesh(lGeo, nsR, intersections.length);
    const ewLamps = new THREE.InstancedMesh(lGeo, ewG, intersections.length);
    const ewRedLamps = new THREE.InstancedMesh(lGeo, ewR, intersections.length);
    const nsAmberLamps = new THREE.InstancedMesh(lGeo, nsY, intersections.length);
    const ewAmberLamps = new THREE.InstancedMesh(lGeo, ewY, intersections.length);
    const assets: StageAssetPose[] = [];
    const d = new THREE.Object3D();

    intersections.forEach((pt, idx) => {
      assets.push(
        { part: 'signal_mast', x: pt.x + 13.5, y: .34, z: pt.z + 13.5, yaw: 0 },
        { part: 'signal_head', x: pt.x + 12.2, y: 5.5, z: pt.z + 13.5, yaw: 0 },
        { part: 'signal_mast', x: pt.x - 13.5, y: .34, z: pt.z - 13.5, yaw: Math.PI / 2 },
        { part: 'signal_head', x: pt.x - 13.5, y: 5.5, z: pt.z - 12.2, yaw: -Math.PI / 2 },
      );
      d.position.set(pt.x + 13.5, 2.9, pt.z + 13.5);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      poles.setMatrixAt(idx * 2, d.matrix);
      d.position.set(pt.x + 12.2, 5.5, pt.z + 13.5);
      d.updateMatrix();
      boxes.setMatrixAt(idx * 2, d.matrix);
      d.position.set(pt.x + 11.7, 5.5, pt.z + 13.25);
      d.updateMatrix();
      nsLamps.setMatrixAt(idx, d.matrix);
      d.position.set(pt.x + 12.2, 5.5, pt.z + 13.25);
      d.updateMatrix();
      nsAmberLamps.setMatrixAt(idx, d.matrix);
      d.position.set(pt.x + 12.7, 5.5, pt.z + 13.25);
      d.updateMatrix();
      nsRedLamps.setMatrixAt(idx, d.matrix);

      d.position.set(pt.x - 13.5, 2.9, pt.z - 13.5);
      d.rotation.set(0, Math.PI / 2, 0);
      d.updateMatrix();
      poles.setMatrixAt(idx * 2 + 1, d.matrix);
      d.position.set(pt.x - 13.5, 5.5, pt.z - 12.2);
      d.updateMatrix();
      boxes.setMatrixAt(idx * 2 + 1, d.matrix);
      d.position.set(pt.x - 13.25, 5.5, pt.z - 11.7);
      d.updateMatrix();
      ewLamps.setMatrixAt(idx, d.matrix);
      d.position.set(pt.x - 13.25, 5.5, pt.z - 12.2);
      d.updateMatrix();
      ewAmberLamps.setMatrixAt(idx, d.matrix);
      d.position.set(pt.x - 13.25, 5.5, pt.z - 12.7);
      d.updateMatrix();
      ewRedLamps.setMatrixAt(idx, d.matrix);
    });
    this.root.add(poles, boxes, nsLamps, nsRedLamps, ewLamps, ewRedLamps, nsAmberLamps, ewAmberLamps);
    this.detailedSignals = new StageAssetKit(this.root, 'city-signals.glb', 'Blender / Three-aspect signals');
    void this.detailedSignals.populate(assets).then(ok => {
      if (ok) poles.visible = boxes.visible = false;
    });

    this.trafficLightsUpdater = (elapsed: number) => {
      const cycle = elapsed % 14;
      nsY.color.setHex(cycle >= 6 && cycle < 7.5 ? 0xffc422 : 0x201208);
      ewY.color.setHex(cycle >= 12.5 ? 0xffc422 : 0x201208);
      if (cycle < 6) {
        nsG.color.setHex(0x18ff92); nsR.color.setHex(0x22080a);
        ewG.color.setHex(0x082216); ewR.color.setHex(0xff2844);
      } else if (cycle < 7.5) {
        nsG.color.setHex(0x082216); nsR.color.setHex(0x22080a);
        ewG.color.setHex(0x082216); ewR.color.setHex(0xff2844);
      } else if (cycle < 12.5) {
        nsG.color.setHex(0x082216); nsR.color.setHex(0xff2844);
        ewG.color.setHex(0x18ff92); ewR.color.setHex(0x22080a);
      } else {
        nsG.color.setHex(0x082216); nsR.color.setHex(0xff2844);
        ewG.color.setHex(0x082216); ewR.color.setHex(0x22080a);
      }
    };
  }

  // =========================================================================
  // STAGE 2: HAKONE ALPINE TOUGE (MOUNTAIN PASS + SUSPENSION BRIDGE + LAKE ASHI)
  // =========================================================================
  private addScenic(stage: ScenicStage, samples: SplineSample[], width: number, start: number): void {
    const ground = (x: number, z: number) => this.getMeshHeightAt(x, z);
    const legacyPoses = inspectableScenicPlacements(stage, samples, width, start, ground);
    void this.scenicKit?.populate(legacyPoses);
    if (stage === 'wangan' || stage === 'stunt') {
      this.harborKit = new HarborKit(this.root);
      void this.harborKit.populate(harborPlacements(stage, samples, width, start));
      this.portKit = new StageAssetKit(this.root, 'port-kit.glb', 'Blender / Bay port and Odaiba');
      void this.portKit.populate(portPlacements(stage, samples));
    }
    if (stage === 'hakone' || stage === 'fuji') {
      this.mountainKit = new StageAssetKit(this.root, 'mountain-kit.glb', 'Blender / mountain equipment');
      const mountain = mountainPlacements(stage, samples, width, start, ground);
      void this.mountainKit.populate(mountain);
      this.alpineKit = new StageAssetKit(this.root, 'alpine-kit.glb', 'Blender / Alpine terrain and shrine');
      const shore = lakesidePlacements(stage, samples, ground);
      void this.alpineKit.populate(alpinePlacements(stage, samples, width, start, ground, [...legacyPoses, ...mountain, ...shore]));
      this.addLakeKit(shore);
    }
  }

  private addLakeKit(poses: StageAssetPose[], fallback?: THREE.Object3D): void {
    const kit = new StageAssetKit(this.root, 'lakeside-kit.glb', 'Blender / Lakeside and bridge');
    this.stageDisposals.push(() => kit.dispose());
    void kit.populate(poses).then(ok => { if (ok && fallback) fallback.visible = false; });
  }

  private buildHakoneStage(): void {
    const controlPoints = [
      new THREE.Vector3(-420, 14, 340),
      new THREE.Vector3(-120, 16, 420),   // Fast straight along Lake Ashi overlook
      new THREE.Vector3(240, 26, 390),
      new THREE.Vector3(560, 48, 220),    // Sweeping climb
      new THREE.Vector3(640, 68, -60),
      new THREE.Vector3(410, 82, -240),   // Hairpin 1 near summit
      new THREE.Vector3(580, 74, -480),   // Hairpin 2 switchback
      new THREE.Vector3(280, 66, -640),
      new THREE.Vector3(-80, 56, -540),   // Canyon Suspension Bridge span
      new THREE.Vector3(-440, 46, -590),
      new THREE.Vector3(-680, 36, -340),
      new THREE.Vector3(-560, 28, -90),   // Technical S-bends
      new THREE.Vector3(-700, 22, 130),
    ];

    const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
    const samples = this.sampleClosedCurve(curve, 520, (t) => t > 0.61 && t < 0.71);
    this.bridgeSamples = samples.filter((s) => s.isBridge);
    this.bridgeWidth = 17;

    // Set spawn along fast opening straight heading East toward mountain climb
    this.spawn.x = samples[10].x;
    this.spawn.z = samples[10].z;
    this.spawn.heading = Math.atan2(samples[10].tx, samples[10].tz);

    // Export road polyline for traffic & minimap
    this.roadSegments.push({
      id: 'hakone-loop',
      points: samples.map((s) => ({ x: s.x, z: s.z })),
      width: 16,
      category: '山岳スカイライン',
      isMajor: true,
      length: curve.getLength(),
    });

    // Build road-carved sculpted mountain heightfield
    const naturalHakoneY = (x: number, z: number): number => {
      // Lake Ashi basin at south-west
      const lakeDist = Math.hypot(x + 280, z - 660);
      if (lakeDist < 260) {
        return THREE.MathUtils.lerp(-6.0, 12.0, THREE.MathUtils.smoothstep(lakeDist, 140, 260));
      }
      // Canyon gorge beneath bridge around (-160, -560)
      const gorgeDist = Math.hypot(x + 80, z + 540);
      const gorgeDip = gorgeDist < 140 ? -38 * (1 - THREE.MathUtils.smoothstep(gorgeDist, 40, 140)) : 0;

      // Multi-octave volcanic alpine peaks
      const baseHills =
        Math.sin(x * 0.0042) * Math.cos(z * 0.0038) * 58 +
        Math.sin(x * 0.0095 + 1.2) * Math.sin(z * 0.0082 - 0.7) * 32 +
        Math.cos((x + z) * 0.018) * 12 +
        Math.sin((x - z) * 0.032) * 4.5;

      // Towering outer mountain amphitheater peaks
      const radial = Math.hypot(x, z);
      const rimPeak = radial > 760 ? ((radial - 760) / 360) * 145 : 0;
      const summitPeak = Math.exp(-((x - 160) ** 2 + (z + 180) ** 2) / (320 * 320)) * 135;

      return 34 + baseHills + rimPeak + summitPeak + gorgeDip;
    };

    this.buildCarvedTerrainMesh(
      samples,
      16,
      naturalHakoneY,
      (x, z, y, slopeNy, distToRoad) => {
        if (y < 2.2) return [0.16, 0.25, 0.27]; // lakebed
        if (distToRoad < 12) return [0.27, 0.30, 0.33]; // roadside gravel shoulder
        if (slopeNy < 0.78) return [0.35, 0.37, 0.42]; // volcanic cliff rock
        // Rich layered alpine cedar/moss + autumn ridge highlights
        const autumn = Math.max(0, Math.sin(x * 0.011 + z * 0.009)) * THREE.MathUtils.smoothstep(y, 55, 130);
        const r = THREE.MathUtils.lerp(0.14, 0.56, autumn);
        const g = THREE.MathUtils.lerp(0.36 + (y % 9) * 0.005, 0.32, autumn);
        const b = THREE.MathUtils.lerp(0.16, 0.12, autumn);
        return [r, g, b];
      }
    );

    // Lake Ashi water surface
    this.waterSurface = new WaterSurface(this.scene, 2.0, 'lake');

    // Crisp 16m Mountain Asphalt + Red-White Apex Kerbs + Continuous Guardrails
    this.buildSplineHighway(samples, 16, true, true);
    this.buildHakoneBridge(this.bridgeSamples, 16);
    this.buildHakoneForestAndArches(samples);
    this.addScenic('hakone', samples, 16, 10);
  }

  // =========================================================================
  // STAGE 3: SHONAN OCEAN COAST (R134 + ENOSHIMA ISLAND CAUSEWAY + PALM AVENUE)
  // =========================================================================
  private buildShonanStage(): void {
    const controlPoints = [
      new THREE.Vector3(-820, 2.6, 20),   // West oceanfront straight (built for 500+ km/h!)
      new THREE.Vector3(-250, 2.6, 12),
      new THREE.Vector3(340, 2.6, 20),
      new THREE.Vector3(740, 4.2, 110),   // Sweeping curve onto Enoshima Island Causeway
      new THREE.Vector3(820, 7.5, 360),   // Island loop
      new THREE.Vector3(560, 7.5, 480),
      new THREE.Vector3(340, 4.5, 290),   // Causeway bridge back toward coast
      new THREE.Vector3(80, 12.0, -240),  // Climb into Kamakura green coastal hills
      new THREE.Vector3(-340, 32.0, -440),
      new THREE.Vector3(-760, 18.0, -300),
    ];

    const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
    const samples = this.sampleClosedCurve(
      curve,
      540,
      (t) => (t > 0.30 && t < 0.38) || (t > 0.54 && t < 0.62)
    );
    this.bridgeSamples = samples.filter((s) => s.isBridge);
    this.bridgeWidth = 19;

    // Spawn on the long fast R134 oceanfront straight heading East
    this.spawn.x = samples[25].x;
    this.spawn.z = samples[25].z;
    this.spawn.heading = Math.atan2(samples[25].tx, samples[25].tz);

    this.roadSegments.push({
      id: 'shonan-r134',
      points: samples.map((s) => ({ x: s.x, z: s.z })),
      width: 18,
      category: '海岸国道R134',
      isMajor: true,
      length: curve.getLength(),
    });

    const naturalShonanY = (x: number, z: number): number => {
      // Sculpted Enoshima Island around (660, 410)
      const islandDist = Math.hypot((x - 660) * 0.9, (z - 410) * 1.15);
      if (islandDist < 230) {
        const islandProfile = Math.max(0, 1 - islandDist / 220);
        return -4.0 + islandProfile * 54 + Math.sin(x * 0.03) * Math.cos(z * 0.03) * 4;
      }

      // Coastline runs roughly along z ≈ 65m; south (z > 65) slopes into Sagami Bay
      const coastLineZ = 65 + Math.sin(x * 0.0045) * 32;
      if (z > coastLineZ - 12) {
        const seaDepth = THREE.MathUtils.smoothstep(z, coastLineZ - 12, coastLineZ + 115);
        return THREE.MathUtils.lerp(2.4, -6.5, seaDepth);
      }

      // Kamakura coastal hills inland (z < 0)
      const inlandDist = Math.max(0, coastLineZ - 35 - z);
      const hillBase = Math.min(82, inlandDist * 0.11);
      const undulations =
        Math.sin(x * 0.005) * Math.cos(z * 0.006) * 22 +
        Math.sin(x * 0.015 + z * 0.012) * 8;
      return 2.4 + hillBase + Math.max(0, undulations * Math.min(1, inlandDist / 160));
    };

    this.buildCarvedTerrainMesh(
      samples,
      18,
      naturalShonanY,
      (_x, _z, y, slopeNy, distToRoad) => {
        if (y < 0.45) return [0.14, 0.30, 0.38]; // sea floor
        if (y < 3.2 && distToRoad > 11) return [0.82, 0.72, 0.52]; // golden sandy beach
        if (distToRoad < 13) return [0.35, 0.36, 0.38]; // coastal roadside
        if (slopeNy < 0.80) return [0.40, 0.42, 0.45]; // coastal cliff
        return [0.18, 0.45, 0.22]; // lush Kamakura / Enoshima green hills
      }
    );

    // Animated Sagami Bay Ocean
    this.waterSurface = new WaterSurface(this.scene, 0.5, 'ocean');

    // Crisp 18m R134 Highway + Kerbs + Seawall Guardrails + Causeway Bridges + Enoshima Lighthouse + Palms + Sailboats
    this.buildSplineHighway(samples, 18, true, true);
    this.buildCausewayPiers(this.bridgeSamples, 18);
    this.buildShonanScenery(samples);
    this.addScenic('shonan', samples, 18, 25);
    this.shonanKit = new StageAssetKit(this.root, 'shonan-coast.glb', 'Blender / Shonan coast');
    void this.shonanKit.populate(shonanPlacements(samples, 18, 25, (x, z) => this.getMeshHeightAt(x, z)));
    this.marinaKit = new StageAssetKit(this.root, 'shonan-marina.glb', 'Blender / Shonan marina');
    void this.marinaKit.populate(shonanMarinaPlacements(samples,18,(x,z)=>this.getMeshHeightAt(x,z)));
  }

  // =========================================================================
  // SHARED SPLINE, TERRAIN CARVING, HIGHWAY & SCENERY HELPERS
  // =========================================================================
  private sampleClosedCurve(
    curve: THREE.CatmullRomCurve3,
    count: number,
    bridgePredicate: (t: number) => boolean
  ): SplineSample[] {
    const out: SplineSample[] = [];
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const flatLen = Math.max(0.001, Math.hypot(tan.x, tan.z));
      out.push({
        x: p.x,
        y: p.y,
        z: p.z,
        tx: tan.x / flatLen,
        tz: tan.z / flatLen,
        isBridge: bridgePredicate(t),
      });
    }
    return out;
  }

  private buildCarvedTerrainMesh(
    roadSamples: SplineSample[],
    roadWidth: number,
    naturalHeightFn: (x: number, z: number) => number,
    colorFn: (x: number, z: number, y: number, slopeNy: number, distToRoad: number) => [number, number, number]
  ): void {
    const size = this.gridSize;
    const segs = this.gridSegs;
    const stride = segs + 1;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const distCache = new Float32Array(pos.count);
    const roadClearHalf = roadWidth * 0.5 + 3.0;
    const blendOuter = roadClearHalf + 24.0;

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);

      // Find nearest non-bridge road sample
      let minD2 = Infinity;
      let nearestY = 0;
      for (let s = 0; s < roadSamples.length; s++) {
        const rs = roadSamples[s];
        if (rs.isBridge) continue;
        const dx = vx - rs.x;
        const dz = vz - rs.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < minD2) {
          minD2 = d2;
          nearestY = rs.y;
        }
      }

      const d = Math.sqrt(minD2);
      distCache[i] = d;
      const natY = naturalHeightFn(vx, vz);

      let finalY = natY;
      if (d < blendOuter) {
        const w = THREE.MathUtils.smoothstep(d, roadClearHalf, blendOuter);
        finalY = THREE.MathUtils.lerp(nearestY - 0.04, natY, w);
      }

      pos.setY(i, finalY);
      this.gridHeights[i] = finalY;
    }

    pos.needsUpdate = true;
    geo.computeVertexNormals();

    const norm = geo.attributes.normal as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const [r, g, b] = colorFn(
        pos.getX(i),
        pos.getZ(i),
        pos.getY(i),
        norm.getY(i),
        distCache[i]
      );
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.textures.terrainDetailMap,
      bumpMap: this.textures.terrainBumpMap,
      bumpScale: 0.14,
      roughness: 0.84,
      metalness: 0.04,
      envMapIntensity: 0.65,
    });

    this.geometries.push(geo);
    this.materials.push(mat);
    this.terrainMats.push(mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.root.add(mesh);

    // Ensure stride alignment is strictly consistent
    if (pos.count !== stride * stride) {
      console.warn('Terrain grid vertex count mismatch');
    }
  }

  private buildSplineHighway(
    samples: SplineSample[],
    roadWidth: number,
    withKerbs: boolean,
    withGuardrails: boolean
  ): void {
    const halfW = roadWidth * 0.5;
    const n = samples.length;

    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    let cumLen = 0;

    for (let i = 0; i <= n; i++) {
      const s = samples[i % n];
      const prev = samples[(i - 1 + n) % n];
      if (i > 0) {
        cumLen += Math.hypot(s.x - prev.x, s.z - prev.z);
      }
      const nx = -s.tz * halfW;
      const nz = s.tx * halfW;
      const y = s.y + 0.045;
      pos.push(s.x + nx, y, s.z + nz, s.x - nx, y, s.z - nz);
      const v = cumLen / 28;
      uvs.push(0, v, 1, v);

      if (i < n) {
        const b = i * 2;
        idx.push(b, b + 2, b + 1, b + 2, b + 3, b + 1);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(idx);
    roadGeo.computeVertexNormals();

    this.textures.road.map.repeat.set(1, 1);
    this.textures.road.roughnessMap.repeat.set(1, 1);
    this.textures.road.bumpMap.repeat.set(1, 1);

    const roadMat = new THREE.MeshStandardMaterial({
      color: 0xc2ccd9,
      map: this.textures.road.map,
      roughnessMap: this.textures.road.roughnessMap,
      bumpMap: this.textures.road.bumpMap,
      bumpScale: 0.018,
      roughness: 0.52,
      metalness: 0.12,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    this.geometries.push(roadGeo);
    this.materials.push(roadMat);
    this.roadMats.push(roadMat);

    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.root.add(roadMesh);

    // Red-and-white racing apex kerbs along both highway edges
    if (withKerbs) {
      const kerbMat = new THREE.MeshStandardMaterial({
        map: this.textures.kerbMap,
        roughness: 0.55,
      });
      this.materials.push(kerbMat);

      for (const side of [1, -1]) {
        const kPos: number[] = [];
        const kUvs: number[] = [];
        const kIdx: number[] = [];
        let kLen = 0;
        for (let i = 0; i <= n; i++) {
          const s = samples[i % n];
          const prev = samples[(i - 1 + n) % n];
          if (i > 0) kLen += Math.hypot(s.x - prev.x, s.z - prev.z);

          const innerOff = (halfW - 0.1) * side;
          const outerOff = (halfW + 1.05) * side;
          const nx = -s.tz;
          const nz = s.tx;
          const y = s.y + 0.06;

          kPos.push(s.x + nx * innerOff, y, s.z + nz * innerOff);
          kPos.push(s.x + nx * outerOff, y + 0.04, s.z + nz * outerOff);
          const v = kLen / 7.5;
          kUvs.push(0, v, 1, v);
          if (i < n) {
            const b = i * 2;
            if (side === 1) {
              kIdx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
            } else {
              kIdx.push(b, b + 2, b + 1, b + 2, b + 3, b + 1);
            }
          }
        }
        const kGeo = new THREE.BufferGeometry();
        kGeo.setAttribute('position', new THREE.Float32BufferAttribute(kPos, 3));
        kGeo.setAttribute('uv', new THREE.Float32BufferAttribute(kUvs, 2));
        kGeo.setIndex(kIdx);
        kGeo.computeVertexNormals();
        this.geometries.push(kGeo);
        const kMesh = new THREE.Mesh(kGeo, kerbMat);
        kMesh.receiveShadow = true;
        this.root.add(kMesh);
      }
    }

    // Continuous 3D Guardrail Beams + Orange-capped Posts + Streetlamps
    if (withGuardrails) {
      const railMat = new THREE.MeshStandardMaterial({ color: 0xb0bac6, metalness: 0.72, roughness: 0.34 });
      const postMat = new THREE.MeshStandardMaterial({ color: 0x626b78, metalness: 0.65, roughness: 0.42 });
      const capMat = new THREE.MeshStandardMaterial({
        color: 0xff8c1a,
        emissive: new THREE.Color(0xff6a00),
        emissiveIntensity: 0.75,
      });
      this.materials.push(railMat, postMat, capMat);
      this.nightEmissiveMats.push(capMat);

      // Guardrail ribbons along both shoulders
      for (const side of [1, -1]) {
        const rPos: number[] = [];
        const rIdx: number[] = [];
        const offset = (halfW + 1.15) * side;
        for (let i = 0; i <= n; i++) {
          const s = samples[i % n];
          const nx = -s.tz * offset;
          const nz = s.tx * offset;
          rPos.push(s.x + nx, s.y + 0.48, s.z + nz, s.x + nx, s.y + 0.82, s.z + nz);
          if (i < n) {
            const b = i * 2;
            rIdx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
          }
        }
        const rGeo = new THREE.BufferGeometry();
        rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
        rGeo.setIndex(rIdx);
        rGeo.computeVertexNormals();
        // DoubleSide so guardrail visible from inside and outside
        const dblMat = railMat.clone();
        dblMat.side = THREE.DoubleSide;
        this.geometries.push(rGeo);
        this.materials.push(dblMat);
        this.root.add(new THREE.Mesh(rGeo, dblMat));
      }

      // Instanced posts every ~2 samples (~20m)
      const postPositions: Array<{ x: number; y: number; z: number }> = [];
      for (let i = 0; i < n; i += 2) {
        const s = samples[i];
        const nx = -s.tz * (halfW + 1.2);
        const nz = s.tx * (halfW + 1.2);
        postPositions.push({ x: s.x + nx, y: s.y, z: s.z + nz });
        postPositions.push({ x: s.x - nx, y: s.y, z: s.z - nz });
      }
      const pGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.9, 6);
      const cGeo = new THREE.BoxGeometry(0.18, 0.14, 0.18);
      this.geometries.push(pGeo, cGeo);
      const posts = new THREE.InstancedMesh(pGeo, postMat, postPositions.length);
      const caps = new THREE.InstancedMesh(cGeo, capMat, postPositions.length);
      const d = new THREE.Object3D();
      postPositions.forEach((p, idx) => {
        d.position.set(p.x, p.y + 0.45, p.z);
        d.rotation.set(0, 0, 0);
        d.scale.setScalar(1);
        d.updateMatrix();
        posts.setMatrixAt(idx, d.matrix);
        d.position.set(p.x, p.y + 0.92, p.z);
        d.updateMatrix();
        caps.setMatrixAt(idx, d.matrix);
      });
      this.root.add(posts, caps);
      if (this.stageId === 'hakone') this.addLakeKit(railPlacements(samples), posts);
    }
  }

  private buildHakoneBridge(bridgeSamples: SplineSample[], roadWidth: number): void {
    if (bridgeSamples.length < 4) return;
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: 0.7, metalness: 0.35 });
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.38, metalness: 0.45 });
    this.materials.push(deckMat, pylonMat);

    // Concrete deck soffit & piers
    const pierGeo = new THREE.BoxGeometry(3.2, 46, 3.2);
    this.geometries.push(pierGeo);
    for (let i = 4; i < bridgeSamples.length - 4; i += 10) {
      const s = bridgeSamples[i];
      const pier = new THREE.Mesh(pierGeo, deckMat);
      pier.position.set(s.x, s.y - 23, s.z);
      this.root.add(pier);
    }

    // The lightweight portal stays visible if the detailed model is unavailable.
    const fallback = new THREE.Group();
    this.root.add(fallback);
    // Two towering red suspension pylons
    const pylonIndices = [Math.floor(bridgeSamples.length * 0.25), Math.floor(bridgeSamples.length * 0.75)];
    const colGeo = new THREE.BoxGeometry(1.4, 38, 1.4);
    const barGeo = new THREE.BoxGeometry(roadWidth + 4, 1.4, 1.4);
    this.geometries.push(colGeo, barGeo);

    for (const pi of pylonIndices) {
      const s = bridgeSamples[pi];
      const nx = -s.tz * (roadWidth * 0.5 + 1.4);
      const nz = s.tx * (roadWidth * 0.5 + 1.4);
      const cL = new THREE.Mesh(colGeo, pylonMat);
      cL.position.set(s.x + nx, s.y + 18, s.z + nz);
      cL.castShadow = true;
      const cR = new THREE.Mesh(colGeo, pylonMat);
      cR.position.set(s.x - nx, s.y + 18, s.z - nz);
      cR.castShadow = true;
      const topBar = new THREE.Mesh(barGeo, pylonMat);
      topBar.position.set(s.x, s.y + 34, s.z);
      topBar.rotation.y = Math.atan2(s.tx, s.tz);
      fallback.add(cL, cR, topBar);
    }
    this.addLakeKit(suspensionPlacements(bridgeSamples), fallback);
  }

  private buildHakoneForestAndArches(roadSamples: SplineSample[]): void {
    // 850+ instanced alpine cedars & autumn maples outside road corridor
    const trees: Array<{ x: number; y: number; z: number; s: number; autumn: boolean }> = [];
    let seed = 88123;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let attempt = 0; attempt < 2600 && trees.length < 860; attempt++) {
      const x = (rand() - 0.5) * 1980;
      const z = (rand() - 0.5) * 1980;
      const y = this.getMeshHeightAt(x, z);
      if (y < 4.5) continue;
      if (x > -281 && x < -247 && z > 402 && z < 425) continue; // lakeside lay-by

      let minD2 = Infinity;
      for (let i = 0; i < roadSamples.length; i += 2) {
        const rs = roadSamples[i];
        const d2 = (x - rs.x) ** 2 + (z - rs.z) ** 2;
        if (d2 < minD2) minD2 = d2;
      }
      if (minD2 < 14 * 14) continue;

      trees.push({ x, y, z, s: 0.85 + rand() * 1.15, autumn: rand() < 0.16 });
    }

    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 4.4, 6);
    const cone1Geo = new THREE.ConeGeometry(2.9, 7.4, 7);
    const cone2Geo = new THREE.ConeGeometry(2.1, 6.2, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.92 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x1d4a2b, roughness: 0.84 });
    const autumnMat = new THREE.MeshStandardMaterial({ color: 0xc9521e, roughness: 0.82 });
    this.geometries.push(trunkGeo, cone1Geo, cone2Geo);
    this.materials.push(trunkMat, greenMat, autumnMat);

    const greenTrees = trees.filter((t) => !t.autumn);
    const autumnTrees = trees.filter((t) => t.autumn);
    const d = new THREE.Object3D();

    if (greenTrees.length > 0) {
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, greenTrees.length);
      const c1 = new THREE.InstancedMesh(cone1Geo, greenMat, greenTrees.length);
      const c2 = new THREE.InstancedMesh(cone2Geo, greenMat, greenTrees.length);
      c1.castShadow = true;
      greenTrees.forEach((p, idx) => {
        d.position.set(p.x, p.y + 2.1 * p.s, p.z);
        d.rotation.set(0, idx * 0.7, 0);
        d.scale.setScalar(p.s);
        d.updateMatrix();
        trunks.setMatrixAt(idx, d.matrix);
        d.position.set(p.x, p.y + 6.4 * p.s, p.z);
        d.updateMatrix();
        c1.setMatrixAt(idx, d.matrix);
        d.position.set(p.x, p.y + 9.6 * p.s, p.z);
        d.updateMatrix();
        c2.setMatrixAt(idx, d.matrix);
      });
      this.root.add(trunks, c1, c2);
    }

    if (autumnTrees.length > 0) {
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, autumnTrees.length);
      const c1 = new THREE.InstancedMesh(cone1Geo, autumnMat, autumnTrees.length);
      c1.castShadow = true;
      autumnTrees.forEach((p, idx) => {
        d.position.set(p.x, p.y + 2.1 * p.s, p.z);
        d.rotation.set(0, idx * 1.1, 0);
        d.scale.setScalar(p.s);
        d.updateMatrix();
        trunks.setMatrixAt(idx, d.matrix);
        d.position.set(p.x, p.y + 6.2 * p.s, p.z);
        d.updateMatrix();
        c1.setMatrixAt(idx, d.matrix);
      });
      this.root.add(trunks, c1);
    }
  }

  private buildCausewayPiers(bridgeSamples: SplineSample[], roadWidth: number): void {
    if (bridgeSamples.length < 4) return;
    const pierMat = new THREE.MeshStandardMaterial({ color: 0x707885, roughness: 0.75 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x454d58, roughness: 0.65 });
    const pierGeo = new THREE.CylinderGeometry(1.1, 1.3, 14, 10);
    const beamGeo = new THREE.BoxGeometry(roadWidth + 1.5, 0.9, 1.8);
    this.geometries.push(pierGeo, beamGeo);
    this.materials.push(pierMat, deckMat);

    for (let i = 2; i < bridgeSamples.length - 2; i += 6) {
      const s = bridgeSamples[i];
      const nx = -s.tz * (roadWidth * 0.35);
      const nz = s.tx * (roadWidth * 0.35);
      const pL = new THREE.Mesh(pierGeo, pierMat);
      pL.position.set(s.x + nx, s.y - 7, s.z + nz);
      const pR = new THREE.Mesh(pierGeo, pierMat);
      pR.position.set(s.x - nx, s.y - 7, s.z - nz);
      const cap = new THREE.Mesh(beamGeo, deckMat);
      cap.position.set(s.x, s.y - 0.5, s.z);
      cap.rotation.y = Math.atan2(s.tx, s.tz);
      this.root.add(pL, pR, cap);
    }
  }

  private buildShonanScenery(roadSamples: SplineSample[]): void {
    // 1. Enoshima Sea Candle Lighthouse on island summit (660, 410)
    const islandY = this.getMeshHeightAt(660, 410);
    const towerMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.3, metalness: 0.25 });
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x223045,
      emissive: new THREE.Color(0x5ce1e6),
      emissiveIntensity: 1.4,
    });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfff8d8 });
    const shaftGeo = new THREE.CylinderGeometry(2.2, 4.4, 52, 12);
    const obsGeo = new THREE.CylinderGeometry(6.5, 5.2, 4.5, 16);
    const topGeo = new THREE.SphereGeometry(2.2, 12, 12);
    this.geometries.push(shaftGeo, obsGeo, topGeo);
    this.materials.push(towerMat, deckMat, beaconMat);
    this.nightEmissiveMats.push(deckMat);

    const shaft = new THREE.Mesh(shaftGeo, towerMat);
    shaft.position.set(660, islandY + 25, 410);
    const obs = new THREE.Mesh(obsGeo, deckMat);
    obs.position.set(660, islandY + 46, 410);
    const top = new THREE.Mesh(topGeo, beaconMat);
    top.position.set(660, islandY + 53, 410);
    this.root.add(shaft, obs, top);

    // 2. Coastal Palm Tree Avenue along R134 & Beach
    const palms: Array<{ x: number; y: number; z: number; s: number; rotY: number }> = [];
    for (let i = 0; i < roadSamples.length; i += 3) {
      const rs = roadSamples[i];
      if (rs.isBridge) continue;
      const nx = -rs.tz * 14.5;
      const nz = rs.tx * 14.5;
      for (const side of [1, -1]) {
        const px = rs.x + nx * side;
        const pz = rs.z + nz * side;
        const py = this.getMeshHeightAt(px, pz);
        if (py < 0.9) continue;
        palms.push({ x: px, y: py, z: pz, s: 0.9 + ((i + side) % 4) * 0.1, rotY: i * 0.7 });
      }
    }

    if (palms.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 7.6, 7);
      const crownGeo = new THREE.ConeGeometry(2.6, 1.8, 7);
      const frondGeo = new THREE.BoxGeometry(5.0, 0.14, 0.75);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5344, roughness: 0.9 });
      const palmMat = new THREE.MeshStandardMaterial({ color: 0x2f8546, roughness: 0.7 });
      this.geometries.push(trunkGeo, crownGeo, frondGeo);
      this.materials.push(trunkMat, palmMat);

      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palms.length);
      const crowns = new THREE.InstancedMesh(crownGeo, palmMat, palms.length);
      const frondsA = new THREE.InstancedMesh(frondGeo, palmMat, palms.length);
      const frondsB = new THREE.InstancedMesh(frondGeo, palmMat, palms.length);
      trunks.castShadow = true;
      crowns.castShadow = true;

      const d = new THREE.Object3D();
      palms.forEach((p, idx) => {
        d.position.set(p.x, p.y + 3.7 * p.s, p.z);
        d.rotation.set(0.06, p.rotY, 0.04);
        d.scale.setScalar(p.s);
        d.updateMatrix();
        trunks.setMatrixAt(idx, d.matrix);
        d.position.set(p.x + Math.sin(p.rotY) * 0.25, p.y + 7.6 * p.s, p.z);
        d.rotation.set(0, p.rotY, 0);
        d.updateMatrix();
        crowns.setMatrixAt(idx, d.matrix);
        d.rotation.set(0.15, p.rotY + 0.3, 0.12);
        d.updateMatrix();
        frondsA.setMatrixAt(idx, d.matrix);
        d.rotation.set(-0.15, p.rotY + Math.PI / 2 + 0.3, -0.12);
        d.updateMatrix();
        frondsB.setMatrixAt(idx, d.matrix);
      });
      this.root.add(trunks, crowns, frondsA, frondsB);
    }

    // 3. Offshore Sailboats bobbing on Sagami Bay
    const hullGeo = new THREE.BoxGeometry(2.4, 0.9, 7.2);
    const mastGeo = new THREE.CylinderGeometry(0.08, 0.1, 8.2, 6);
    const sailGeo = new THREE.ConeGeometry(2.6, 6.8, 3);
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.35 });
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
    this.geometries.push(hullGeo, mastGeo, sailGeo);
    this.materials.push(hullMat, sailMat);

    for (let i = 0; i < 14; i++) {
      const x = -720 + i * 110;
      const z = 240 + ((i * 83) % 420);
      if (this.getMeshHeightAt(x, z) > 0.1) continue;
      const g = new THREE.Group();
      const hull = new THREE.Mesh(hullGeo, hullMat);
      hull.position.y = 0.25;
      const mast = new THREE.Mesh(mastGeo, hullMat);
      mast.position.set(0, 4.4, 0.3);
      const sail = new THREE.Mesh(sailGeo, sailMat);
      sail.position.set(0, 4.8, -0.4);
      sail.scale.set(0.18, 1, 1);
      g.add(hull, mast, sail);
      g.position.set(x, 0.5, z);
      g.rotation.y = (i * 0.85) % (Math.PI * 2);
      this.root.add(g);
      this.sailboats.push({ group: g, baseY: 0.5, phase: i * 1.2 });
    }
  }
}
