import * as THREE from 'three';
import { BoostPad, BuildingBox, JumpRamp, RealRoadSegment, StageId } from '../types';
import { WaterSurface } from './WaterSurface';
import { mountPortCabins } from './PortWheel';
import { StageAssetKit, type ScenicStage } from './ScenicKit';
import { arenaFramePlacements } from './ArenaFrames';

export interface SplineSample {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  isBridge: boolean;
}

export interface ExtraStageContext {
  scene: THREE.Scene;
  addDispose: (cleanup: () => void) => void;
  addScenic: (stage: ScenicStage, samples: SplineSample[], width: number, start: number) => void;
  root: THREE.Group;
  spawn: { x: number; z: number; heading: number };
  colliders: BuildingBox[];
  roadSegments: RealRoadSegment[];
  jumpRamps: JumpRamp[];
  boostPads: BoostPad[];
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  terrainMats: THREE.MeshStandardMaterial[];
  roadMats: THREE.MeshStandardMaterial[];
  nightEmissiveMats: THREE.MeshStandardMaterial[];
  getMeshHeightAt: (x: number, z: number) => number;
  setWaterSurface: (water: WaterSurface) => void;
  setBridgeSamples: (samples: SplineSample[], width: number) => void;
  setSurfaceGrip: (grip: number) => void;
  addAnimatedUpdate: (fn: (elapsed: number, nightFactor: number) => void) => void;
  sampleClosedCurve: (
    curve: THREE.CatmullRomCurve3,
    count: number,
    bridgePredicate: (t: number) => boolean
  ) => SplineSample[];
  buildCarvedTerrainMesh: (
    roadSamples: SplineSample[],
    roadWidth: number,
    naturalHeightFn: (x: number, z: number) => number,
    colorFn: (
      x: number,
      z: number,
      y: number,
      slopeNy: number,
      distToRoad: number
    ) => [number, number, number]
  ) => void;
  buildSplineHighway: (
    samples: SplineSample[],
    roadWidth: number,
    withKerbs: boolean,
    withGuardrails: boolean
  ) => void;
}

export function buildExtraStage(ctx: ExtraStageContext, stageId: StageId): void {
  if (stageId === 'wangan') {
    buildWanganStage(ctx);
  } else if (stageId === 'fuji') {
    buildFujiStage(ctx);
  } else if (stageId === 'stunt') {
    buildStuntStage(ctx);
  }
}

// =========================================================================
// SHARED GIMMICK BUILDERS (EXACT-CURVE JUMP RAMPS & TURBO BOOST PADS)
// =========================================================================
function addJumpRampMesh(
  ctx: ExtraStageContext,
  ramp: JumpRamp,
  accentHex: number,
  withSkyRing = false
): void {
  ctx.jumpRamps.push(ramp);

  const segs = 10;
  const hw = ramp.width * 0.5;
  const hl = ramp.length * 0.5;
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const zLocal = -hl + t * ramp.length;
    const yLocal = ramp.height * (t * t * 0.45 + t * 0.55);
    pos.push(-hw, yLocal, zLocal, hw, yLocal, zLocal);
    uvs.push(0, t * 4, 1, t * 4);
    if (i < segs) {
      const b = i * 2;
      idx.push(b, b + 2, b + 1, b + 2, b + 3, b + 1);
    }
  }

  // Add side skirts & back wall so ramp looks solid from all angles
  const baseIdx = (segs + 1) * 2;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const zLocal = -hl + t * ramp.length;
    const yLocal = ramp.height * (t * t * 0.45 + t * 0.55);
    pos.push(-hw, 0, zLocal, -hw, yLocal, zLocal);
    uvs.push(0, 0, 0, 1);
    if (i < segs) {
      const b = baseIdx + i * 2;
      idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
    }
  }
  const baseIdxR = (segs + 1) * 4;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const zLocal = -hl + t * ramp.length;
    const yLocal = ramp.height * (t * t * 0.45 + t * 0.55);
    pos.push(hw, 0, zLocal, hw, yLocal, zLocal);
    uvs.push(0, 0, 0, 1);
    if (i < segs) {
      const b = baseIdxR + i * 2;
      idx.push(b, b + 2, b + 1, b + 2, b + 3, b + 1);
    }
  }

  const backStart = (segs + 1) * 6;
  pos.push(-hw, 0, hl, hw, 0, hl, -hw, ramp.height, hl, hw, ramp.height, hl);
  uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
  idx.push(backStart, backStart + 2, backStart + 1, backStart + 2, backStart + 3, backStart + 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x202736,
    roughness: 0.45,
    metalness: 0.35,
    side: THREE.DoubleSide,
  });
  const neonMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 2.2,
    roughness: 0.25,
  });
  ctx.geometries.push(geo);
  ctx.materials.push(deckMat, neonMat);
  ctx.nightEmissiveMats.push(neonMat);

  const g = new THREE.Group();
  g.position.set(ramp.x, ramp.baseY, ramp.z);
  g.rotation.y = ramp.heading;

  const mesh = new THREE.Mesh(geo, deckMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);

  // Glowing side rails + lip edge
  const lipBar = new THREE.Mesh(new THREE.BoxGeometry(ramp.width + 0.3, 0.24, 0.5), neonMat);
  lipBar.position.set(0, ramp.height - 0.05, hl);
  const railLen = Math.hypot(ramp.length, ramp.height);
  const slopePitch = Math.atan2(ramp.height, ramp.length);
  const railGeo = new THREE.BoxGeometry(0.24, 0.32, railLen);
  const railL = new THREE.Mesh(railGeo, neonMat);
  railL.position.set(-hw, ramp.height * 0.5 + 0.14, 0);
  railL.rotation.x = -slopePitch;
  const railR = railL.clone();
  railR.position.x = hw;

  // Glowing chevron arrows aligned flush with the local curved ramp slope
  const chevGeo = new THREE.BoxGeometry(ramp.width * 0.42, 0.04, 0.45);
  for (let c = 0; c < 3; c++) {
    const t = 0.25 + c * 0.27;
    const zC = -hl + t * ramp.length;
    const yC = ramp.height * (t * t * 0.45 + t * 0.55) + 0.03;
    const localPitch = Math.atan2(ramp.height * (0.9 * t + 0.55), ramp.length);
    const bar = new THREE.Mesh(chevGeo, neonMat);
    bar.position.set(0, yC, zC);
    bar.rotation.x = -localPitch;
    g.add(bar);
  }

  ctx.geometries.push(lipBar.geometry, railGeo, chevGeo);
  g.add(lipBar, railL, railR);

  if (withSkyRing) {
    const ringGeo = new THREE.TorusGeometry(ramp.width * 0.62, 0.42, 12, 32);
    ctx.geometries.push(ringGeo);
    const ring = new THREE.Mesh(ringGeo, neonMat);
    ring.position.set(0, ramp.height + 5.8, hl + 12);
    g.add(ring);
  }

  ctx.root.add(g);
}

