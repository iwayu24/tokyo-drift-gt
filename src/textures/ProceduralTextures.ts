import * as THREE from 'three';
import { WeatherPreset } from '../types';

export interface RoadTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export interface BuildingTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

// Deterministic material grain: stable between loads and screenshots.
function materialRandom(seed: number): () => number {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export class ProceduralTextures {
  private maxAniso: number;
  private pmremGenerator: THREE.PMREMGenerator;
  private envCache = new Map<WeatherPreset, THREE.Texture>();

  public readonly road: RoadTextureSet;
  public readonly crosswalkMap: THREE.CanvasTexture;
  public readonly sidewalkMap: THREE.CanvasTexture;
  public readonly buildingSets: BuildingTextureSet[];
  public readonly neonSigns: THREE.CanvasTexture[];
  public readonly gantrySign: THREE.CanvasTexture;
  public readonly licensePlate: THREE.CanvasTexture;
  public readonly glowSprite: THREE.CanvasTexture;
  public readonly smokeSprite: THREE.CanvasTexture;
  public readonly terrainDetailMap: THREE.CanvasTexture;
  public readonly terrainBumpMap: THREE.CanvasTexture;
  public readonly kerbMap: THREE.CanvasTexture;

  constructor(renderer: THREE.WebGLRenderer) {
    this.maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 16);
    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator.compileEquirectangularShader();

    this.road = this.createRoadTextures();
    this.crosswalkMap = this.createCrosswalkTexture();
    this.sidewalkMap = this.createSidewalkTexture();
    this.buildingSets = [
      this.createSkyscraperFacade('glass-blue'),
      this.createSkyscraperFacade('glass-teal'),
      this.createSkyscraperFacade('tokyo-commercial'),
      this.createSkyscraperFacade('modern-tower'),
    ];
    this.neonSigns = this.createNeonSignTextures();
    this.gantrySign = this.createGantrySignTexture();
    this.licensePlate = this.createLicensePlateTexture();
    this.glowSprite = this.createRadialSprite('rgba(255,220,165,0.9)', 'rgba(255,180,100,0.25)', 'rgba(255,150,70,0)');
    this.smokeSprite = this.createRadialSprite('rgba(230,235,245,0.62)', 'rgba(195,205,220,0.25)', 'rgba(170,180,200,0)');
    const detail = this.createTerrainDetailTextures();
    this.terrainDetailMap = detail.map;
    this.terrainBumpMap = detail.bumpMap;
    this.kerbMap = this.createKerbTexture();
  }

  private configureTex(
    canvas: HTMLCanvasElement,
    srgb: boolean,
    repeatX = 1,
    repeatY = 1,
    wrap = true
  ): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = this.maxAniso;
    if (wrap) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    }
    tex.repeat.set(repeatX, repeatY);
    tex.needsUpdate = true;
    return tex;
  }

  private createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    return [canvas, ctx];
  }

  private createRoadTextures(): RoadTextureSet {
    const size = 512; // Author in the original UV space at double the texel density.
    const [diffCanvas, dCtx] = this.createCanvas(size * 2, size * 2);
    const [roughCanvas, rCtx] = this.createCanvas(size * 2, size * 2);
    const [bumpCanvas, bCtx] = this.createCanvas(size * 2, size * 2);
    const random = materialRandom(150492);
    const pixels = size * 2;
    const asphalt = dCtx.createImageData(pixels, pixels);
    const aggregate = bCtx.createImageData(pixels, pixels);
    const sheen = rCtx.createImageData(pixels, pixels);
    for (let y = 0; y < pixels; y++) {
      const rowWave = Math.sin(y / pixels * Math.PI * 6);
      for (let x = 0; x < pixels; x++) {
        const i = (y * pixels + x) * 4;
        const grain = random();
        const broad = Math.sin(x / pixels * Math.PI * 8 + rowWave);
        const stone = grain > 0.95 ? 11 + random() * 24 : 0;
        const tone = Math.round(37 + 3.5 * broad + (grain - 0.5) * 17 + stone);
        asphalt.data[i] = tone;
        asphalt.data[i + 1] = tone + 2;
        asphalt.data[i + 2] = tone + 5;
        asphalt.data[i + 3] = 255;
        const height = Math.round(115 + grain * 24 + stone);
        aggregate.data[i] = aggregate.data[i + 1] = aggregate.data[i + 2] = height;
        aggregate.data[i + 3] = 255;
        const rough = Math.round(155 + random() * 38 + broad * 6);
        sheen.data[i] = sheen.data[i + 1] = sheen.data[i + 2] = rough;
        sheen.data[i + 3] = 255;
      }
    }
    dCtx.putImageData(asphalt, 0, 0);
    bCtx.putImageData(aggregate, 0, 0);
    rCtx.putImageData(sheen, 0, 0);
    for (const ctx of [dCtx, rCtx, bCtx]) ctx.scale(2, 2);

    // Hairline repair seams and subtle tar patches interrupt the uniform base.
    for (const fromX of [54, 137, 337, 458]) {
      const fromY = 55 + random() * 300;
      dCtx.beginPath();
      dCtx.moveTo(fromX, fromY);
      for (let k = 1; k <= 5; k++) {
        dCtx.lineTo(fromX + k * 3 + random() * 6, fromY + k * 7 + random() * 5);
      }
      dCtx.strokeStyle = 'rgba(84,88,96,.25)';
      dCtx.lineWidth = 1.45;
      dCtx.stroke();
      dCtx.strokeStyle = 'rgba(12,15,20,.48)';
      dCtx.lineWidth = 0.55;
      dCtx.stroke();
    }

    // Subtle tire wear tracks along 4 lanes
    const laneXs = [size * 0.16, size * 0.36, size * 0.64, size * 0.84];
    for (const lx of laneXs) {
      const grad = dCtx.createLinearGradient(lx - 24, 0, lx + 24, 0);
      grad.addColorStop(0, 'rgba(10,12,16,0)');
      grad.addColorStop(0.5, 'rgba(10,12,16,0.34)');
      grad.addColorStop(1, 'rgba(10,12,16,0)');
      dCtx.fillStyle = grad;
      dCtx.fillRect(lx - 24, 0, 48, size);

      // Slight sheen on worn tracks
      const rGrad = rCtx.createLinearGradient(lx - 22, 0, lx + 22, 0);
      rGrad.addColorStop(0, 'rgba(70,70,70,0)');
      rGrad.addColorStop(0.5, 'rgba(70,70,70,0.45)');
      rGrad.addColorStop(1, 'rgba(70,70,70,0)');
      rCtx.fillStyle = rGrad;
      rCtx.fillRect(lx - 22, 0, 44, size);
    }

    // Wet reflective puddle patches in roughness map (dark = glossy)
    for (let i = 0; i < 20; i++) {
      const px = random() * size;
      const py = random() * size;
      const rx = 28 + random() * 68;
      const ry = 40 + random() * 90;
      const grad = rCtx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
      grad.addColorStop(0, 'rgba(18,18,18,0.92)');
      grad.addColorStop(0.55, 'rgba(38,38,38,0.62)');
      grad.addColorStop(1, 'rgba(180,180,180,0)');
      rCtx.fillStyle = grad;
      rCtx.beginPath();
      rCtx.ellipse(px, py, rx, ry, random() * Math.PI, 0, Math.PI * 2);
      rCtx.fill();
    }

    // Curb edge white lines
    dCtx.fillStyle = 'rgba(232,236,242,0.88)';
    dCtx.fillRect(14, 0, 6, size);
    dCtx.fillRect(size - 20, 0, 6, size);

    // Double yellow Japanese center line
    dCtx.fillStyle = '#e5a922';
    dCtx.fillRect(size * 0.5 - 7, 0, 4, size);
    dCtx.fillRect(size * 0.5 + 3, 0, 4, size);

    // Dashed lane dividers
    dCtx.fillStyle = 'rgba(236,240,248,0.84)';
    for (let y = 18; y < size; y += 64) {
      dCtx.fillRect(size * 0.26 - 2, y, 4, 34);
      dCtx.fillRect(size * 0.74 - 2, y, 4, 34);
    }

    return {
      map: this.configureTex(diffCanvas, true),
      roughnessMap: this.configureTex(roughCanvas, false),
      bumpMap: this.configureTex(bumpCanvas, false),
    };
  }

  private createCrosswalkTexture(): THREE.CanvasTexture {
    const size = 512;
    const [canvas, ctx] = this.createCanvas(size, size);
    ctx.fillStyle = '#1f232c';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 6000; i++) {
      const v = 24 + Math.floor(Math.random() * 20);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }

    // Zebra crosswalk bands around the 4 sides of intersection square
    ctx.fillStyle = 'rgba(238,242,248,0.86)';
    const bandLen = 58;
    const stripeW = 20;
    const step = 40;
    for (let i = 52; i <= size - 72; i += step) {
      ctx.fillRect(i, 12, stripeW, bandLen);
      ctx.fillRect(i, size - 12 - bandLen, stripeW, bandLen);
      ctx.fillRect(12, i, bandLen, stripeW);
      ctx.fillRect(size - 12 - bandLen, i, bandLen, stripeW);
    }

    // Subtle stop lines
    ctx.fillStyle = 'rgba(235,238,245,0.65)';
    ctx.fillRect(42, 82, size * 0.44, 6);
    ctx.fillRect(size * 0.52, size - 88, size * 0.44, 6);
    ctx.fillRect(82, size * 0.52, 6, size * 0.44);
    ctx.fillRect(size - 88, 42, 6, size * 0.44);

    return this.configureTex(canvas, true, 1, 1, false);
  }

  private createSidewalkTexture(): THREE.CanvasTexture {
    const size = 512;
    const [canvas, ctx] = this.createCanvas(size, size);
    ctx.fillStyle = '#5a606d';
    ctx.fillRect(0, 0, size, size);

    // Paver grid
    const tile = 64;
    for (let y = 0; y < size; y += tile) {
      for (let x = 0; x < size; x += tile) {
        const shade = 84 + Math.floor(Math.random() * 18);
        ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
        ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      }
    }

    // Japanese yellow tactile paving strip near border
    ctx.fillStyle = '#d9b526';
    ctx.fillRect(0, 14, size, 22);
    ctx.fillStyle = '#b99618';
    for (let x = 6; x < size; x += 14) {
      ctx.fillRect(x, 18, 6, 14);
    }

    return this.configureTex(canvas, true, 6, 6);
  }

  private createSkyscraperFacade(
    style: 'glass-blue' | 'glass-teal' | 'tokyo-commercial' | 'modern-tower'
  ): BuildingTextureSet {
    const w = 512;
    const h = 512;
    const [dCanvas, dCtx] = this.createCanvas(w * 2, h * 2);
    const [eCanvas, eCtx] = this.createCanvas(w * 2, h * 2);
    const [rCanvas, rCtx] = this.createCanvas(w * 2, h * 2);
    for (const ctx of [dCtx, eCtx, rCtx]) ctx.scale(2, 2);
    const random = materialRandom({ 'glass-blue': 112, 'glass-teal': 381, 'tokyo-commercial': 793, 'modern-tower': 3821 }[style]);

    const isGlass = style === 'glass-blue' || style === 'glass-teal';
    dCtx.fillStyle =
      style === 'glass-blue'
        ? '#121c2e'
        : style === 'glass-teal'
          ? '#10222b'
          : style === 'tokyo-commercial'
            ? '#2a2e38'
            : '#222631';
    dCtx.fillRect(0, 0, w, h);

    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, w, h);

    rCtx.fillStyle = isGlass ? '#454545' : '#b8b8b8';
    rCtx.fillRect(0, 0, w, h);

    const cols = style === 'tokyo-commercial' ? 8 : 12;
    const rows = style === 'tokyo-commercial' ? 10 : 16;
    const cellW = w / cols;
    const cellH = h / rows;

    for (let r = 0; r < rows; r++) {
      const floorLitBias = 0.25 + random() * 0.55;
      for (let c = 0; c < cols; c++) {
        const padX = isGlass ? 3 : 5;
        const padY = isGlass ? 4 : 6;
        const wx = c * cellW + padX;
        const wy = r * cellH + padY;
        const ww = cellW - padX * 2;
        const wh = cellH - padY * 2;

        // Window glass roughness (glossy)
        rCtx.fillStyle = '#242424';
        rCtx.fillRect(wx, wy, ww, wh);

        const lit = random() < floorLitBias;
        if (lit) {
          const warm = random() < 0.62;
          const tint = warm
            ? `rgb(${235 + Math.floor(random() * 20)}, ${195 + Math.floor(random() * 35)}, ${135 + Math.floor(random() * 45)})`
            : `rgb(${170 + Math.floor(random() * 40)}, ${220 + Math.floor(random() * 30)}, 255)`;
          const brightness = 0.45 + random() * 0.55;
          dCtx.fillStyle = tint;
          dCtx.globalAlpha = 0.65 * brightness;
          dCtx.fillRect(wx, wy, ww, wh);
          dCtx.globalAlpha = 1;

          eCtx.fillStyle = tint;
          eCtx.globalAlpha = brightness;
          eCtx.fillRect(wx, wy, ww, wh);
          eCtx.globalAlpha = 1;

          // Subtle blinds/desk silhouette
          eCtx.fillStyle = 'rgba(0,0,0,0.28)';
          eCtx.fillRect(wx, wy + wh * 0.68, ww, wh * 0.32);
        } else {
          dCtx.fillStyle = isGlass ? '#1b2c44' : '#161b24';
          dCtx.fillRect(wx, wy, ww, wh);
        }

        // Mullions, pane reflections and sill highlights survive oblique viewing.
        const pane = dCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        pane.addColorStop(0, 'rgba(156,199,243,.25)');
        pane.addColorStop(.42, 'rgba(161,200,236,.05)');
        pane.addColorStop(1, 'rgba(1,5,15,.40)');
        dCtx.fillStyle = pane;
        dCtx.fillRect(wx, wy, ww, wh);
        dCtx.fillStyle = 'rgba(10,18,32,.65)';
        dCtx.fillRect(wx + ww * .57, wy, .75, wh);
        dCtx.fillStyle = 'rgba(170,207,230,.35)';
        dCtx.fillRect(wx, wy, ww, .65);
        if (lit && random() < .35) {
          for (let slat = 2.5; slat < wh * .46; slat += 2.4) {
            eCtx.fillStyle = 'rgba(22,25,32,.32)';
            eCtx.fillRect(wx + 1, wy + slat, ww - 2, .65);
          }
        }
      }
      // Horizontal floor spandrel band
      dCtx.fillStyle = isGlass ? '#0d131f' : '#1b1f27';
      dCtx.fillRect(0, r * cellH, w, isGlass ? 3 : 5);
    }

    return {
      map: this.configureTex(dCanvas, true),
      emissiveMap: this.configureTex(eCanvas, true),
      roughnessMap: this.configureTex(rCanvas, false),
    };
  }

  private createNeonSignTextures(): THREE.CanvasTexture[] {
    const specs = [
      { bg: '#150826', border: '#ff2e88', text: '東京ナイト', sub: 'TOKYO DRIVE', fg: '#ff70b8' },
      { bg: '#071b2e', border: '#00e5ff', text: '深夜珈琲館', sub: 'OPEN 24H', fg: '#7df4ff' },
      { bg: '#260c08', border: '#ff6a1a', text: '極上ラーメン', sub: 'SHINJUKU', fg: '#ffbb66' },
      { bg: '#0a231c', border: '#2aff9d', text: '電脳街・秋葉', sub: 'CYBER DISTRICT', fg: '#88ffd0' },
      { bg: '#141936', border: '#7b7dff', text: '首都高 P7', sub: 'PARKING', fg: '#c4c8ff' },
    ];

    return specs.map((s) => {
      const [canvas, ctx] = this.createCanvas(512, 192);
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, 0, 512, 192);

      ctx.strokeStyle = s.border;
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, 492, 172);

      ctx.shadowColor = s.border;
      ctx.shadowBlur = 18;
      ctx.fillStyle = s.fg;
      ctx.textAlign = 'center';
      ctx.font = 'bold 62px sans-serif';
      ctx.fillText(s.text, 256, 102);

      ctx.font = 'bold 26px monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(s.sub, 256, 152);

      return this.configureTex(canvas, true, 1, 1, false);
    });
  }

  private createGantrySignTexture(): THREE.CanvasTexture {
    const [canvas, ctx] = this.createCanvas(1024, 256);
    ctx.fillStyle = '#0c5c36';
    ctx.fillRect(0, 0, 1024, 256);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 996, 228);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('↑  渋谷  新宿  銀座', 54, 108);

    ctx.font = 'bold 34px monospace';
    ctx.fillStyle = '#d4f5e2';
    ctx.fillText('SHIBUYA  /  SHINJUKU  /  GINZA    C1 LOOP', 58, 172);

    ctx.fillStyle = '#f2b705';
    ctx.fillRect(830, 48, 130, 68);
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 40px monospace';
    ctx.fillText('C1', 870, 96);

    return this.configureTex(canvas, true, 1, 1, false);
  }

  private createLicensePlateTexture(): THREE.CanvasTexture {
    const [canvas, ctx] = this.createCanvas(256, 128);
    ctx.fillStyle = '#f4f7f4';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#1a5c32';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 244, 116);

    ctx.fillStyle = '#124f29';
    ctx.textAlign = 'center';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('品川 300', 128, 42);
    ctx.font = 'bold 54px monospace';
    ctx.fillText('そ 77-77', 128, 102);

    return this.configureTex(canvas, true, 1, 1, false);
  }

  private createTerrainDetailTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
    const size = 512;
    const [dCanvas, dCtx] = this.createCanvas(size, size);
    const [bCanvas, bCtx] = this.createCanvas(size, size);

    dCtx.fillStyle = '#e8ece6';
    dCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Organic rock/grass/sand micro-patches
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 6 + Math.random() * 24;
      const v = 195 + Math.floor(Math.random() * 55);
      dCtx.fillStyle = `rgba(${v},${v},${v},0.16)`;
      dCtx.beginPath();
      dCtx.arc(x, y, r, 0, Math.PI * 2);
      dCtx.fill();

      const bv = 90 + Math.floor(Math.random() * 80);
      bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.22)`;
      bCtx.beginPath();
      bCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Fine mineral speckle
    for (let i = 0; i < 12000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const v = 170 + Math.floor(Math.random() * 80);
      dCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
      dCtx.fillRect(x, y, 2, 2);

      const bv = 80 + Math.floor(Math.random() * 95);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, 2, 2);
    }

    return {
      map: this.configureTex(dCanvas, true, 52, 52),
      bumpMap: this.configureTex(bCanvas, false, 52, 52),
    };
  }

  private createKerbTexture(): THREE.CanvasTexture {
    const [canvas, ctx] = this.createCanvas(128, 256);
    ctx.fillStyle = '#d9222a';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#f2f5f8';
    ctx.fillRect(0, 128, 128, 128);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, 0, 18, 256);
    return this.configureTex(canvas, true, 1, 1);
  }

  private createRadialSprite(c0: string, c1: string, c2: string): THREE.CanvasTexture {
    const size = 128;
    const [canvas, ctx] = this.createCanvas(size, size);
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0, c0);
    grad.addColorStop(0.45, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return this.configureTex(canvas, true, 1, 1, false);
  }

  public getEnvironmentMap(preset: WeatherPreset): THREE.Texture {
    const cached = this.envCache.get(preset);
    if (cached) return cached;

    const w = 512;
    const h = 256;
    const [canvas, ctx] = this.createCanvas(w, h);

    const palettes: Record<
      WeatherPreset,
      { zenith: string; mid: string; horizon: string; ground: string; sunColor: string; sunY: number; neonGlow: number }
    > = {
      twilight: {
        zenith: '#091028',
        mid: '#1f2b54',
        horizon: '#ff7a4d',
        ground: '#12151f',
        sunColor: 'rgba(255,155,90,0.9)',
        sunY: 0.49,
        neonGlow: 0.85,
      },
      rain: {
        zenith: '#050814',
        mid: '#0e172c',
        horizon: '#1e3556',
        ground: '#0a0d16',
        sunColor: 'rgba(90,175,255,0.45)',
        sunY: 0.45,
        neonGlow: 1.0,
      },
      sunset: {
        zenith: '#1c2b56',
        mid: '#a64d59',
        horizon: '#ffb86c',
        ground: '#241a18',
        sunColor: 'rgba(255,220,145,0.95)',
        sunY: 0.47,
        neonGlow: 0.45,
      },
      noon: {
        zenith: '#2864b8',
        mid: '#6ea8e6',
        horizon: '#d8eafc',
        ground: '#343942',
        sunColor: 'rgba(255,252,235,0.95)',
        sunY: 0.25,
        neonGlow: 0.1,
      },
    };

    const p = palettes[preset];
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, p.zenith);
    skyGrad.addColorStop(0.32, p.mid);
    skyGrad.addColorStop(0.5, p.horizon);
    skyGrad.addColorStop(0.54, p.ground);
    skyGrad.addColorStop(1, '#090b10');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Sun / glow lobe
    const sunX = w * 0.35;
    const sunY = h * p.sunY;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 110);
    sunGrad.addColorStop(0, p.sunColor);
    sunGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h);

    // City skyline neon reflection band along the horizon for crisp car clearcoat reflections
    if (p.neonGlow > 0.1) {
      const colors = ['#ff3e8a', '#00e5ff', '#ffaa44', '#7a7dff', '#ffffff'];
      for (let i = 0; i < 65; i++) {
        ctx.fillStyle = colors[i % colors.length];
        ctx.globalAlpha = (0.18 + Math.random() * 0.42) * p.neonGlow;
        const bw = 3 + Math.random() * 8;
        const bh = 6 + Math.random() * 20;
        ctx.fillRect(Math.random() * w, h * 0.5 - bh, bw, bh);
      }
      ctx.globalAlpha = 1;
    }

    const eqTex = new THREE.CanvasTexture(canvas);
    eqTex.mapping = THREE.EquirectangularReflectionMapping;
    eqTex.colorSpace = THREE.SRGBColorSpace;
    const envRT = this.pmremGenerator.fromEquirectangular(eqTex);
    eqTex.dispose();

    this.envCache.set(preset, envRT.texture);
    return envRT.texture;
  }

  public dispose(): void {
    this.pmremGenerator.dispose();
    this.envCache.forEach((t) => t.dispose());
  }
}
