import * as THREE from 'three';
import { CarTelemetry } from '../types';
import { ProceduralTextures } from '../textures/ProceduralTextures';

interface SmokeParticle {
  sprite: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  maxOpacity: number;
  growRate: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface DebrisParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
  maxLife: number;
  groundY: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

export class EffectsManager {
  private skidMesh: THREE.Mesh;
  private skidPositions: Float32Array;
  private skidUvs: Float32Array;
  private readonly maxSkids = 720;
  private skidIndex = 0;
  private lastRearL: THREE.Vector3 | null = null;
  private lastRearR: THREE.Vector3 | null = null;

  private smokePool: SmokeParticle[] = [];
  private smokeCursor = 0;
  private smokeTimer = 0;

  private darkSmokePool: SmokeParticle[] = [];
  private darkSmokeCursor = 0;

  private sparkPool: SparkParticle[] = [];
  private sparkCursor = 0;

  private debrisPool: DebrisParticle[] = [];
  private debrisCursor = 0;

  private shockwavePool: ShockwaveRing[] = [];
  private shockwaveCursor = 0;

  private flashSphere: THREE.Mesh;
  private flashLife = 0;

  constructor(scene: THREE.Scene, textures: ProceduralTextures) {
    // 1. Ring-buffer Asphalt Skid Marks Mesh
    const vertCount = this.maxSkids * 6;
    this.skidPositions = new Float32Array(vertCount * 3);
    this.skidUvs = new Float32Array(vertCount * 2);
    const skidGeo = new THREE.BufferGeometry();
    skidGeo.setAttribute('position', new THREE.BufferAttribute(this.skidPositions, 3));
    skidGeo.setAttribute('uv', new THREE.BufferAttribute(this.skidUvs, 2));

    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x090a0e,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.skidMesh = new THREE.Mesh(skidGeo, skidMat);
    this.skidMesh.frustumCulled = false;
    scene.add(this.skidMesh);

    // 2. White Tire Drift Smoke Pool
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.SpriteMaterial({
        map: textures.smokeSprite,
        color: 0xd8e0ee,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      scene.add(sprite);
      this.smokePool.push({
        sprite,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        startScale: 1,
        maxOpacity: 0.36,
        growRate: 2.8,
      });
    }

    // 3. Dark Crash & Overturned Engine Smoke Pool
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.SpriteMaterial({
        map: textures.smokeSprite,
        color: 0x262930,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      scene.add(sprite);
      this.darkSmokePool.push({
        sprite,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1.8,
        startScale: 2.2,
        maxOpacity: 0.72,
        growRate: 3.4,
      });
    }

    // 4. Expanded Bright Fiery Sparks Pool (180 sparks)
    const sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.65);
    for (let i = 0; i < 180; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffe49e : 0xff8a1c,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.sparkPool.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
      });
    }