function addBoostPadMesh(ctx: ExtraStageContext, pad: BoostPad): void {
  ctx.boostPads.push(pad);

  const g = new THREE.Group();
  g.position.set(pad.x, pad.y + 0.07, pad.z);
  g.rotation.y = pad.heading;

  const baseGeo = new THREE.BoxGeometry(pad.width, 0.06, pad.length);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x0a1728,
    roughness: 0.3,
    metalness: 0.6,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x36f5ff,
    emissive: new THREE.Color(0x00e5ff),
    emissiveIntensity: 2.6,
    roughness: 0.15,
  });
  const barGeo = new THREE.BoxGeometry(pad.width * 0.42, 0.09, 0.75);
  const sideGeo = new THREE.BoxGeometry(0.24, 0.1, pad.length);

  ctx.geometries.push(baseGeo, barGeo, sideGeo);
  ctx.materials.push(baseMat, glowMat);
  ctx.nightEmissiveMats.push(glowMat);

  g.add(new THREE.Mesh(baseGeo, baseMat));

  const sL = new THREE.Mesh(sideGeo, glowMat);
  sL.position.x = -pad.width * 0.48;
  const sR = sL.clone();
  sR.position.x = pad.width * 0.48;
  g.add(sL, sR);

  for (let i = -2; i <= 2; i++) {
    const cz = (i / 5) * (pad.length * 0.78);
    const cL = new THREE.Mesh(barGeo, glowMat);
    cL.position.set(-pad.width * 0.17, 0.03, cz);
    cL.rotation.y = 0.45;
    const cR = new THREE.Mesh(barGeo, glowMat);
    cR.position.set(pad.width * 0.17, 0.03, cz);
    cR.rotation.y = -0.45;
    g.add(cL, cR);
  }

  ctx.addAnimatedUpdate((elapsed) => {
    glowMat.emissiveIntensity = 1.9 + Math.sin(elapsed * 7.5 + pad.x * 0.05) * 0.85;
  });

  ctx.root.add(g);
}

