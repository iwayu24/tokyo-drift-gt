import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { WeatherPreset } from '../types';
import { ProceduralTextures } from '../textures/ProceduralTextures';
import { WaterWeatherUniforms } from './WaterSurface';

interface WeatherConfig {
  label: string;
  zenith: THREE.Color;
  horizon: THREE.Color;
  sunGlow: THREE.Color;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  fogColor: THREE.Color;
  fogDensity: number;
  terrainRoughness: number;
  terrainColor: THREE.Color;
  roadRoughness: number;
  roadColor: THREE.Color;
  exposure: number;
  bloomStrength: number;
  bloomThreshold: number;
  nightIntensity: number;
  rainVisible: boolean;
}

const WEATHER_ORDER: WeatherPreset[] = ['sunset', 'twilight', 'rain', 'noon'];

const WEATHER_CONFIGS: Record<WeatherPreset, WeatherConfig> = {
  sunset: {
    label: 'GOLDEN HOUR',
    zenith: new THREE.Color(0x1f386b),
    horizon: new THREE.Color(0xffa75e),
    sunGlow: new THREE.Color(0xffdf9a),
    sunDir: new THREE.Vector3(-0.72, 0.28, 0.64),
    sunColor: new THREE.Color(0xffbe78),
    sunIntensity: 3.1,
    hemiSky: new THREE.Color(0x8aa4d6),
    hemiGround: new THREE.Color(0x3f2e28),
    hemiIntensity: 1.15,
    fogColor: new THREE.Color(0x5c4752),
    fogDensity: 0.00105,
    terrainRoughness: 0.82,
    terrainColor: new THREE.Color(0xffffff),
    roadRoughness: 0.56,
    roadColor: new THREE.Color(0xd2c4ba),
    exposure: 1.04,
    bloomStrength: 0.36,
    bloomThreshold: 0.82,
    nightIntensity: 0.48,
    rainVisible: false,
  },
  twilight: {
    label: 'TWILIGHT',
    zenith: new THREE.Color(0x09112b),
    horizon: new THREE.Color(0xe66845),
    sunGlow: new THREE.Color(0xff9a5a),
    sunDir: new THREE.Vector3(-0.55, 0.24, -0.8),
    sunColor: new THREE.Color(0xff9c6b),
    sunIntensity: 2.1,
    hemiSky: new THREE.Color(0x526cb0),
    hemiGround: new THREE.Color(0x1e2436),
    hemiIntensity: 1.02,
    fogColor: new THREE.Color(0x1e253d),
    fogDensity: 0.00145,
    terrainRoughness: 0.72,
    terrainColor: new THREE.Color(0xd2dbee),
    roadRoughness: 0.38,
    roadColor: new THREE.Color(0xb6c0d4),
    exposure: 1.08,
    bloomStrength: 0.42,
    bloomThreshold: 0.84,
    nightIntensity: 1.0,
    rainVisible: false,
  },
  rain: {
    label: 'MIDNIGHT RAIN',
    zenith: new THREE.Color(0x040712),
    horizon: new THREE.Color(0x162944),
    sunGlow: new THREE.Color(0x4aa8ff),
    sunDir: new THREE.Vector3(0.4, 0.65, -0.6),
    sunColor: new THREE.Color(0x88b8ff),
    sunIntensity: 1.4,
    hemiSky: new THREE.Color(0x2d4a75),
    hemiGround: new THREE.Color(0x121826),
    hemiIntensity: 0.95,
    fogColor: new THREE.Color(0x0c1426),
    fogDensity: 0.0022,
    terrainRoughness: 0.38,
    terrainColor: new THREE.Color(0xa6b8d4),
    roadRoughness: 0.14,
    roadColor: new THREE.Color(0x8ea0ba),
    exposure: 1.08,
    bloomStrength: 0.55,
    bloomThreshold: 0.78,
    nightIntensity: 1.28,
    rainVisible: true,
  },
  noon: {
    label: 'TOKYO NOON',
    zenith: new THREE.Color(0x2364c4),
    horizon: new THREE.Color(0xcce4ff),
    sunGlow: new THREE.Color(0xfffbe8),
    sunDir: new THREE.Vector3(0.42, 0.86, 0.3),
    sunColor: new THREE.Color(0xfff6e8),
    sunIntensity: 3.3,
    hemiSky: new THREE.Color(0xa2c8f8),
    hemiGround: new THREE.Color(0x4d525c),
    hemiIntensity: 1.25,
    fogColor: new THREE.Color(0xb2cef0),
    fogDensity: 0.00075,
    terrainRoughness: 0.88,
    terrainColor: new THREE.Color(0xffffff),
    roadRoughness: 0.76,
    roadColor: new THREE.Color(0xe6e8ee),
    exposure: 0.96,
    bloomStrength: 0.18,
    bloomThreshold: 0.9,
    nightIntensity: 0.14,
    rainVisible: false,
  },
};

