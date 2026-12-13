import * as THREE from 'three';

interface StreetSink {
  root: THREE.Group;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

type Tile = readonly [x: number, y: number, width: number, height: number];
const SIZE = 1024;
const cover: Tile = [0, 0, 256, 256];
const drain: Tile = [256, 0, 256, 256];
const patch: Tile = [512, 0, 512, 256];
const stop: Tile = [0, 256, 1024, 64];
const seams: Tile[] = [[0, 320, 512, 256], [512, 320, 512, 256]];
const tracks: Tile = [0, 576, 1024, 448];

// Author the decals once, without network, global random state or per-car textures.
function streetAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext('2d')!;
  let seed = 5072;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const circle = (radius: number, color: string) => {
    c.beginPath();
    c.arc(0, 0, radius, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  };

  // Cast iron lid: concentric lips, waffle tread and a pair of lifting eyes.
  c.save();
  c.translate(128, 128);
  circle(119, '#14171b'); circle(111, '#6d6c66'); circle(107, '#222427'); circle(99, '#474949');
  c.save();
  c.beginPath(); c.arc(0, 0, 93, 0, Math.PI * 2); c.clip();
  c.rotate(Math.PI / 4);
  for (let i = -96; i <= 96; i += 14) {
    c.fillStyle = '#232629';
    c.fillRect(i, -96, 5, 192); c.fillRect(-96, i, 192, 5);
    c.fillStyle = '#77766c';
    c.fillRect(i + 5, -96, 1.7, 192); c.fillRect(-96, i + 5, 192, 1.7);
  }
  c.restore();
  circle(34, '#232529'); circle(29, '#676760'); circle(25, '#393a39');
  for (const side of [-1, 1]) {
    c.fillStyle = '#101317';
    c.fillRect(side * 76 - 6, -15, 12, 30);
  }
  c.restore();

  c.fillStyle = '#141719'; c.fillRect(267, 11, 234, 234);
  c.fillStyle = '#797875'; c.fillRect(273, 17, 222, 222);
  c.fillStyle = '#424343'; c.fillRect(276, 21, 216, 216);
  for (let i = 0; i < 10; i++) {
    c.fillStyle = '#121316'; c.fillRect(288 + i * 20, 30, 12, 196);
    c.fillStyle = '#797970'; c.fillRect(300 + i * 20, 30, 2, 196);
  }
  c.fillStyle = '#525352'; c.fillRect(283, 122, 202, 12);

  // Saw-cut repair with a ragged tar perimeter and aggregate trapped in the joint.
  c.beginPath();
  for (let i = 0; i < 100; i++) {
    const t = i % 25 / 25;
    const x = [536 + 457 * t, 993, 993 - 457 * t, 536][Math.floor(i / 25)];
    const y = [27, 27 + 198 * t, 225, 225 - 198 * t][Math.floor(i / 25)];
    c.lineTo(x + rand() * 7, y + rand() * 7);
  }
  c.closePath();
  c.fillStyle = '#1d2025'; c.fill();
  c.strokeStyle = '#101216'; c.lineWidth = 7; c.stroke();
  c.fillStyle = 'rgba(137,135,128,.26)';
  for (let i = 0; i < 4000; i++) c.fillRect(539 + rand() * 456, 29 + rand() * 197, 1 + rand() * 2, 1.6);

  c.fillStyle = '#bcbdb9'; c.fillRect(12, 265, 1000, 46);
  c.save();
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 750; i++) {
    const x = 12 + rand() * 999;
    const y = i % 3 ? (i % 2 ? 261 : 304) : 268 + rand() * 40;
    c.fillRect(x, y, 1 + rand() * 8, 1 + rand() * 8);
  }
  c.restore();

  c.lineJoin = c.lineCap = 'round';
  for (const [x, y] of seams) {
    c.beginPath();
    for (let i = 0; i <= 34; i++) {
      const u = x + 14 + i * 14;
      const v = y + 100 + Math.sin(i * .38) * 36 + rand() * 28;
      c.lineTo(u, v);
      if (i === 11 || i === 24) {
        c.lineTo(u + 16, v + 24); c.lineTo(u + 10, v + 36);
        c.lineTo(u + 48, v + 65); c.moveTo(u, v);
      }
    }
    c.strokeStyle = '#454549'; c.lineWidth = 8; c.stroke();
    c.strokeStyle = '#101317'; c.lineWidth = 5; c.stroke();
  }