// =========================================================================
// STAGE 5: WANGAN CYBER SKYWAY (ELEVATED BAY HIGHWAY + NEON TUNNEL + JUMPS)
// =========================================================================
function buildWanganStage(ctx: ExtraStageContext): void {
  const controlPoints = [
    new THREE.Vector3(-680, 16, 210),
    new THREE.Vector3(-240, 16, 210), // Long straight through Cyber Light-Arch Tunnel
    new THREE.Vector3(240, 16, 210),
    new THREE.Vector3(680, 19, 170),
    new THREE.Vector3(780, 22, -110), // Sweeping Rainbow Bay curve
    new THREE.Vector3(520, 24, -360),
    new THREE.Vector3(0, 22, -410),   // Twin Tower Suspension Bridge Straight
    new THREE.Vector3(-540, 20, -340),
    new THREE.Vector3(-780, 18, -80),
  ];

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
  const samples = ctx.sampleClosedCurve(curve, 520, () => true);
  ctx.setBridgeSamples(samples, 22);

  // Spawn heading East along opening Cyber Tunnel straight
  ctx.spawn.x = samples[28].x;
  ctx.spawn.z = samples[28].z;
  ctx.spawn.heading = Math.atan2(samples[28].tx, samples[28].tz);

  ctx.roadSegments.push({
    id: 'wangan-skyway',
    points: samples.map((s) => ({ x: s.x, z: s.z })),
    width: 20,
    category: '湾岸高速スカイライン',
    isMajor: true,
    length: curve.getLength(),
  });

  // Bay islands on far east and west shores + sea bed
  const bayFloorY = (x: number, z: number): number => {
    const westIsle = Math.hypot(x + 860, z + 380);
    if (westIsle < 240) {
      return THREE.MathUtils.lerp(4.5, -5.0, THREE.MathUtils.smoothstep(westIsle, 140, 240));
    }
    const eastIsle = Math.hypot(x - 860, z - 440);
    if (eastIsle < 250) {
      return THREE.MathUtils.lerp(5.0, -5.0, THREE.MathUtils.smoothstep(eastIsle, 145, 250));
    }
    return -5.5;
  };

  ctx.buildCarvedTerrainMesh(
    [],
    20,
    bayFloorY,
    (_x, _z, y) => (y > 0.5 ? [0.16, 0.22, 0.29] : [0.07, 0.14, 0.24])
  );

  ctx.setWaterSurface(new WaterSurface(ctx.scene, 0.5, 'ocean'));
  ctx.buildSplineHighway(samples, 20, true, true);
  ctx.addScenic('wangan', samples, 20, 28);

  // Support viaduct piers below the elevated bay highway
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x3b4456, roughness: 0.65, metalness: 0.4 });
  const pierGeo = new THREE.CylinderGeometry(1.3, 1.8, 30, 8);
  const capGeo = new THREE.BoxGeometry(20, 1.3, 2.2);
  ctx.materials.push(pierMat);
  ctx.geometries.push(pierGeo, capGeo);

  for (let i = 0; i < samples.length; i += 8) {
    const s = samples[i];
    const p = new THREE.Mesh(pierGeo, pierMat);
    p.position.set(s.x, s.y - 16.5, s.z);
    const c = new THREE.Mesh(capGeo, pierMat);
    c.position.set(s.x, s.y - 1.5, s.z);
    c.rotation.y = Math.atan2(s.tx, s.tz);
    ctx.root.add(p, c);
  }

  // 1. Cyber Neon Light-Arch Tunnel along south straight (indices 36..108)
  const archGeo = new THREE.TorusGeometry(13.2, 0.36, 8, 20, Math.PI);
  ctx.geometries.push(archGeo);
  const archMats: THREE.MeshStandardMaterial[] = [];
  for (let k = 0; k < 24; k++) {
    const idx = 36 + k * 3;
    const s = samples[idx % samples.length];
    const col = k % 2 === 0 ? 0x00e5ff : 0xff2e88;
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: new THREE.Color(col),
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    ctx.materials.push(mat);
    ctx.nightEmissiveMats.push(mat);
    archMats.push(mat);

    const arch = new THREE.Mesh(archGeo, mat);
    arch.position.set(s.x, s.y, s.z);
    arch.rotation.y = Math.atan2(s.tx, s.tz);
    ctx.root.add(arch);
  }
  ctx.addAnimatedUpdate((elapsed) => {
    archMats.forEach((m, k) => {
      m.emissiveIntensity = 1.6 + Math.sin(elapsed * 6.5 - k * 0.55) * 1.1;
    });
  });

  // 2. Twin Neon Rainbow Bridge Pylons on north span (indices 345 and 385)
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0xecf2fa, roughness: 0.35, metalness: 0.45 });
  const pylonNeonMat = new THREE.MeshStandardMaterial({
    color: 0xff4694,
    emissive: new THREE.Color(0xff2e7a),
    emissiveIntensity: 2.1,
  });
  const colGeo = new THREE.BoxGeometry(2.0, 62, 2.0);
  const barGeo = new THREE.BoxGeometry(26, 2.0, 2.0);
  ctx.materials.push(pylonMat, pylonNeonMat);
  ctx.geometries.push(colGeo, barGeo);
  ctx.nightEmissiveMats.push(pylonNeonMat);

  for (const pi of [342, 382]) {
    const s = samples[pi];
    const nx = -s.tz * 12;
    const nz = s.tx * 12;
    const cL = new THREE.Mesh(colGeo, pylonMat);
    cL.position.set(s.x + nx, s.y + 24, s.z + nz);
    const cR = new THREE.Mesh(colGeo, pylonMat);
    cR.position.set(s.x - nx, s.y + 24, s.z - nz);
    const topBar = new THREE.Mesh(barGeo, pylonNeonMat);
    topBar.position.set(s.x, s.y + 52, s.z);
    topBar.rotation.y = Math.atan2(s.tx, s.tz);
    const midBar = new THREE.Mesh(barGeo, pylonMat);
    midBar.position.set(s.x, s.y + 34, s.z);
    midBar.rotation.y = Math.atan2(s.tx, s.tz);
    ctx.root.add(cL, cR, topBar, midBar);
  }

  // 3. Tokyo Tower Crimson Spire & Cyberpunk Bay Skyline on Horizon Islands
  const towerRed = new THREE.MeshStandardMaterial({
    color: 0xff3b28,
    emissive: new THREE.Color(0xff2e1a),
    emissiveIntensity: 1.5,
    wireframe: true,
  });
  const towerSpire = new THREE.Mesh(new THREE.ConeGeometry(28, 220, 4), towerRed);
  towerSpire.position.set(0, 110, -760);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 10, 8), pylonNeonMat);
  deck.position.set(0, 130, -760);
  ctx.materials.push(towerRed);
  ctx.geometries.push(towerSpire.geometry, deck.geometry);
  ctx.nightEmissiveMats.push(towerRed);
  ctx.root.add(towerSpire, deck);

  // Horizon skyscrapers ringing north skyline (behind bridge)
  const skyGeo = new THREE.BoxGeometry(1, 1, 1);
  const skyMat = new THREE.MeshStandardMaterial({
    color: 0x162238,
    emissive: new THREE.Color(0x36c8ff),
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });
  ctx.geometries.push(skyGeo);
  ctx.materials.push(skyMat);
  ctx.nightEmissiveMats.push(skyMat);
  const bInst = new THREE.InstancedMesh(skyGeo, skyMat, 28);
  const d = new THREE.Object3D();
  for (let i = 0; i < 28; i++) {
    const bx = -780 + i * 58;
    const bz = -680 - ((i * 53) % 240);
    const h = 75 + ((i * 47) % 140);
    const w = 26 + ((i * 19) % 22);
    d.position.set(bx, h * 0.5 - 5, bz);
    d.scale.set(w, h, w);
    d.updateMatrix();
    bInst.setMatrixAt(i, d.matrix);
  }
  ctx.root.add(bInst);

  // 4. 6 Turbo Boost Pads + 3 Mega Sky-Ring Jump Ramps placed along the 20m wide skyway
  for (const bIdx of [35, 95, 195, 310, 405, 470]) {
    const s = samples[bIdx % samples.length];
    addBoostPadMesh(ctx, {
      x: s.x,
      z: s.z,
      y: s.y,
      heading: Math.atan2(s.tx, s.tz),
      width: 6.2,
      length: 14,
      boostSpeedMs: 42,
    });
  }

  const rampSpecs = [
    { idx: 62, side: 4.5, col: 0x00e5ff, h: 4.6 },
    { idx: 270, side: -4.5, col: 0xff3b9a, h: 5.2 },
    { idx: 445, side: 4.5, col: 0xffb830, h: 4.8 },
  ];
  for (const rs of rampSpecs) {
    const s = samples[rs.idx % samples.length];
    const nx = -s.tz * rs.side;
    const nz = s.tx * rs.side;
    addJumpRampMesh(
      ctx,
      {
        x: s.x + nx,
        z: s.z + nz,
        baseY: s.y,
        heading: Math.atan2(s.tx, s.tz),
        width: 7.5,
        length: 20,
        height: rs.h,
      },
      rs.col,
      true
    );
  }
}

