import * as THREE from 'three';
import { VehicleId } from '../types';

export interface VehicleSpec {
  id: VehicleId;
  label: string;
  shortLabel: string;
  subLabel: string;
  maxSpeedMs: number;
  accelMult: number;
  boostAccelMult: number;
  gripMult: number;
  ramRetain: number;
  hasCannon: boolean;
  pivotTurn: boolean;
}

export const VEHICLE_ORDER: VehicleId[] = ['ferrari', 'tank', 'formula', 'monster'];

export const VEHICLE_SPECS: Record<VehicleId, VehicleSpec> = {
  ferrari: {
    id: 'ferrari',
    label: 'Ferrari 458 GT',
    shortLabel: 'FERRARI 458',
    subLabel: '500+ km/h ハイパーカー',
    maxSpeedMs: 148,
    accelMult: 1.0,
    boostAccelMult: 1.0,
    gripMult: 1.0,
    ramRetain: 0.78,
    hasCannon: false,
    pivotTurn: false,
  },
  tank: {
    id: 'tank',
    label: '10式戦車 Type-10 MBT',
    shortLabel: 'TYPE-10 戦車',
    subLabel: '120mm滑腔砲＆重装甲',
    maxSpeedMs: 68,
    accelMult: 0.78,
    boostAccelMult: 0.92,
    gripMult: 1.35,
    ramRetain: 0.97,
    hasCannon: true,
    pivotTurn: true,
  },
  formula: {
    id: 'formula',
    label: 'Apex F1 Hyper-Racer',
    shortLabel: 'APEX F1',
    subLabel: '600 km/h ダウンフォース',
    maxSpeedMs: 168,
    accelMult: 1.32,
    boostAccelMult: 1.28,
    gripMult: 1.38,
    ramRetain: 0.72,
    hasCannon: false,
    pivotTurn: false,
  },
  monster: {
    id: 'monster',
    label: 'Giga Monster Crusher',
    shortLabel: 'MONSTER',
    subLabel: '超大型タイヤ＆粉砕パワー',
    maxSpeedMs: 96,
    accelMult: 1.05,
    boostAccelMult: 1.12,
    gripMult: 0.88,
    ramRetain: 0.94,
    hasCannon: false,
    pivotTurn: false,
  },
};

export interface TankAssembly {
  root: THREE.Group;
  turretGroup: THREE.Group;
  barrelRecoilGroup: THREE.Group;
  muzzleTip: THREE.Object3D;
  muzzleFlashMesh: THREE.Group;
  muzzleLight: THREE.PointLight;
  trackTex: THREE.CanvasTexture;
  wheelSpins: THREE.Group[];
  antennaL: THREE.Mesh;
  antennaR: THREE.Mesh;
}

export interface SimpleVehicleAssembly {
  root: THREE.Group;
  frontSteerPivots: THREE.Group[];
  wheelSpins: THREE.Group[];
}

function createMilitaryArmorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Base JGSDF olive-charcoal matte composite hull tone
  ctx.fillStyle = '#48503c';
  ctx.fillRect(0, 0, 512, 512);

  // Disruptive digital/organic JGSDF camo patches
  const patches = [
    { x: 40, y: 40, w: 180, h: 120, col: '#343b2c' },
    { x: 260, y: 80, w: 200, h: 140, col: '#5a5f48' },
    { x: 90, y: 260, w: 210, h: 160, col: '#2f3428' },
    { x: 310, y: 310, w: 170, h: 150, col: '#565d45' },
  ];
  for (const p of patches) {
    ctx.fillStyle = p.col;
    ctx.beginPath();
    ctx.ellipse(p.x + p.w * 0.5, p.y + p.h * 0.5, p.w * 0.5, p.h * 0.45, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine metallic wear & dust grain
  for (let i = 0; i < 4500; i++) {
    const x = (i * 73) % 512;
    const y = (i * 139) % 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Armor weld lines & rivets
  ctx.strokeStyle = 'rgba(18, 22, 16, 0.55)';
  ctx.lineWidth = 2;
  for (const line of [128, 256, 384]) {
    ctx.beginPath();
    ctx.moveTo(0, line);
    ctx.lineTo(512, line);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(line, 0);
    ctx.lineTo(line, 512);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(210, 220, 195, 0.32)';
  for (let gx = 16; gx < 512; gx += 32) {
    for (let gy = 16; gy < 512; gy += 64) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTrackTreadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181a1f';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = '#2d3138';
    ctx.fillRect(6, y + 2, 50, 10);
    ctx.fillRect(72, y + 2, 50, 10);
    ctx.fillStyle = '#0d0e12';
    ctx.fillRect(54, y + 4, 20, 7);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// =========================================================================
// 1. ULTRA-REALISTIC TYPE-10 MAIN BATTLE TANK (120mm SMOOTHBORE CANNON)
// =========================================================================
export function createTankAssembly(
  headlightMat: THREE.MeshStandardMaterial,
  taillightMat: THREE.MeshStandardMaterial
): TankAssembly {
  const root = new THREE.Group();
  const wheelSpins: THREE.Group[] = [];

  const armorTex = createMilitaryArmorTexture();
  const trackTex = createTrackTreadTexture();

  const armorMat = new THREE.MeshStandardMaterial({
    map: armorTex,
    roughness: 0.68,
    metalness: 0.38,
    envMapIntensity: 0.9,
  });
  const darkArmorMat = new THREE.MeshStandardMaterial({
    color: 0x262a24,
    roughness: 0.62,
    metalness: 0.45,
  });
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x1c2026,
    roughness: 0.42,
    metalness: 0.78,
  });
  const trackMat = new THREE.MeshStandardMaterial({
    map: trackTex,
    roughness: 0.85,
    metalness: 0.25,
  });
  const opticMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b3a4a,
    emissive: new THREE.Color(0x105e70),
    emissiveIntensity: 0.55,
    roughness: 0.08,
    metalness: 0.8,
    clearcoat: 1.0,
  });

  // 1. Armored Lower & Sloped Upper Hull
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.78, 5.9), darkArmorMat);
  lowerHull.position.set(0, 0.64, 0);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  root.add(lowerHull);

  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.46, 5.85), armorMat);
  upperDeck.position.set(0, 1.18, -0.1);
  upperDeck.castShadow = true;
  upperDeck.receiveShadow = true;
  root.add(upperDeck);

  // Sloped Composite Front Glacis Plate
  const glacis = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.26, 1.65), armorMat);
  glacis.position.set(0, 1.06, 2.75);
  glacis.rotation.x = 0.42;
  glacis.castShadow = true;
  root.add(glacis);

  // Front Lower Glacis + Heavy Tow Shackles
  const lowerGlacis = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.48, 0.4), darkArmorMat);
  lowerGlacis.position.set(0, 0.62, 3.05);
  lowerGlacis.rotation.x = -0.35;
  root.add(lowerGlacis);

  // Rear Engine Louver Deck & Twin Exhaust Grilles
  const engineDeck = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 1.6), darkArmorMat);
  engineDeck.position.set(0, 1.44, -2.05);
  root.add(engineDeck);

  for (const sx of [-1.05, 1.05]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), taillightMat);
    tail.position.set(sx, 1.18, -3.04);
    root.add(tail);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), headlightMat);
    head.position.set(sx * 1.12, 1.16, 2.86);
    root.add(head);
  }

  // 2. Heavy Side Skirts + Explosive Reactive Armor (ERA) Modules
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 6.2), armorMat);
    skirt.position.set(side * 1.66, 0.94, 0);
    skirt.castShadow = true;
    root.add(skirt);

    for (let k = 0; k < 8; k++) {
      const era = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.38, 0.64), darkArmorMat);
      era.position.set(side * 1.74, 0.95, -2.4 + k * 0.7);
      root.add(era);
    }

    // Track Belt Enclosure (continuous armored track wrap flush to y = 0)
    const trackBottom = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 5.15), trackMat);
    trackBottom.position.set(side * 1.28, 0.07, 0);
    const trackTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 5.75), trackMat);
    trackTop.position.set(side * 1.28, 0.88, 0);

    const frontSlopeTrack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.95), trackMat);
    frontSlopeTrack.position.set(side * 1.28, 0.48, 2.75);
    frontSlopeTrack.rotation.x = -0.82;

    const rearSlopeTrack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.95), trackMat);
    rearSlopeTrack.position.set(side * 1.28, 0.48, -2.75);
    rearSlopeTrack.rotation.x = 0.82;

    root.add(trackBottom, trackTop, frontSlopeTrack, rearSlopeTrack);

    // 7 Road Wheels + Idler + Sprocket per side (flush at y = 0.0)
    const roadWheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.48, 16);
    roadWheelGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.52, 10);
    hubGeo.rotateZ(Math.PI / 2);

    for (let w = 0; w < 7; w++) {
      const spinGrp = new THREE.Group();
      spinGrp.position.set(side * 1.28, 0.38, -2.1 + w * 0.7);
      const wheel = new THREE.Mesh(roadWheelGeo, darkArmorMat);
      const hub = new THREE.Mesh(hubGeo, armorMat);
      spinGrp.add(wheel, hub);
      root.add(spinGrp);
      wheelSpins.push(spinGrp);
    }

    // Front Idler & Rear Sprocket
    for (const endZ of [-2.82, 2.82]) {
      const spinGrp = new THREE.Group();
      spinGrp.position.set(side * 1.28, 0.66, endZ);
      const cog = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.46, 12), gunmetalMat);
      cog.rotation.z = Math.PI / 2;
      spinGrp.add(cog);
      root.add(spinGrp);
      wheelSpins.push(spinGrp);
    }
  }

  // 3. 360-Degree Articulated Modern Wedge-Composite Turret
  const turretGroup = new THREE.Group();
  turretGroup.position.set(0, 1.42, -0.05);
  root.add(turretGroup);

  const turretCore = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.74, 3.2), armorMat);
  turretCore.position.set(0, 0.4, -0.35);
  turretCore.castShadow = true;
  turretCore.receiveShadow = true;
  turretGroup.add(turretCore);

  // Iconic Arrowhead Sloped Front Cheek Armor Plates (left & right wedge)
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.68, 1.35), armorMat);
    cheek.position.set(side * 0.68, 0.39, 1.38);
    cheek.rotation.y = side * -0.42;
    cheek.rotation.x = 0.16;
    cheek.castShadow = true;
    turretGroup.add(cheek);

    // 4-Tube Smoke Grenade Dischargers on turret sides
    const rack = new THREE.Group();
    rack.position.set(side * 1.38, 0.42, 0.72);
    rack.rotation.y = side * 0.35;
    for (let t = 0; t < 4; t++) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.32, 8), darkArmorMat);
      tube.position.set(0, (t % 2) * 0.1 - 0.05, Math.floor(t / 2) * 0.12);
      tube.rotation.x = 0.85;
      rack.add(tube);
    }
    turretGroup.add(rack);
  }

  // Rear Turret Bustle Stowage Basket & CITV Commander Panoramic Sight
  const bustle = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.56, 1.05), darkArmorMat);
  bustle.position.set(0, 0.44, -2.32);
  turretGroup.add(bustle);

  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.2, 14), armorMat);
  cupola.position.set(-0.62, 0.85, -0.15);
  const citv = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.38), armorMat);
  citv.position.set(0.65, 0.94, 0.2);
  const citvLens = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.06), opticMat);
  citvLens.position.set(0.65, 0.96, 0.4);
  turretGroup.add(cupola, citv, citvLens);

  // Roof .50-Caliber Heavy Machine Gun
  const mgBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.45), gunmetalMat);
  mgBase.position.set(-0.55, 1.05, 0.25);
  const mgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.85, 8), gunmetalMat);
  mgBarrel.rotation.x = Math.PI / 2;
  mgBarrel.position.set(-0.55, 1.07, 0.72);
  turretGroup.add(mgBase, mgBarrel);

  // Flexible Whip Antennas
  const antGeo = new THREE.CylinderGeometry(0.012, 0.025, 1.9, 6);
  antGeo.translate(0, 0.95, 0);
  const antennaL = new THREE.Mesh(antGeo, gunmetalMat);
  antennaL.position.set(-1.05, 0.76, -2.45);
  const antennaR = new THREE.Mesh(antGeo, gunmetalMat);
  antennaR.position.set(1.05, 0.76, -2.45);
  turretGroup.add(antennaL, antennaR);

  // 4. Recoiling 120mm L/44 Smoothbore Cannon + Bore Evacuator + Muzzle Tip
  const barrelRecoilGroup = new THREE.Group();
  barrelRecoilGroup.position.set(0, 0.42, 1.55);
  turretGroup.add(barrelRecoilGroup);

  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.65), darkArmorMat);
  mantlet.position.set(0, 0, 0.1);
  barrelRecoilGroup.add(mantlet);

  const mainTube = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.13, 4.3, 14), armorMat);
  mainTube.rotation.x = Math.PI / 2;
  mainTube.position.set(0, 0, 2.25);
  mainTube.castShadow = true;
  barrelRecoilGroup.add(mainTube);

  const evacuator = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.78, 14), darkArmorMat);
  evacuator.rotation.x = Math.PI / 2;
  evacuator.position.set(0, 0, 1.85);
  barrelRecoilGroup.add(evacuator);

  const muzzleBrakeRing = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.12, 0.24, 14), gunmetalMat);
  muzzleBrakeRing.rotation.x = Math.PI / 2;
  muzzleBrakeRing.position.set(0, 0, 4.35);
  barrelRecoilGroup.add(muzzleBrakeRing);

  const muzzleTip = new THREE.Object3D();
  muzzleTip.position.set(0, 0, 4.6);
  barrelRecoilGroup.add(muzzleTip);

  // Muzzle Flash Starburst + Illumination Light
  const muzzleFlashMesh = new THREE.Group();
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffc855,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coneF = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.4, 10), flashMat);
  coneF.rotation.x = Math.PI / 2;
  coneF.position.z = 1.1;
  const sideF = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.6, 8), flashMat);
  sideF.rotation.z = Math.PI / 2;
  const sideF2 = sideF.clone();
  sideF2.rotation.z = -Math.PI / 2;
  muzzleFlashMesh.add(coneF, sideF, sideF2);
  muzzleFlashMesh.visible = false;
  muzzleTip.add(muzzleFlashMesh);

  const muzzleLight = new THREE.PointLight(0xffaa33, 0, 36, 1.5);
  muzzleTip.add(muzzleLight);

  return {
    root,
    turretGroup,
    barrelRecoilGroup,
    muzzleTip,
    muzzleFlashMesh,
    muzzleLight,
    trackTex,
    wheelSpins,
    antennaL,
    antennaR,
  };
}

