import * as THREE from 'three';
import { landmarkAt, loadBlenderBuildings } from './BlenderBuildings.ts';
import { buildStorefront, SHOP_CEILING, type StorefrontPalette } from './Storefront.ts';

export type Quarter = 'brick' | 'office' | 'retail' | 'laneways' | 'terraces';
type Lot = { x: number; z: number; w: number; d: number; roadX: -1 | 1; roadZ: -1 | 1 };
type Sink = {
  root: THREE.Group;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  emissives: THREE.MeshStandardMaterial[];
};
type Stamp = [x: number, y: number, z: number, w: number, h: number, d: number, yaw: number];
type Batch = { geometry: THREE.BufferGeometry; material: THREE.Material; shadows: boolean; stamps: Stamp[]; fallback: Stamp[] };

export function districtAt(x: number, z: number, ginza: boolean): Quarter {
  if (ginza) {
    if (x > 25 && x < 245 && Math.abs(z) < 235) return 'retail';
    return z > 100 ? 'terraces' : x < -80 ? 'laneways' : 'office';
  }
  if (Math.abs(x) < 115 && z > -20 && z < 215) return 'brick';
  return z > 235 ? 'terraces' : x < -100 ? 'laneways' : 'office';
}

export function lotsForBlock(minX: number, maxX: number, minZ: number, maxZ: number): Lot[] {
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const w = (maxX - minX) / 2, d = (maxZ - minZ) / 2;
  if (w < 15 || d < 15) return [];
  return ([-1, 1] as const).flatMap(roadX => ([-1, 1] as const).map(roadZ => ({
    x: cx + roadX * w / 2, z: cz + roadZ * d / 2, w, d, roadX, roadZ,
  })));
}