// =========================================================================
// STAGE 6: MT. FUJI ICE & SNOW TOUGE (SNOW DRIFT + TORII GATES + ALPINE CONE)
// =========================================================================
function buildFujiStage(ctx: ExtraStageContext): void {
  ctx.setSurfaceGrip(0.64); // Buttery smooth snow/ice drift handling!

  const controlPoints = [
    new THREE.Vector3(-340, 14, 340),
    new THREE.Vector3(-40, 16, 170),  // Sweeping straight aimed directly at Torii Gate & Mt. Fuji!
    new THREE.Vector3(240, 26, -10),
    new THREE.Vector3(560, 46, -120),
    new THREE.Vector3(620, 62, -390), // High alpine switchback overlooking Mt. Fuji
    new THREE.Vector3(310, 56, -540),
    new THREE.Vector3(-40, 48, -420),
    new THREE.Vector3(-440, 42, -520),
    new THREE.Vector3(-680, 32, -260),
    new THREE.Vector3(-600, 20, 120),
  ];

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
  const samples = ctx.sampleClosedCurve(curve, 520, (t) => t > 0.56 && t < 0.64);
  ctx.setBridgeSamples(samples.filter((s) => s.isBridge), 18);

  // Spawn heading NE directly through the first Vermilion Torii Gate toward Mt. Fuji
  ctx.spawn.x = samples[20].x;
  ctx.spawn.z = samples[20].z;
  ctx.spawn.heading = Math.atan2(samples[20].tx, samples[20].tz);

  ctx.roadSegments.push({
    id: 'fuji-touge',
    points: samples.map((s) => ({ x: s.x, z: s.z })),
    width: 17,
    category: '富士・雪氷峠',
    isMajor: true,
    length: curve.getLength(),
  });

  const naturalFujiY = (x: number, z: number): number => {
    // Lake Yamanaka / Kawaguchi frozen basin south
    const lakeDist = Math.hypot(x - 160, z - 560);
    if (lakeDist < 260) {
      return THREE.MathUtils.lerp(-5.0, 10.0, THREE.MathUtils.smoothstep(lakeDist, 130, 260));
    }

    // Towering Iconic Symmetrical Mt. Fuji Cone in north-center (0, -760)
    const fujiR = Math.hypot(x - 40, z + 760);
    const fujiCone = fujiR < 520 ? Math.pow(Math.max(0, 1 - fujiR / 520), 1.35) * 355 : 0;

    // Gentle snow valleys & ridges
    const hills =
      Math.sin(x * 0.0045) * Math.cos(z * 0.0042) * 36 +
      Math.sin(x * 0.011 + 0.8) * Math.sin(z * 0.009) * 16;

    return 24 + hills + fujiCone;
  };

  ctx.buildCarvedTerrainMesh(
    samples,
    17,
    naturalFujiY,
    (_x, _z, y, slopeNy, distToRoad) => {
      if (y < 2.2) return [0.42, 0.66, 0.78]; // frozen icy lake
      if (y > 185) return [0.95, 0.97, 1.0]; // iconic white snow cap of Mt. Fuji
      if (y > 125) {
        const t = (y - 125) / 60;
        return [
          THREE.MathUtils.lerp(0.32, 0.95, t),
          THREE.MathUtils.lerp(0.35, 0.97, t),
          THREE.MathUtils.lerp(0.45, 1.0, t),
        ];
      }
      if (distToRoad < 12) return [0.68, 0.76, 0.85]; // plowed snowy road shoulder
      if (slopeNy < 0.79) return [0.34, 0.37, 0.44]; // dark volcanic scree
      return [0.86, 0.92, 0.98]; // crisp alpine snowfields
    }
  );

  ctx.setWaterSurface(new WaterSurface(ctx.scene, 2.0, 'lake'));
  ctx.buildSplineHighway(samples, 17, true, true);
  ctx.addScenic('fuji', samples, 17, 20);

  // 1. 6 Giant Vermilion Torii Gates spanning across the highway
  const vermilionMat = new THREE.MeshStandardMaterial({ color: 0xd9261c, roughness: 0.4 });
  const darkBaseMat = new THREE.MeshStandardMaterial({ color: 0x1c1e24, roughness: 0.7 });
  const pillarGeo = new THREE.CylinderGeometry(0.45, 0.56, 12.5, 10);
  const kasagiGeo = new THREE.BoxGeometry(24.5, 0.95, 1.25);
  const nukiGeo = new THREE.BoxGeometry(21.5, 0.68, 0.85);
  ctx.materials.push(vermilionMat, darkBaseMat);
  ctx.geometries.push(pillarGeo, kasagiGeo, nukiGeo);

  for (const ti of [48, 120, 210, 310, 405, 475]) {
    const s = samples[ti % samples.length];
    const g = new THREE.Group();
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = Math.atan2(s.tx, s.tz);

    const pL = new THREE.Mesh(pillarGeo, vermilionMat);
    pL.position.set(-9.4, 6.2, 0);
    pL.castShadow = true;
    const pR = pL.clone();
    pR.position.x = 9.4;

    const topBeam = new THREE.Mesh(kasagiGeo, darkBaseMat);
    topBeam.position.set(0, 12.6, 0);
    const subTop = new THREE.Mesh(kasagiGeo, vermilionMat);
    subTop.scale.set(0.95, 0.85, 0.9);
    subTop.position.set(0, 11.9, 0);
    const nuki = new THREE.Mesh(nukiGeo, vermilionMat);
    nuki.position.set(0, 9.8, 0);

    g.add(pL, pR, topBeam, subTop, nuki);
    ctx.root.add(g);
  }

  // 2. 720 Snow-Frosted Pines & Pines around alpine pass
  const trees: Array<{ x: number; y: number; z: number; s: number }> = [];
  let seed = 44219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let a = 0; a < 2200 && trees.length < 720; a++) {
    const x = (rand() - 0.5) * 1950;
    const z = (rand() - 0.5) * 1950;
    const y = ctx.getMeshHeightAt(x, z);
    if (y < 4.5 || y > 175) continue;
    let minD2 = Infinity;
    for (let i = 0; i < samples.length; i += 2) {
      const rs = samples[i];
      const d2 = (x - rs.x) ** 2 + (z - rs.z) ** 2;
      if (d2 < minD2) minD2 = d2;
    }
    if (minD2 < 14 * 14) continue;
    trees.push({ x, y, z, s: 0.9 + rand() * 1.1 });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 4.4, 6);
  const pineGeo = new THREE.ConeGeometry(2.9, 7.2, 7);
  const snowCapGeo = new THREE.ConeGeometry(2.0, 4.4, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.92 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1a4233, roughness: 0.84 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef5fc, roughness: 0.78 });
  ctx.geometries.push(trunkGeo, pineGeo, snowCapGeo);
  ctx.materials.push(trunkMat, pineMat, snowMat);

  if (trees.length > 0) {
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
    const foliage = new THREE.InstancedMesh(pineGeo, pineMat, trees.length);
    const snowCaps = new THREE.InstancedMesh(snowCapGeo, snowMat, trees.length);
    const d = new THREE.Object3D();
    trees.forEach((p, idx) => {
      d.position.set(p.x, p.y + 2.1 * p.s, p.z);
      d.rotation.set(0, idx * 0.6, 0);
      d.scale.setScalar(p.s);
      d.updateMatrix();
      trunks.setMatrixAt(idx, d.matrix);
      d.position.set(p.x, p.y + 6.3 * p.s, p.z);
      d.updateMatrix();
      foliage.setMatrixAt(idx, d.matrix);
      d.position.set(p.x, p.y + 9.2 * p.s, p.z);
      d.updateMatrix();
      snowCaps.setMatrixAt(idx, d.matrix);
    });
    ctx.root.add(trunks, foliage, snowCaps);
  }

  // 3. 3 Boost Pads + 2 Alpine Ridge Jump Ramps
  for (const bIdx of [40, 235, 430]) {
    const s = samples[bIdx % samples.length];
    addBoostPadMesh(ctx, {
      x: s.x,
      z: s.z,
      y: s.y,
      heading: Math.atan2(s.tx, s.tz),
      width: 5.5,
      length: 13,
      boostSpeedMs: 38,
    });
  }
  for (const rs of [
    { idx: 85, side: 4.2, col: 0x36e5ff, h: 4.2 },
    { idx: 335, side: -4.2, col: 0xff8a2c, h: 4.4 },
  ]) {
    const s = samples[rs.idx % samples.length];
    const nx = -s.tz * rs.side;
    const nz = s.tx * rs.side;
    addJumpRampMesh(
      ctx,
      {
        x: s.x + nx,
        z: s.z + nz,
        baseY: s.y,
        heading: Math.atan2(s.tx, s.tz),
        width: 7.0,
        length: 18,
        height: rs.h,
      },
      rs.col,
      false
    );
  }
}