export class WeatherSystem {
  public currentPreset: WeatherPreset = 'sunset';
  public nightFactor = 0.48;

  private scene: THREE.Scene;
  private renderer: THREE.WebGLRenderer;
  private bloomPass: UnrealBloomPass;
  private textures: ProceduralTextures;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyUniforms: {
    uZenith: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uSunGlow: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uCloudCover: { value: number };
  };
  private skyMesh: THREE.Mesh;

  private terrainMaterials: THREE.MeshStandardMaterial[] = [];
  private roadMaterials: THREE.MeshStandardMaterial[] = [];
  private nightEmissiveMaterials: THREE.MeshStandardMaterial[] = [];

  private rainGroup: THREE.LineSegments;
  private rainPositions: Float32Array;
  private readonly rainCount = 1600;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    bloomPass: UnrealBloomPass,
    textures: ProceduralTextures
  ) {
    this.scene = scene;
    this.renderer = renderer;
    this.bloomPass = bloomPass;
    this.textures = textures;

    this.hemiLight = new THREE.HemisphereLight(0x8aa4d6, 0x3f2e28, 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffbe78, 3.1);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.skyUniforms = {
      uZenith: { value: new THREE.Color(0x1f386b) },
      uHorizon: { value: new THREE.Color(0xffa75e) },
      uSunGlow: { value: new THREE.Color(0xffdf9a) },
      uSunDir: { value: new THREE.Vector3(-0.72, 0.28, 0.64).normalize() },
      uCloudCover: { value: 0.4 },
    };

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uSunGlow;
        uniform vec3 uSunDir;
        uniform float uCloudCover;
        varying vec3 vWorldDir;
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 u = fract(p);
          u = u*u*(3.0-2.0*u);
          return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),u.x),
                     mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0)),u.x),u.y);
        }
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          float horizonFactor = pow(1.0 - h, 2.6);
          vec3 col = mix(uZenith, uHorizon, horizonFactor);
          float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
          vec2 sky = dir.xz / (0.24 + max(0.0, dir.y)) * vec2(4.2, 10.0);
          float n = noise(sky) * .61 + noise(sky*2.04) * .27 + noise(sky*4.08) * .12;
          float cloud = smoothstep(.53 - .22*uCloudCover, .81, n) * smoothstep(.015, .19, dir.y);
          vec3 cloudTint = mix(uZenith * .85, uHorizon * .88 + uSunGlow * .24, pow(sunAmt, 3.0));
          col = mix(col, cloudTint, cloud * (.3 + .55*uCloudCover));
          col += uSunGlow * pow(sunAmt, 14.0) * 0.48;
          col += uSunGlow * pow(sunAmt, 120.0) * 0.85;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 20), skyMat);
    this.scene.add(this.skyMesh);

    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 90;
      const ry = Math.random() * 38;
      const rz = (Math.random() - 0.5) * 90;
      const idx = i * 6;
      this.rainPositions[idx] = rx;
      this.rainPositions[idx + 1] = ry;
      this.rainPositions[idx + 2] = rz;
      this.rainPositions[idx + 3] = rx - 0.18;
      this.rainPositions[idx + 4] = ry - 1.4;
      this.rainPositions[idx + 5] = rz - 0.12;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xaad4ff,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.rainGroup = new THREE.LineSegments(rainGeo, rainMat);
    this.rainGroup.frustumCulled = false;
    this.rainGroup.visible = false;
    this.scene.add(this.rainGroup);

    this.applyPreset('sunset');
  }

  public bindWorldMaterials(
    terrainMaterials: THREE.MeshStandardMaterial[],
    roadMaterials: THREE.MeshStandardMaterial[],
    nightEmissiveMaterials: THREE.MeshStandardMaterial[]
  ): void {
    this.terrainMaterials = terrainMaterials;
    this.roadMaterials = roadMaterials;
    this.nightEmissiveMaterials = nightEmissiveMaterials;
    this.applyPreset(this.currentPreset);
  }

  public getWaterUniforms(): WaterWeatherUniforms {
    const cfg = WEATHER_CONFIGS[this.currentPreset];
    return {
      sunDir: cfg.sunDir,
      sunColor: cfg.sunColor,
      skyColor: cfg.zenith,
      horizonColor: cfg.horizon,
      fogColor: cfg.fogColor,
      fogDensity: cfg.fogDensity,
    };
  }

  public cyclePreset(): WeatherPreset {
    const idx = WEATHER_ORDER.indexOf(this.currentPreset);
    const next = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
    this.applyPreset(next);
    return next;
  }

  public getLabel(): string {
    return WEATHER_CONFIGS[this.currentPreset].label;
  }

  public applyPreset(preset: WeatherPreset): void {
    this.currentPreset = preset;
    const cfg = WEATHER_CONFIGS[preset];
    this.nightFactor = cfg.nightIntensity;

    this.skyUniforms.uZenith.value.copy(cfg.zenith);
    this.skyUniforms.uHorizon.value.copy(cfg.horizon);
    this.skyUniforms.uSunGlow.value.copy(cfg.sunGlow);
    this.skyUniforms.uSunDir.value.copy(cfg.sunDir).normalize();
    this.skyUniforms.uCloudCover.value = preset === 'rain' ? .95 : preset === 'noon' ? .32 : .5;

    this.sunLight.color.copy(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;

    this.hemiLight.color.copy(cfg.hemiSky);
    this.hemiLight.groundColor.copy(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;

    this.scene.fog = new THREE.FogExp2(cfg.fogColor.getHex(), cfg.fogDensity);
    this.scene.environment = this.textures.getEnvironmentMap(preset);

    this.renderer.toneMappingExposure = cfg.exposure;
    this.bloomPass.strength = cfg.bloomStrength;
    this.bloomPass.threshold = cfg.bloomThreshold;

    for (const mat of this.terrainMaterials) {
      mat.roughness = cfg.terrainRoughness;
      mat.color.copy(cfg.terrainColor);
    }

    for (const rMat of this.roadMaterials) {
      rMat.roughness = cfg.roadRoughness;
      rMat.color.copy(cfg.roadColor);
    }

    for (const eMat of this.nightEmissiveMaterials) {
      eMat.emissiveIntensity = cfg.nightIntensity;
    }

    this.rainGroup.visible = cfg.rainVisible;
  }

  public setShadowQuality(size: number): void {
    const shadow = this.sunLight.shadow;
    if (shadow.mapSize.x === size) return;
    shadow.map?.dispose();
    shadow.map = null;
    shadow.mapSize.set(size, size);
    shadow.needsUpdate = true;
  }

  public update(dt: number, playerX: number, playerY: number, playerZ: number): void {
    this.skyMesh.position.set(playerX, playerY, playerZ);

    const cfg = WEATHER_CONFIGS[this.currentPreset];
    const dir = cfg.sunDir.clone().normalize();
    this.sunLight.target.position.set(playerX, playerY, playerZ);
    this.sunLight.position.set(
      playerX + dir.x * 160,
      playerY + dir.y * 160,
      playerZ + dir.z * 160
    );

    if (this.rainGroup.visible) {
      this.rainGroup.position.set(playerX, playerY, playerZ);
      const dropSpeed = 36 * dt;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        this.rainPositions[idx + 1] -= dropSpeed;
        this.rainPositions[idx + 4] -= dropSpeed;
        if (this.rainPositions[idx + 1] < 0) {
          const ny = 36 + Math.random() * 4;
          const nx = (Math.random() - 0.5) * 90;
          const nz = (Math.random() - 0.5) * 90;
          this.rainPositions[idx] = nx;
          this.rainPositions[idx + 1] = ny;
          this.rainPositions[idx + 2] = nz;
          this.rainPositions[idx + 3] = nx - 0.18;
          this.rainPositions[idx + 4] = ny - 1.4;
          this.rainPositions[idx + 5] = nz - 0.12;
        }
      }
      (this.rainGroup.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}