// =========================================================================
// 2. APEX F1 HYPER-RACER (600 KM/H OPEN-WHEEL DOWNFORCE MACHINE)
// =========================================================================
export function createFormulaAssembly(
  paintMat: THREE.MeshPhysicalMaterial,
  headlightMat: THREE.MeshStandardMaterial,
  taillightMat: THREE.MeshStandardMaterial
): SimpleVehicleAssembly {
  const root = new THREE.Group();
  const frontSteerPivots: THREE.Group[] = [];
  const wheelSpins: THREE.Group[] = [];

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x151820,
    roughness: 0.32,
    metalness: 0.65,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.72 });
  const redStripeMat = new THREE.MeshBasicMaterial({ color: 0xff2244 });

  // Sculpted Monocoque Tub & Tapered Nose
  const tub = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 3.2), paintMat);
  tub.position.set(0, 0.4, 0.15);
  tub.castShadow = true;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 1.65), paintMat);
  nose.position.set(0, 0.34, 2.05);
  nose.rotation.x = 0.08;
  root.add(tub, nose);

  // Sidepods & Engine Cover Shark Fin
  for (const s of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 1.95), paintMat);
    pod.position.set(s * 0.64, 0.38, -0.22);
    pod.castShadow = true;
    const barge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 1.2), carbonMat);
    barge.position.set(s * 0.94, 0.28, 0.15);
    root.add(pod, barge);
  }

  const airbox = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.42, 1.25), paintMat);
  airbox.position.set(0, 0.84, -0.58);
  const sharkFin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.46, 1.15), carbonMat);
  sharkFin.position.set(0, 0.88, -1.35);
  root.add(airbox, sharkFin);

  // Driver Helmet & Titanium Halo Safety Hoop
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 10),
    new THREE.MeshPhysicalMaterial({ color: 0xffe44d, clearcoat: 1.0, roughness: 0.1 })
  );
  helmet.position.set(0, 0.68, 0.15);
  const haloBar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 16, Math.PI), carbonMat);
  haloBar.rotation.x = Math.PI / 2;
  haloBar.position.set(0, 0.72, 0.24);
  root.add(helmet, haloBar);

  // Multi-Element Wide Front Wing
  const frontWing = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.07, 0.62), carbonMat);
  frontWing.position.set(0, 0.16, 2.58);
  const fwLip = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.04, 0.22), paintMat);
  fwLip.position.set(0, 0.24, 2.42);
  root.add(frontWing, fwLip);
  for (const s of [-1, 1]) {
    const ep = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.68), paintMat);
    ep.position.set(s * 1.08, 0.26, 2.56);
    root.add(ep);
  }

  // Towering Rear DRS Wing + Flashing Rain Tail Lamp + Headlight Strip
  const rearWing = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.07, 0.52), paintMat);
  rearWing.position.set(0, 1.08, -2.18);
  const rwFlap = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.22, 0.06), carbonMat);
  rwFlap.position.set(0, 1.18, -2.35);
  rwFlap.rotation.x = -0.35;
  root.add(rearWing, rwFlap);
  for (const s of [-1, 1]) {
    const rwEp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.88, 0.56), carbonMat);
    rwEp.position.set(s * 0.86, 0.84, -2.18);
    root.add(rwEp);
  }
  const rainLamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.08), taillightMat);
  rainLamp.position.set(0, 0.42, -2.34);
  const noseLight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.06), headlightMat);
  noseLight.position.set(0, 0.28, 2.86);
  root.add(rainLamp, noseLight);

  // 4 Wide Slick F1 Tires with Exposed Wishbones (flush on y = 0)
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.42, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimStripe = new THREE.TorusGeometry(0.24, 0.025, 6, 20);
  rimStripe.rotateY(Math.PI / 2);

  const corners: Array<{ x: number; z: number; front: boolean }> = [
    { x: 0.98, z: 1.72, front: true },
    { x: -0.98, z: 1.72, front: true },
    { x: 0.98, z: -1.62, front: false },
    { x: -0.98, z: -1.62, front: false },
  ];
  for (const c of corners) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.05, 0.12), carbonMat);
    arm.position.set(c.x * 0.55, 0.36, c.z);
    root.add(arm);

    const steerPivot = new THREE.Group();
    steerPivot.position.set(c.x, 0.36, c.z);
    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);

    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.castShadow = true;
    const stripeOut = new THREE.Mesh(rimStripe, redStripeMat);
    stripeOut.position.x = c.x > 0 ? 0.215 : -0.215;
    spinGroup.add(w, stripeOut);
    root.add(steerPivot);

    if (c.front) frontSteerPivots.push(steerPivot);
    wheelSpins.push(spinGroup);
  }

  return { root, frontSteerPivots, wheelSpins };
}