// =========================================================================
// STAGE 7: ODAIBA MEGA STUNT PARK (10 RAMPS, 8 BOOST PADS, SKY RING, WHEEL)
// =========================================================================
function buildStuntStage(ctx: ExtraStageContext): void {
  // Spawn at South Plaza looking straight down the Triple-Boost Runway toward Central X-Jump!
  ctx.spawn.x = 0;
  ctx.spawn.z = 300;
  ctx.spawn.heading = Math.PI;

  // Open Asphalt Arena Plaza (860m x 860m, y=0) + Harbor Water
  const arenaGeo = new THREE.PlaneGeometry(860, 860, 16, 16);
  arenaGeo.rotateX(-Math.PI / 2);
  const arenaMat = new THREE.MeshStandardMaterial({
    color: 0x252d3c,
    roughness: 0.56,
    metalness: 0.14,
    side: THREE.DoubleSide,
  });
  ctx.geometries.push(arenaGeo);
  ctx.materials.push(arenaMat);
  ctx.roadMats.push(arenaMat);
  const arenaMesh = new THREE.Mesh(arenaGeo, arenaMat);
  arenaMesh.receiveShadow = true;
  ctx.root.add(arenaMesh);
  ctx.addScenic('stunt', [], 0, 0);

  // Decorative Plaza Grid & Launch Runway Lines
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xffd23f,
    emissive: new THREE.Color(0xff9914),
    emissiveIntensity: 0.85,
  });
  const lineNS = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 720), stripeMat);
  lineNS.position.set(0, 0.02, 0);
  const lineEW = new THREE.Mesh(new THREE.BoxGeometry(720, 0.03, 0.6), stripeMat);
  lineEW.position.set(0, 0.02, 0);
  const centerPad = new THREE.Mesh(new THREE.RingGeometry(42, 46, 48), stripeMat);
  centerPad.rotation.x = -Math.PI / 2;
  centerPad.position.y = 0.03;
  ctx.materials.push(stripeMat);
  ctx.geometries.push(lineNS.geometry, lineEW.geometry, centerPad.geometry);
  ctx.nightEmissiveMats.push(stripeMat);
  ctx.root.add(lineNS, lineEW, centerPad);

  // Outer Elevated Sky-Deck Perimeter Loop (radius = 355m, y = 14m, width = 18m)
  const ringPts: THREE.Vector3[] = [];
  const ringCount = 24;
  for (let i = 0; i < ringCount; i++) {
    const a = (i / ringCount) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.sin(a) * 355, 14, Math.cos(a) * 355));
  }
  const ringCurve = new THREE.CatmullRomCurve3(ringPts, true);
  const ringSamples = ctx.sampleClosedCurve(ringCurve, 260, () => true);

  // Also add 2 long smooth access sky-ramps connecting Plaza (y=0) to East/West Sky-Deck (y=14m)
  const accessWest = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-230, 0.05, 0),
    new THREE.Vector3(-295, 7.0, 0),
    new THREE.Vector3(-355, 14.0, 0),
  ]);
  const accessEast = new THREE.CatmullRomCurve3([
    new THREE.Vector3(230, 0.05, 0),
    new THREE.Vector3(295, 7.0, 0),
    new THREE.Vector3(355, 14.0, 0),
  ]);
  const westSamples = ctx.sampleClosedCurve(accessWest, 30, () => true);
  const eastSamples = ctx.sampleClosedCurve(accessEast, 30, () => true);

  ctx.setBridgeSamples([...ringSamples, ...westSamples, ...eastSamples], 20);
  ctx.buildSplineHighway(ringSamples, 18, true, true);

  // Build solid access deck surfaces for West & East ramps
  const buildLinearDeck = (samps: SplineSample[], w: number) => {
    const hw = w * 0.5;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < samps.length; i++) {
      const s = samps[i];
      const nx = -s.tz * hw;
      const nz = s.tx * hw;
      pos.push(s.x + nx, s.y + 0.04, s.z + nz, s.x - nx, s.y + 0.04, s.z - nz);
      if (i < samps.length - 1) {
        const b = i * 2;
        idx.push(b, b + 2, b + 1, b + 2, b + 3, b + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    ctx.geometries.push(g);
    const m = new THREE.Mesh(g, arenaMat);
    m.receiveShadow = true;
    ctx.root.add(m);
  };
  buildLinearDeck(westSamples, 18);
  buildLinearDeck(eastSamples, 18);

  // Export clean road network across the plaza + sky-deck for Traffic & Police Chase Mode
  ctx.roadSegments.push(
    {
      id: 'stunt-ns',
      points: [
        { x: 0, z: -330 },
        { x: 0, z: 0 },
        { x: 0, z: 330 },
      ],
      width: 22,
      category: 'スタント滑走路',
      isMajor: true,
      length: 660,
    },
    {
      id: 'stunt-ew',
      points: [
        { x: -330, z: 0 },
        { x: 0, z: 0 },
        { x: 330, z: 0 },
      ],
      width: 22,
      category: 'スタント横断路',
      isMajor: true,
      length: 660,
    },
    {
      id: 'stunt-ring',
      points: ringSamples.map((s) => ({ x: s.x, z: s.z })),
      width: 18,
      category: 'スカイデッキ',
      isMajor: true,
      length: ringCurve.getLength(),
    }
  );

  // Perimeter seawall colliders around 860m x 860m harbor plaza (with open corner aesthetic)
  const wallH = 1.6;
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x3b4456, roughness: 0.7 });
  ctx.materials.push(wallMat);
  const wallConfigs: Array<{ x: number; z: number; w: number; d: number }> = [
    { x: 0, z: -428, w: 860, d: 4 },
    { x: 0, z: 428, w: 860, d: 4 },
    { x: -428, z: 0, w: 4, d: 860 },
    { x: 428, z: 0, w: 4, d: 860 },
  ];
  for (const wc of wallConfigs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(wc.w, wallH, wc.d), wallMat);
    m.position.set(wc.x, wallH * 0.5, wc.z);
    ctx.geometries.push(m.geometry);
    ctx.root.add(m);
    ctx.colliders.push({
      minX: wc.x - wc.w * 0.5,
      maxX: wc.x + wc.w * 0.5,
      minZ: wc.z - wc.d * 0.5,
      maxZ: wc.z + wc.d * 0.5,
      height: wallH,
    });
  }

  // Harbor Ocean Surface (sits 1.5m below y=0 harbor plaza)
  ctx.setWaterSurface(new WaterSurface(ctx.scene, -1.5, 'ocean'));

  // Giant Floating Center Stunt Neon Ring at (0, 21, 0)
  const centerRingMat = new THREE.MeshStandardMaterial({
    color: 0xff2e93,
    emissive: new THREE.Color(0xff1e7a),
    emissiveIntensity: 2.3,
    roughness: 0.2,
  });
  const centerRingGeo = new THREE.TorusGeometry(13.5, 0.75, 14, 40);
  const ring1 = new THREE.Mesh(centerRingGeo, centerRingMat);
  ring1.position.set(0, 21, 0);
  ctx.materials.push(centerRingMat);
  ctx.geometries.push(centerRingGeo);
  ctx.nightEmissiveMats.push(centerRingMat);
  ctx.root.add(ring1);

  ctx.addAnimatedUpdate((elapsed) => {
    centerRingMat.emissiveIntensity = 1.9 + Math.sin(elapsed * 5.0) * 0.75;
  });

  // 8 Turbo Boost Pads (including the Triple-Boost Launch Runway right ahead of spawn!)
  const pads: BoostPad[] = [
    { x: 0, z: 235, y: 0, heading: Math.PI, width: 7.5, length: 16, boostSpeedMs: 42 },
    { x: 0, z: 165, y: 0, heading: Math.PI, width: 7.5, length: 16, boostSpeedMs: 44 },
    { x: 0, z: 98, y: 0, heading: Math.PI, width: 7.5, length: 16, boostSpeedMs: 46 },
    { x: 0, z: -135, y: 0, heading: 0, width: 7.5, length: 16, boostSpeedMs: 44 },
    { x: -135, z: 0, y: 0, heading: Math.PI / 2, width: 7.5, length: 16, boostSpeedMs: 44 },
    { x: 135, z: 0, y: 0, heading: -Math.PI / 2, width: 7.5, length: 16, boostSpeedMs: 44 },
    { x: -165, z: -165, y: 0, heading: Math.PI * 0.25, width: 7.0, length: 15, boostSpeedMs: 42 },
    { x: 165, z: 165, y: 0, heading: -Math.PI * 0.75, width: 7.0, length: 15, boostSpeedMs: 42 },
  ];
  for (const p of pads) {
    addBoostPadMesh(ctx, p);
  }

  // 10 Color-Coded Mega Jump Ramps across the Stunt Park!
  const ramps: Array<{ r: JumpRamp; col: number; ring: boolean }> = [
    // 4-Way Central X-Jumps through Center Ring
    { r: { x: 0, z: 38, baseY: 0, heading: Math.PI, width: 11, length: 24, height: 8.6 }, col: 0x00e5ff, ring: false },
    { r: { x: 0, z: -38, baseY: 0, heading: 0, width: 11, length: 24, height: 8.6 }, col: 0xff3b9a, ring: false },
    { r: { x: -38, z: 0, baseY: 0, heading: Math.PI / 2, width: 11, length: 24, height: 8.6 }, col: 0xffb830, ring: false },
    { r: { x: 38, z: 0, baseY: 0, heading: -Math.PI / 2, width: 11, length: 24, height: 8.6 }, col: 0x5cf2a9, ring: false },
    // 4 Corner Diagonal Stunt Ramps with Overhead Sky-Rings
    { r: { x: -120, z: -120, baseY: 0, heading: Math.PI * 0.25, width: 9.5, length: 22, height: 7.2 }, col: 0x00e5ff, ring: true },
    { r: { x: 120, z: -120, baseY: 0, heading: -Math.PI * 0.25, width: 9.5, length: 22, height: 7.2 }, col: 0xff2e63, ring: true },
    { r: { x: -120, z: 120, baseY: 0, heading: Math.PI * 0.75, width: 9.5, length: 22, height: 7.2 }, col: 0xffc43d, ring: true },
    { r: { x: 120, z: 120, baseY: 0, heading: -Math.PI * 0.75, width: 9.5, length: 22, height: 7.2 }, col: 0x9b5de5, ring: true },
    // 2 Super High North/South Sky-Vaults
    { r: { x: 95, z: 220, baseY: 0, heading: Math.PI, width: 10, length: 26, height: 9.5 }, col: 0xff5a1f, ring: true },
    { r: { x: -95, z: -220, baseY: 0, heading: 0, width: 10, length: 26, height: 9.5 }, col: 0x38d9ff, ring: true },
  ];
  for (const item of ramps) {
    addJumpRampMesh(ctx, item.r, item.col, item.ring);
  }

  // Fetch only on this stage. The existing solid launch surfaces remain the fallback.
  const frames = new StageAssetKit(ctx.root, 'arena-frames.glb', 'Blender / Odaiba launch frames');
  ctx.addDispose(() => frames.dispose());
  void frames.populate(arenaFramePlacements(ctx.jumpRamps));

  // Giant Slowly Rotating Neon Ferris Wheel overlooking Odaiba Harbor
  const wheelCenter = new THREE.Group();
  wheelCenter.position.set(490, 74, -460);
  wheelCenter.rotation.y = -Math.PI * 0.22;

  const wheelRimMat = new THREE.MeshStandardMaterial({
    color: 0x35e8ff,
    emissive: new THREE.Color(0x16a8ff),
    emissiveIntensity: 1.9,
  });
  const gondolaMat = new THREE.MeshStandardMaterial({
    color: 0xff3e88,
    emissive: new THREE.Color(0xff2e63),
    emissiveIntensity: 1.6,
  });
  const wheelTorus = new THREE.Mesh(new THREE.TorusGeometry(60, 1.4, 10, 48), wheelRimMat);
  const spokeGeo = new THREE.CylinderGeometry(0.45, 0.45, 120, 6);
  const podGeo = new THREE.BoxGeometry(5, 5, 5);
  ctx.materials.push(wheelRimMat, gondolaMat);
  ctx.geometries.push(wheelTorus.geometry, spokeGeo, podGeo);
  ctx.nightEmissiveMats.push(wheelRimMat, gondolaMat);
  wheelCenter.add(wheelTorus);
  const pods: THREE.Mesh[] = [];

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, wheelRimMat);
    spoke.rotation.z = a;
    wheelCenter.add(spoke);

    const pod = new THREE.Mesh(podGeo, gondolaMat);
    pod.position.set(Math.cos(a) * 60, Math.sin(a) * 60, 0);
    wheelCenter.add(pod);
    pods.push(pod);
  }

  const cabins = mountPortCabins(wheelCenter, pods);
  ctx.addDispose(() => cabins.dispose());

  const legGeo = new THREE.CylinderGeometry(1.6, 2.2, 82, 8);
  const legMat = new THREE.MeshStandardMaterial({ color: 0xe6edf7, roughness: 0.4 });
  ctx.geometries.push(legGeo);
  ctx.materials.push(legMat);
  const legL = new THREE.Mesh(legGeo, legMat);
  legL.position.set(470, 38, -445);
  legL.rotation.z = -0.22;
  const legR = new THREE.Mesh(legGeo, legMat);
  legR.position.set(510, 38, -475);
  legR.rotation.z = 0.22;
  ctx.root.add(wheelCenter, legL, legR);

  ctx.addAnimatedUpdate((elapsed) => {
    wheelCenter.rotation.z = elapsed * 0.18;
    cabins.update(wheelCenter.rotation.z);
  });
}