export class CityArchitecture {
  private readonly cube = new THREE.BoxGeometry();
  private readonly chamfer = new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1);
  private readonly cone = new THREE.ConeGeometry(0.5, 1, 4);
  private readonly signPlane = new THREE.PlaneGeometry();
  private readonly arrow = this.makeArrow();
  private readonly arch = this.makeArch();
  private readonly landmarks: NonNullable<ReturnType<typeof landmarkAt>>[] = [];
  private fallbackLot = false;
  private readonly batches = new Map<string, Batch>();
  private readonly metal: THREE.MeshStandardMaterial;
  private readonly pale: THREE.MeshStandardMaterial;
  private readonly brick: THREE.MeshStandardMaterial;
  private readonly charcoal: THREE.MeshStandardMaterial;
  private readonly shopGlass: THREE.MeshStandardMaterial;
  private readonly boutique?: StorefrontPalette;
  private readonly lamp: THREE.MeshStandardMaterial;
  private readonly cyan: THREE.MeshStandardMaterial;
  private readonly pink: THREE.MeshStandardMaterial;
  private readonly paving: THREE.MeshStandardMaterial;
  private readonly greenery: THREE.MeshStandardMaterial;
  private readonly linePaint: THREE.MeshStandardMaterial;

  private readonly sink: Sink;
  private readonly facades: THREE.MeshStandardMaterial[];
  private readonly signs: THREE.MeshStandardMaterial[];
  private readonly ginza: boolean;

  constructor(sink: Sink, facades: THREE.MeshStandardMaterial[], signs: THREE.MeshStandardMaterial[], ginza: boolean) {
    this.sink = sink;
    this.facades = facades;
    this.signs = signs;
    this.ginza = ginza;
    sink.geometries.push(this.cube, this.chamfer, this.cone, this.signPlane, this.arrow, this.arch);
    this.metal = this.material(0x506074, .38, .68);
    this.pale = this.material(0xb6aca0, .79);
    this.brick = this.material(0x743a30, .92);
    this.charcoal = this.material(0x242833, .67, .15);
    this.shopGlass = this.material(this.ginza ? 0x244965 : 0x2c454a, .27, .38, this.ginza ? 0x28597f : 0x8b5428);
    this.lamp = this.material(0xffd9a3, .6, 0, 0xffad57);
    if (ginza) {
      const glass = this.material(0x9ebacc, .16, .22);
      glass.transparent = true;
      glass.opacity = .18;
      glass.depthWrite = false;
      this.boutique = {
        frame: this.charcoal, metal: this.metal, stone: this.pale, lamp: this.lamp, glass,
        bronze: this.material(0xbf9060, .34, .58),
        leather: this.material(0x89352c, .60),
        linen: this.material(0xe5c7a7, .82, 0, 0x937153),
      };
    }
    this.cyan = this.material(0x468fae, .43, .26, 0x14bde6);
    this.pink = this.material(0x9b5378, .47, .26, 0xfa3186);
    this.paving = this.material(0x7e766b, .89);
    this.greenery = this.material(0x3f6447, .94);
    this.linePaint = this.material(0xcbd0d5, .92);
  }

  private material(color: number, roughness: number, metalness = 0, emissive?: number) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive: emissive ?? 0x000000, emissiveIntensity: 1 });
    this.sink.materials.push(mat);
    if (emissive !== undefined) this.sink.emissives.push(mat);
    return mat;
  }

  private stamp(mat: THREE.Material, x: number, y: number, z: number,
                w: number, h: number, d: number, yaw = 0, shadows = false, geo: THREE.BufferGeometry = this.cube) {
    // Group repeated details by geometry/material. Large masses cast shadows, small trim does not.
    const key = `${geo.id}:${mat.id}:${shadows}`;
    let b = this.batches.get(key);
    if (!b) {
      b = { geometry: geo, material: mat, shadows, stamps: [], fallback: [] };
      this.batches.set(key, b);
    }
    (this.fallbackLot ? b.fallback : b.stamps).push([x, y, z, w, h, d, yaw]);
  }

  public block(minX: number, maxX: number, minZ: number, maxZ: number) {
    const centerX = (minX + maxX) / 2, centerZ = (minZ + maxZ) / 2;
    const style = districtAt(centerX, centerZ, this.ginza);
    this.frontage(minX, maxX, minZ, maxZ, style);
    const lots = lotsForBlock(minX, maxX, minZ, maxZ);
    const core = Math.abs(centerX) < 230 && Math.abs(centerZ) < 235;
    // Deliberate landmark lots sit in sight of the spawn and main boulevards.
    const stationSide = style === 'brick' && centerZ > 0 && centerZ < 135 && centerX < 0;
    const ginzaCorner = style === 'retail' && centerX > 136 && centerX < 230 && centerZ < 0 && centerZ > -135;
    lots.forEach((p, i) => {
      const landmark = landmarkAt(p.x, p.z, this.ginza);
      if (landmark) this.landmarks.push(landmark);
      this.fallbackLot = !!landmark;
      const seed = Math.sin(centerX * .138 + centerZ * .073 + i * 2.17) * 17371.587;
      const shape = seed - Math.floor(seed);
      if (stationSide && p.roadX > 0 && p.roadZ > 0) this.station(p);
      else if (ginzaCorner && p.roadX < 0 && p.roadZ < 0) this.retail(p, shape, true);
      else if ((style === 'terraces' && i === 1) || (style !== 'retail' && core && shape < .1)) this.court(p);
      else if (style === 'brick') this.brickBlock(p, shape);
      else if (style === 'retail') this.retail(p, shape, i === 3 && shape > .29);
      else if (style === 'laneways' || style === 'terraces') this.lowRise(p, shape, style === 'terraces');
      else this.office(p, shape);
      this.fallbackLot = false;
    });
  }

  private base(p: Lot, w: number, d: number, h: number, mat: THREE.Material) {
    this.stamp(mat, p.x, .34 + h / 2, p.z, w, h, d, 0, true);
    this.stamp(this.charcoal, p.x, .34 + .28, p.z, w + .09, .56, d + .09);
  }

  private shop(p: Lot, w: number, d: number, accent: THREE.Material, detailed = true) {
    // Two road-facing elevations. Glass, door frames and the canopy are geometry.
    for (const axis of ['x', 'z'] as const) {
      const side = axis === 'z' ? p.roadZ : p.roadX;
      const length = axis === 'z' ? w : d;
      const depth = axis === 'z' ? d : w;
      const stamp = (u: number, h: number, protrude: number, ww: number, hh: number, dd: number, mat: THREE.Material) => {
        if (axis === 'z') this.stamp(mat, p.x + u, h, p.z + side * (depth * .5 + protrude), ww, hh, dd);
        else this.stamp(mat, p.x + side * (depth * .5 + protrude), h, p.z + u, dd, hh, ww);
      };
      stamp(0, 2.48, .07, length * .85, 3.15, .13, this.shopGlass);
      stamp(0, 4.29, .63, length * .9, .28, 1.25, accent);
      stamp(0, 4.12, 1.10, length * .77, .08, .16, this.lamp);
      if (!detailed) continue;
      const bays = Math.min(5, Math.max(2, Math.floor(length / 6)));
      for (let j = 0; j <= bays; j++) {
        stamp(length * (-.43 + j * .86 / bays), 2.48, .18, .18, 3.3, .18, this.charcoal);
      }
    }
  }

  private office(p: Lot, shape: number) {
    const w = p.w * (.64 + shape * .11), d = p.d * .72, podium = 9 + shape * 5;
    const h = 35 + shape * 69 + Math.max(0, 1 - Math.hypot(p.x,p.z) / 450) * 21;
    const mat = this.facades[shape > .55 ? 0 : 1];
    this.base(p,w,d,podium,this.pale);
    this.shop(p,w,d,this.metal);
    this.stamp(mat,p.x, .34 + podium + h / 2, p.z,w*.77,h,d*.76,0,true);
    this.stamp(this.metal,p.x,.7+podium+h,p.z,w*.81,.75,d*.80);
    if (shape > .46) {
      // Set back a second mass instead of stretching the same facade texture taller.
      this.stamp(mat,p.x+w*.10,.7+podium+h+7,p.z-d*.08,w*.43,14,d*.47,0,true);
      this.stamp(this.metal,p.x+w*.10,podium+h+15,p.z-d*.08,w*.47,1,d*.49);
    }
    if (shape > .7) this.stamp(this.metal,p.x+w*.10,podium+h+19,p.z-d*.08,.42,7,.42);
  }

  private brickBlock(p: Lot, shape: number) {
    const w = p.w * .78, d = p.d * .73, h = 13 + shape * 16;
    this.base(p,w,d,6.1,this.brick);
    this.shop(p,w,d,this.charcoal);
    this.stamp(this.facades[2],p.x,6.45+h/2,p.z,w*.94,h,d*.94,0,true);
    for (const y of [6.25, 6.45+h*.58, 6.45+h]) {
      this.stamp(this.pale,p.x,y,p.z,w+.18,.38,d+.18);
    }
    this.stamp(this.charcoal,p.x,6.8+h,p.z,w*.83,.62,d*.83);
    if (shape > .55) this.stamp(this.metal,p.x+w*.12,8+h,p.z,d*.23,2.3,d*.22);
  }

  private station(p: Lot) {
    const w = p.w * .88, d = p.d * .77;
    this.base(p,w,d,8.2,this.brick);
    this.shop(p,w,d,this.charcoal);
    this.stamp(this.brick,p.x,10.1,p.z,w*.90,4.1,d*.88,0,true);
    this.stamp(this.pale,p.x,8.5,p.z,w+.2,.48,d+.2);
    this.stamp(this.pale,p.x,12.15,p.z,w*.94,.42,d*.92);
    for (const axis of ['x', 'z'] as const) {
      const along = axis === 'z' ? w : d;
      const yaw = axis === 'z' ? (p.roadZ === -1 ? Math.PI : 0) : p.roadX * Math.PI / 2;
      for (let i = -3; i <= 3; i++) {
        const u = i * along * .108;
        const x = axis === 'z' ? p.x + u : p.x + p.roadX * (w*.45 + .13);
        const z = axis === 'z' ? p.z + p.roadZ * (d*.44 + .13) : p.z + u;
        this.stamp(this.pale,x,10.15,z,1.95,2.74,1,yaw,false,this.arch);
        this.stamp(this.shopGlass,x+Math.sin(yaw)*.025,10.1,z+Math.cos(yaw)*.025,1.52,2.20,1,yaw,false,this.arch);
      }
    }
    for (const x of [-.34,.34]) {
      this.stamp(this.brick,p.x+w*x,14,p.z+p.roadZ*d*.21,w*.23,7.5,d*.32,0,true);
      this.stamp(this.charcoal,p.x+w*x,21,p.z+p.roadZ*d*.21,w*.37,7.2,d*.49,Math.PI/4,true,this.cone);
    }
    this.stamp(this.shopGlass,p.x,13.6,p.z+p.roadZ*(d*.45+.08),w*.23,2.6,.16);
    this.stamp(this.lamp,p.x,14.15,p.z+p.roadZ*(d*.45+.22),.83,.83,.16,Math.PI/4);
  }

  private retail(p: Lot, shape: number, corner: boolean) {
    const w = p.w * .73, d = p.d * .77, h = 27 + 44 * shape;
    const accent = shape > .46 ? this.cyan : this.pink;
    if (!this.boutique) return;
    this.stamp(this.charcoal,p.x,(8.74 + SHOP_CEILING) / 2,p.z,w,8.74 - SHOP_CEILING,d,0,true);
    buildStorefront(p, w, d, shape, this.boutique, (mat, x, y, z, width, height, depth, round) => {
      this.stamp(mat, x, y, z, width, height, depth, 0, false, round ? this.chamfer : this.cube);
    });
    if (corner) {
      this.stamp(this.facades[1],p.x,8.74+h/2,p.z,w*.96,h,d*.96,Math.PI/12,true,this.chamfer);
      this.stamp(this.metal,p.x,8.94+h,p.z,w,1,d,Math.PI/12,false,this.chamfer);
    } else {
      this.stamp(this.facades[3],p.x,8.74+h/2,p.z,w*.86,h,d*.91,0,true);
      this.stamp(this.charcoal,p.x,9.45+h,p.z,w*.92,1.2,d*.95);
    }
    const ax = p.x+p.roadX*(w*.5+.20), az = p.z+p.roadZ*(d*.5+.20);
    this.stamp(accent,ax,15.9,p.z,.40,17,1.12);
    this.stamp(accent,p.x,14.9,az,1.12,15,.40);
    if (this.signs.length > 0) {
      const sign = this.signs[Math.floor(shape * this.signs.length)];
      const width = Math.min(10,w*.48);
      this.stamp(sign,p.x,8.5,az,width,width*.375,1,p.roadZ === -1 ? Math.PI : 0,false,this.signPlane);
      this.stamp(sign,ax,8.5,p.z,width,width*.375,1,p.roadX*Math.PI/2,false,this.signPlane);
    }
  }

  private lowRise(p: Lot, shape: number, terraced: boolean) {
    // Narrow plots, a recessed upper floor, and balcony lips distinguish quieter blocks.
    const w = p.w * (.55 + shape*.16), d = p.d*.7;
    const h = 10 + shape*13, mat = this.facades[terraced ? 1 : 2];
    this.base(p,w,d,5.2,this.pale);
    this.shop(p,w,d,terraced ? this.metal : this.brick, false);
    this.stamp(mat,p.x,5.54+h/2,p.z,w*.93,h,d*.91,0,true);
    for(let y=7.5;y<h+4.6;y+=3.6) {
      this.stamp(this.paving,p.x,y,p.z+p.roadZ*d*.45,w*.83,.23,1.48);
    }
    this.stamp(this.charcoal,p.x,5.8+h,p.z,w,.55,d);
    this.stamp(this.pale,p.x+w*.14,7.5+h,p.z,w*.45,3.2,d*.53);
  }

  private court(p: Lot) {
    this.stamp(this.paving,p.x,.38,p.z,p.w*.88,.08,p.d*.85);
    for(const u of [-.26,.26]) {
      const x = p.x+p.w*u, z = p.z-p.roadZ*p.d*.14;
      this.stamp(this.pale,x,.63,z,p.w*.29,.52,p.d*.27);
      this.stamp(this.greenery,x,1.01,z,p.w*.25,.45,p.d*.23,0,false,this.chamfer);
      this.stamp(this.charcoal,x,.88,z+p.roadZ*p.d*.17,3.9,.10,.72);
      this.stamp(this.pale,x,.61,z+p.roadZ*p.d*.17,.69,.53,.52);
    }
  }

  private makeArch(): THREE.ShapeGeometry {
    const arch = new THREE.Shape();
    arch.moveTo(-.5,-.5); arch.lineTo(.5,-.5); arch.lineTo(.5,.10);
    arch.quadraticCurveTo(.5,.49,0,.50);
    arch.quadraticCurveTo(-.5,.49,-.5,.10);
    arch.closePath();
    return new THREE.ShapeGeometry(arch, 6);
  }

  private makeArrow(): THREE.ShapeGeometry {
    const mark = new THREE.Shape();
    mark.moveTo(-.09,-.50); mark.lineTo(.09,-.50);
    mark.lineTo(.09,.15); mark.lineTo(.24,.15);
    mark.lineTo(0,.50); mark.lineTo(-.24,.15);
    mark.lineTo(-.09,.15); mark.closePath();
    const g = new THREE.ShapeGeometry(mark);
    g.rotateX(-Math.PI / 2);
    return g;
  }

  private frontage(minX: number, maxX: number, minZ: number, maxZ: number, style: Quarter) {
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const w = maxX-minX, d = maxZ-minZ;
    if (w < 20 || d < 20) return;
    // Stone curb caps with short pedestrian protection near the corners.
    const border = style === 'brick' ? this.paving : this.pale;
    for (const side of [-1,1]) {
      const z = cz + side*(d/2-.22), x = cx + side*(w/2-.22);
      this.stamp(border,cx,.365,z,w,.11,.42);
      this.stamp(border,x,.365,cz,.42,.11,d-.84);
      for (const offset of [-1,1]) {
        for (let j=0;j<3;j++) {
          const xx = cx + offset*(w/2 - 4.5 - 1.75*j);
          const zz = cz + offset*(d/2 - 4.5 - 1.75*j);
          this.stamp(this.metal,xx,.79,z-side*.8,.22,.84,.22,0,false,this.chamfer);
          this.stamp(this.metal,x-side*.8,.79,zz,.22,.84,.22,0,false,this.chamfer);
        }
      }
      // Drain covers remain on the existing sidewalk. No geometry or props alter collision.
      this.stamp(this.charcoal,cx-.20,.426,z-side*.13,1.2,.02,.24);
      this.stamp(this.charcoal,x-side*.13,.426,cz+.20,.24,.02,1.2);
      const planters = style === 'brick' || style === 'retail' ? [-.26,.26] : [0];
      for (const offset of planters) {
        const xx=cx+w*offset, zz=z-side*2.6;
        this.stamp(border,xx,.58,zz,3.3,.46,1.28);
        this.stamp(this.greenery,xx,.91,zz,3.1,.3,1.10,0,false,this.chamfer);
      }
    }
  }

  public carriageway(centers: number[], roadWidth: number) {
    const approach = roadWidth / 2 + 10;
    // Left-hand driving: arrows indicate the direction towards each intersection.
    for (const road of centers) for (let i=0;i<centers.length-1;i++) {
      const low=centers[i]+approach, high=centers[i+1]-approach;
      for (const lane of [3.3,8.4]) {
        this.stamp(this.linePaint,road-lane,.024,low,2.6,1,4.1,0,false,this.arrow);
        this.stamp(this.linePaint,road+lane,.024,high,2.6,1,4.1,Math.PI,false,this.arrow);
        this.stamp(this.linePaint,low,.024,road+lane,2.6,1,4.1,Math.PI/2,false,this.arrow);
        this.stamp(this.linePaint,high,.024,road-lane,2.6,1,4.1,-Math.PI/2,false,this.arrow);
      }
    }
  }

  public flush() {
    const pivot = new THREE.Object3D();
    const fallback: [THREE.InstancedMesh, number][] = [];
    for (const b of this.batches.values()) {
      // Append temporary geometry at the end so loading replaces it by changing
      // instance counts, without re-uploading any vertex data or doubling draw calls.
      const stamps = b.fallback.length ? b.stamps.concat(b.fallback) : b.stamps;
      const mesh = new THREE.InstancedMesh(b.geometry,b.material,stamps.length);
      if (b.fallback.length) fallback.push([mesh, b.stamps.length]);
      stamps.forEach(([x,y,z,w,h,d,yaw],index) => {
        pivot.position.set(x,y,z);
        pivot.rotation.set(0,yaw,0);
        pivot.scale.set(w,h,d);
        pivot.updateMatrix();
        mesh.setMatrixAt(index,pivot.matrix);
      });
      mesh.castShadow=b.shadows;
      mesh.receiveShadow=true;
      mesh.computeBoundingSphere();
      this.sink.root.add(mesh);
    }
    void loadBlenderBuildings(this.sink, this.landmarks, () => {
      for (const [mesh, count] of fallback) {
        mesh.count = count;
        if (!count) mesh.visible = false;
      }
    });
  }
}