  // Two irregular wet wheel paths with feathered edges, not a solid dark rectangle.
  for (const y of [703, 897]) {
    for (let i = 0; i < 75; i++) {
      const x = 90 + rand() * 844;
      const cy = y + Math.sin(x * .008) * 11 + rand() * 16 - 8;
      const radius = 21 + rand() * 48;
      const grad = c.createRadialGradient(x, cy, 0, x, cy, radius);
      grad.addColorStop(0, 'rgba(15,24,35,.55)');
      grad.addColorStop(1, 'rgba(15,24,35,0)');
      c.fillStyle = grad;
      c.fillRect(x - radius, cy - radius, radius * 2, radius * 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Two indexed batches per city, with a shared atlas and no dynamic geometry.
class Decals {
  private readonly xyz: number[] = [];
  private readonly uv: number[] = [];
  private readonly indices: number[] = [];

  add(tile: Tile, x: number, y: number, z: number, w: number, h: number, angle: number) {
    const [u, v, tw, th] = tile;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const n = this.xyz.length / 3;
    for (const [a, b] of [[0, 0], [0, 1], [1, 1], [1, 0]]) {
      const dx = (a - .5) * w, dz = (b - .5) * h;
      this.xyz.push(x + dx * cos - dz * sin, y, z + dx * sin + dz * cos);
      this.uv.push((u + a * tw) / SIZE, 1 - (v + b * th) / SIZE);
    }
    this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }

  finish(sink: StreetSink, mat: THREE.MeshStandardMaterial, name: string) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.name = name;
    mesh.receiveShadow = true;
    sink.root.add(mesh);
    sink.materials.push(mat);
    sink.geometries.push(geometry);
    return mesh;
  }
}

export function buildStreetDetails(
  sink: StreetSink, centers: number[], roadWidth: number, asphalt: THREE.MeshStandardMaterial, ginza: boolean,
): () => void {
  const surface = new Decals(), wet = new Decals();
  const half = roadWidth / 2;
  let seed = ginza ? 72341 : 70019;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const road of centers) for (let i = 0; i + 1 < centers.length; i++) {
    // Local u runs across the road, v down the block. Rotate both axes for east-west roads.
    for (const eastWest of [false, true]) {
      const near = centers[i], far = centers[i + 1];
      const facing = eastWest ? -Math.PI / 2 : 0;
      const stamp = (tile: Tile, u: number, v: number, w: number, h: number, rot = 0) => {
        if (Math.hypot(road, v) < 35 + Math.max(w, h) / 2) return; // drift plaza
        const x = eastWest ? v : road + u, z = eastWest ? road - u : v;
        const layer = tile === tracks ? wet : surface;
        layer.add(tile, x, tile === tracks ? .027 : .022, z, w, h, facing + rot);
      };
      for (const sign of [-1, 1]) {
        const end = sign < 0 ? near : far;
        const along = (d: number) => end - sign * (half + d);
        stamp(stop, sign * half * .47, along(1.8), half * .9, .56, sign < 0 ? 0 : Math.PI);
        stamp(drain, sign * (half - .35), along(4 + random() * 8), .53, 1.22);
        stamp(cover, sign * (4.2 + random() * .85), along(13 + random() * 14), .99, .99, random() * Math.PI);
        if (random() < .64) stamp(patch, sign * 8.9, along(26 + random() * 10), 3.7, 1.75, random() * .24 - .12);
        stamp(seams[random() > .5 ? 1 : 0], sign * 3.2, along(35 + random() * 16), 4.6, 2.35, random() * 1.3 - .65);
        for (const lane of [3.35, 8.8]) {
          stamp(tracks, sign * lane, along(29 + random() * 6), 39 + random() * 15, 3.9, Math.PI / 2);
        }
      }
    }
  }
  if (ginza) {
    // Asymmetric repairs visible beside the Ginza start and at the first junction.
    surface.add(cover, 128.2, .024, -18.7, 1.04, 1.04, .31);
    surface.add(seams[0], 132.6, .024, -20.1, 4.55, 2.6, -.43);
    surface.add(patch, 127.7, .024, -25.9, 3.4, 1.85, .08);
    surface.add(cover, 140.3, .025, -3.8, 1.08, 1.08, -.52);
    surface.add(seams[1], 133.1, .025, 2.6, 5.6, 2.6, .45);
  }

  const atlas = streetAtlas();
  const detail = new THREE.MeshStandardMaterial({
    map: atlas, roughness: .68, metalness: .15, alphaTest: .48,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  detail.addEventListener('dispose', () => atlas.dispose());
  const film = new THREE.MeshStandardMaterial({
    map: atlas, transparent: true, depthWrite: false, roughness: .09, metalness: .36,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  surface.finish(sink, detail, 'Street repairs and ironwork');
  const sheen = wet.finish(sink, film, 'Rain wheel tracks');
  const refresh = () => {
    const rain = THREE.MathUtils.clamp((.38 - asphalt.roughness) / .24, 0, 1);
    sheen.visible = rain > .01;
    film.opacity = rain * .68;
    detail.roughness = .68 - rain * .39;
    detail.color.copy(asphalt.color);
  };
  refresh();
  return refresh;
}