    // 5. Tumbling 3D Crash Debris Shards Pool (60 pieces)
    const debrisGeo = new THREE.BoxGeometry(0.32, 0.09, 0.44);
    for (let i = 0; i < 60; i++) {
      const col = i % 4 === 0 ? 0xff5a1f : i % 2 === 0 ? 0x222630 : 0x9aa4b4;
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.4,
        metalness: 0.7,
        emissive: new THREE.Color(i % 4 === 0 ? 0xff4500 : 0x000000),
        emissiveIntensity: i % 4 === 0 ? 1.5 : 0,
      });
      const mesh = new THREE.Mesh(debrisGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.debrisPool.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        life: 0,
        maxLife: 2.2,
        groundY: 0,
      });
    }

    // 6. Expanding Crash Shockwave Rings & Impact Flash
    const ringGeo = new THREE.RingGeometry(0.8, 1.45, 32);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffaa44,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.shockwavePool.push({ mesh, life: 0, maxLife: 0.48, maxScale: 12 });
    }

    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffc866,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.flashSphere = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 12), flashMat);
    this.flashSphere.visible = false;
    scene.add(this.flashSphere);
  }

  public spawnSparks(x: number, y: number, z: number, intensity: number): void {
    const count = Math.min(28, Math.floor(8 + intensity * 1.1));
    for (let i = 0; i < count; i++) {
      const sp = this.sparkPool[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparkPool.length;
      sp.mesh.position.set(x + (Math.random() - 0.5) * 0.9, y + 0.45 + Math.random() * 0.5, z + (Math.random() - 0.5) * 0.9);
      sp.vx = (Math.random() - 0.5) * (12 + intensity * 0.7);
      sp.vy = 3.0 + Math.random() * 6.5;
      sp.vz = (Math.random() - 0.5) * (12 + intensity * 0.7);
      sp.life = 0;
      sp.maxLife = 0.28 + Math.random() * 0.3;
      sp.mesh.visible = true;
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = 1;
    }
  }

  public spawnDarkSmoke(x: number, y: number, z: number): void {
    const p = this.darkSmokePool[this.darkSmokeCursor];
    this.darkSmokeCursor = (this.darkSmokeCursor + 1) % this.darkSmokePool.length;
    p.sprite.position.set(x + (Math.random() - 0.5) * 0.8, y + 0.5, z + (Math.random() - 0.5) * 0.8);
    p.vx = (Math.random() - 0.5) * 2.2;
    p.vy = 2.4 + Math.random() * 2.0;
    p.vz = (Math.random() - 0.5) * 2.2;
    p.life = 0;
    p.maxLife = 1.4 + Math.random() * 0.9;
    p.startScale = 1.6 + Math.random() * 1.1;
    p.maxOpacity = 0.65;
    p.growRate = 3.2;
    p.sprite.scale.set(p.startScale, p.startScale, 1);
    p.sprite.visible = true;
    (p.sprite.material as THREE.SpriteMaterial).opacity = p.maxOpacity;
  }

  public spawnCrashExplosion(x: number, y: number, z: number, intensity: number): void {
    const scaleBoost = Math.min(2.2, 0.9 + intensity * 0.045);

    // 1. Massive shower of 55 bright sparks
    for (let i = 0; i < 55; i++) {
      const sp = this.sparkPool[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparkPool.length;
      sp.mesh.position.set(x + (Math.random() - 0.5) * 1.4, y + 0.7 + Math.random() * 0.7, z + (Math.random() - 0.5) * 1.4);
      const speed = (14 + Math.random() * 22) * scaleBoost;
      const a = Math.random() * Math.PI * 2;
      sp.vx = Math.cos(a) * speed;
      sp.vy = 5.0 + Math.random() * 12.0 * scaleBoost;
      sp.vz = Math.sin(a) * speed;
      sp.life = 0;
      sp.maxLife = 0.45 + Math.random() * 0.55;
      sp.mesh.visible = true;
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = 1;
    }

    // 2. 24 tumbling 3D debris chunks
    for (let i = 0; i < 24; i++) {
      const db = this.debrisPool[this.debrisCursor];
      this.debrisCursor = (this.debrisCursor + 1) % this.debrisPool.length;
      db.mesh.position.set(x + (Math.random() - 0.5) * 1.6, y + 0.85, z + (Math.random() - 0.5) * 1.6);
      const a = Math.random() * Math.PI * 2;
      const spd = (8 + Math.random() * 18) * scaleBoost;
      db.vx = Math.cos(a) * spd;
      db.vy = 6.5 + Math.random() * 11.0 * scaleBoost;
      db.vz = Math.sin(a) * spd;
      db.rx = (Math.random() - 0.5) * 16;
      db.ry = (Math.random() - 0.5) * 16;
      db.rz = (Math.random() - 0.5) * 16;
      db.life = 0;
      db.maxLife = 1.8 + Math.random() * 0.8;
      db.groundY = y + 0.1;
      db.mesh.scale.setScalar(0.7 + Math.random() * 1.1);
      db.mesh.visible = true;
    }

    // 3. Expanding ground shockwave ring
    const sw = this.shockwavePool[this.shockwaveCursor];
    this.shockwaveCursor = (this.shockwaveCursor + 1) % this.shockwavePool.length;
    sw.mesh.position.set(x, y + 0.18, z);
    sw.mesh.scale.setScalar(1);
    sw.life = 0;
    sw.maxLife = 0.48;
    sw.maxScale = 9.5 * scaleBoost;
    sw.mesh.visible = true;
    (sw.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9;

    // 4. Bright impact flash sphere
    this.flashSphere.position.set(x, y + 0.9, z);
    this.flashSphere.scale.setScalar(1.2 * scaleBoost);
    this.flashSphere.visible = true;
    this.flashLife = 0.24;

    // 5. Billowing dark smoke plumes
    for (let i = 0; i < 10; i++) {
      this.spawnDarkSmoke(x + (Math.random() - 0.5) * 2.2, y + 0.4, z + (Math.random() - 0.5) * 2.2);
    }
  }

  public update(dt: number, t: CarTelemetry): void {
    const cos = Math.cos(t.heading);
    const sin = Math.sin(t.heading);
    const fwdX = sin;
    const fwdZ = cos;
    const leftX = cos;
    const leftZ = -sin;

    const rearOffsetZ = -1.36;
    const trackHalf = 0.89;
    const curL = new THREE.Vector3(
      t.x + fwdX * rearOffsetZ + leftX * trackHalf,
      t.y + 0.065,
      t.z + fwdZ * rearOffsetZ + leftZ * trackHalf
    );
    const curR = new THREE.Vector3(
      t.x + fwdX * rearOffsetZ - leftX * trackHalf,
      t.y + 0.065,
      t.z + fwdZ * rearOffsetZ - leftZ * trackHalf
    );

    const driftIntensity = t.isDrifting ? THREE.MathUtils.clamp((t.driftAngleDeg - 10) / 40, 0, 1) : 0;
    const leaveSkids = t.isDrifting || (t.brakeLight && t.speedKmh > 75);
    if (leaveSkids && this.lastRearL && this.lastRearR) {
      if (this.lastRearL.distanceTo(curL) > 0.25 && this.lastRearL.distanceTo(curL) < 5) {
        const skidHalfW = 0.16 + driftIntensity * 0.10;
        this.pushSkidQuad(this.lastRearL, curL, leftX, leftZ, skidHalfW);
        this.pushSkidQuad(this.lastRearR, curR, leftX, leftZ, skidHalfW);
        this.lastRearL.copy(curL);
        this.lastRearR.copy(curR);
      }
    } else if (leaveSkids) {
      this.lastRearL = curL.clone();
      this.lastRearR = curR.clone();
    } else {
      this.lastRearL = null;
      this.lastRearR = null;
    }

    if (t.isDrifting && t.speedKmh > 25) {
      this.smokeTimer += dt;
      const smokeInterval = 0.028 - driftIntensity * 0.013;
      if (this.smokeTimer > smokeInterval) {
        this.smokeTimer = 0;
        this.spawnSmoke(curL, fwdX, fwdZ, driftIntensity);
        this.spawnSmoke(curR, fwdX, fwdZ, driftIntensity);
      }
    }

    this.updateSmokeArray(this.smokePool, dt);
    this.updateSmokeArray(this.darkSmokePool, dt);

    // Update Sparks
    for (const sp of this.sparkPool) {
      if (!sp.mesh.visible) continue;
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        sp.mesh.visible = false;
        continue;
      }
      sp.vy -= 22 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      sp.mesh.lookAt(
        sp.mesh.position.x + sp.vx,
        sp.mesh.position.y + sp.vy,
        sp.mesh.position.z + sp.vz
      );
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - sp.life / sp.maxLife;
    }

    // Update Tumbling 3D Debris
    for (const db of this.debrisPool) {
      if (!db.mesh.visible) continue;
      db.life += dt;
      if (db.life >= db.maxLife) {
        db.mesh.visible = false;
        continue;
      }
      db.vy -= 24 * dt;
      db.mesh.position.x += db.vx * dt;
      db.mesh.position.y += db.vy * dt;
      db.mesh.position.z += db.vz * dt;
      if (db.mesh.position.y < db.groundY) {
        db.mesh.position.y = db.groundY;
        db.vy = Math.abs(db.vy) * 0.42;
        db.vx *= 0.72;
        db.vz *= 0.72;
      }
      db.mesh.rotation.x += db.rx * dt;
      db.mesh.rotation.y += db.ry * dt;
      db.mesh.rotation.z += db.rz * dt;
    }

    // Update Shockwave Rings
    for (const sw of this.shockwavePool) {
      if (!sw.mesh.visible) continue;
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        sw.mesh.visible = false;
        continue;
      }
      const p = sw.life / sw.maxLife;
      const sc = 1 + p * sw.maxScale;
      sw.mesh.scale.set(sc, 1, sc);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
    }

    // Update Impact Flash Sphere
    if (this.flashSphere.visible) {
      this.flashLife -= dt;
      if (this.flashLife <= 0) {
        this.flashSphere.visible = false;
      } else {
        const p = this.flashLife / 0.24;
        this.flashSphere.scale.multiplyScalar(1 + dt * 11);
        (this.flashSphere.material as THREE.MeshBasicMaterial).opacity = p * 0.9;
      }
    }
  }

  private updateSmokeArray(pool: SmokeParticle[], dt: number): void {
    for (const p of pool) {
      if (!p.sprite.visible) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.sprite.visible = false;
        continue;
      }
      const prog = p.life / p.maxLife;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const scale = p.startScale * (1 + prog * p.growRate);
      p.sprite.scale.set(scale, scale, 1);
      (p.sprite.material as THREE.SpriteMaterial).opacity = (1 - prog) * p.maxOpacity;
    }
  }

  private spawnSmoke(pos: THREE.Vector3, fwdX: number, fwdZ: number, driftIntensity = 0): void {
    const p = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.smokePool.length;
    p.sprite.position.set(pos.x, pos.y + 0.22, pos.z);
    p.vx = -fwdX * 1.4 + (Math.random() - 0.5) * 1.6;
    p.vy = 0.8 + Math.random() * 0.9;
    p.vz = -fwdZ * 1.4 + (Math.random() - 0.5) * 1.6;
    p.life = 0;
    p.maxLife = 0.68 + driftIntensity * 0.45 + Math.random() * 0.4;
    p.startScale = 0.9 + driftIntensity * 0.7 + Math.random() * 0.45;
    p.maxOpacity = 0.36 + driftIntensity * 0.24;
    p.growRate = 2.8;
    p.sprite.scale.set(p.startScale, p.startScale, 1);
    p.sprite.visible = true;
    (p.sprite.material as THREE.SpriteMaterial).opacity = p.maxOpacity;
  }

  private pushSkidQuad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    leftX: number,
    leftZ: number,
    halfW: number
  ): void {
    const base = this.skidIndex * 18;
    const wx = leftX * halfW;
    const wz = leftZ * halfW;

    this.skidPositions[base + 0] = a.x + wx;
    this.skidPositions[base + 1] = a.y;
    this.skidPositions[base + 2] = a.z + wz;
    this.skidPositions[base + 3] = a.x - wx;
    this.skidPositions[base + 4] = a.y;
    this.skidPositions[base + 5] = a.z - wz;
    this.skidPositions[base + 6] = b.x + wx;
    this.skidPositions[base + 7] = b.y;
    this.skidPositions[base + 8] = b.z + wz;

    this.skidPositions[base + 9] = b.x + wx;
    this.skidPositions[base + 10] = b.y;
    this.skidPositions[base + 11] = b.z + wz;
    this.skidPositions[base + 12] = a.x - wx;
    this.skidPositions[base + 13] = a.y;
    this.skidPositions[base + 14] = a.z - wz;
    this.skidPositions[base + 15] = b.x - wx;
    this.skidPositions[base + 16] = b.y;
    this.skidPositions[base + 17] = b.z - wz;

    this.skidIndex = (this.skidIndex + 1) % this.maxSkids;
    (this.skidMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