// =========================================================================
// 3. GIGA MONSTER CRUSHER (LIFTED 1.75M TIRES + CHROME SUPERCHARGER)
// =========================================================================
export function createMonsterAssembly(
  paintMat: THREE.MeshPhysicalMaterial,
  headlightMat: THREE.MeshStandardMaterial,
  taillightMat: THREE.MeshStandardMaterial
): SimpleVehicleAssembly {
  const root = new THREE.Group();
  const frontSteerPivots: THREE.Group[] = [];
  const wheelSpins: THREE.Group[] = [];

  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.55, metalness: 0.6 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6eef8, metalness: 0.94, roughness: 0.1 });
  const shockMat = new THREE.MeshStandardMaterial({
    color: 0x00d9ff,
    emissive: new THREE.Color(0x0088cc),
    emissiveIntensity: 0.9,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0d1522, roughness: 0.08, clearcoat: 1.0 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.85 });

  // Heavy Lifted Frame & Suspension Axles
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 4.6), chassisMat);
  frame.position.set(0, 1.05, 0);
  root.add(frame);

  for (const az of [-1.62, 1.62]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.75, 10), chassisMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.88, az);
    root.add(axle);

    for (const sx of [-0.72, 0.72]) {
      const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.85, 8), shockMat);
      shock.position.set(sx, 1.25, az);
      shock.rotation.z = sx > 0 ? 0.25 : -0.25;
      root.add(shock);
    }
  }

  // Lifted Glossy Pickup Truck Body
  const truckBody = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.76, 4.95), paintMat);
  truckBody.position.set(0, 1.64, 0);
  truckBody.castShadow = true;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 2.0), glassMat);
  cab.position.set(0, 2.34, 0.05);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 1.85), paintMat);
  roof.position.set(0, 2.72, 0.02);
  root.add(truckBody, cab, roof);

  // Exposed Chrome Supercharger Blower on Hood
  const blower = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.38, 0.82), chromeMat);
  blower.position.set(0, 2.18, 1.55);
  const scoop = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.56, 12), chromeMat);
  scoop.rotation.z = Math.PI / 2;
  scoop.position.set(0, 2.42, 1.72);
  root.add(blower, scoop);

  // Heavy Bullbar, Headlights, Taillights & Roof Lightbar
  const bullbar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.28, 0.24), chromeMat);
  bullbar.position.set(0, 1.38, 2.62);
  const roofBar = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.16, 0.22), headlightMat);
  roofBar.position.set(0, 2.86, 0.78);
  root.add(bullbar, roofBar);

  for (const sx of [-0.78, 0.78]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.08), headlightMat);
    hl.position.set(sx, 1.68, 2.5);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.08), taillightMat);
    tl.position.set(sx, 1.68, -2.5);
    root.add(hl, tl);
  }

  // 4 Giant 1.76m Monster Tires (radius = 0.88m, center at y = 0.88m -> bottom flush at y = 0)
  const tireGeo = new THREE.CylinderGeometry(0.88, 0.88, 0.86, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.9, 12);
  rimGeo.rotateZ(Math.PI / 2);

  const corners = [
    { x: 1.46, z: 1.62, front: true },
    { x: -1.46, z: 1.62, front: true },
    { x: 1.46, z: -1.62, front: false },
    { x: -1.46, z: -1.62, front: false },
  ];
  for (const c of corners) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(c.x, 0.88, c.z);
    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    spinGroup.add(tire, rim);
    root.add(steerPivot);

    if (c.front) frontSteerPivots.push(steerPivot);
    wheelSpins.push(spinGroup);
  }

  return { root, frontSteerPivots, wheelSpins };
}
