import * as THREE from 'three';

export interface WaterWeatherUniforms {
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  skyColor: THREE.Color;
  horizonColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
}

export class WaterSurface {
  private scene: THREE.Scene;
  private mesh: THREE.Mesh;
  private uniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSkyColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uDeepColor: { value: THREE.Color };
    uShallowColor: { value: THREE.Color };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
  };

  constructor(scene: THREE.Scene, waterLevel: number, tint: 'ocean' | 'lake') {
    this.scene = scene;

    const deepColor = tint === 'ocean' ? new THREE.Color(0x063858) : new THREE.Color(0x09383c);
    const shallowColor = tint === 'ocean' ? new THREE.Color(0x0e6e88) : new THREE.Color(0x135a5e);

    this.uniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
      uSunColor: { value: new THREE.Color(0xfff4de) },
      uSkyColor: { value: new THREE.Color(0x2864b8) },
      uHorizonColor: { value: new THREE.Color(0xcce4ff) },
      uDeepColor: { value: deepColor },
      uShallowColor: { value: shallowColor },
      uFogColor: { value: new THREE.Color(0xb2cef0) },
      uFogDensity: { value: 0.0007 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: true,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uFogColor;
        uniform float uFogDensity;

        varying vec3 vWorldPos;

        float waveHeight(vec2 p, float t) {
          float w = 0.0;
          w += sin(dot(p, vec2(0.16, 0.09)) + t * 1.45) * 0.35;
          w += sin(dot(p, vec2(-0.11, 0.21)) + t * 1.95) * 0.24;
          w += sin(dot(p, vec2(0.38, -0.29)) + t * 2.7) * 0.12;
          w += sin(dot(p, vec2(-0.54, -0.42)) + t * 3.6) * 0.06;
          return w;
        }

        void main() {
          vec2 p = vWorldPos.xz;
          float t = uTime;
          float eps = 0.25;

          float hC = waveHeight(p, t);
          float hX = waveHeight(p + vec2(eps, 0.0), t);
          float hZ = waveHeight(p + vec2(0.0, eps), t);

          vec3 N = normalize(vec3((hC - hX) * 0.55, 1.0, (hC - hZ) * 0.55));
          vec3 V = normalize(cameraPosition - vWorldPos);
          float NdotV = clamp(dot(N, V), 0.0, 1.0);

          // Fresnel reflection factor
          float fresnel = pow(1.0 - NdotV, 3.5);
          fresnel = mix(0.06, 0.92, fresnel);

          // Reflected sky/horizon color
          vec3 R = reflect(-V, N);
          float skyGrad = clamp(R.y * 1.4, 0.0, 1.0);
          vec3 skyRefl = mix(uHorizonColor, uSkyColor, pow(skyGrad, 0.65));

          // Water body base color with subtle wave crest turquoise scatter
          float crest = clamp(hC * 0.65 + 0.45, 0.0, 1.0);
          vec3 waterBody = mix(uDeepColor, uShallowColor, crest * 0.55);
          vec3 col = mix(waterBody, skyRefl, fresnel);

          // Crisp sparkling sun specular path on waves
          vec3 sunL = normalize(uSunDir);
          float specBroad = pow(max(dot(R, sunL), 0.0), 42.0);
          float specSharp = pow(max(dot(R, sunL), 0.0), 220.0);
          col += uSunColor * (specBroad * 0.35 + specSharp * 1.45);

          // Distance exponential fog matching WeatherSystem FogExp2
          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(col, 0.94);
        }
      `,
    });

    const geo = new THREE.PlaneGeometry(6500, 6500, 1, 1);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.y = waterLevel;
    this.scene.add(this.mesh);
  }

  public update(elapsedTime: number, w: WaterWeatherUniforms): void {
    this.uniforms.uTime.value = elapsedTime;
    this.uniforms.uSunDir.value.copy(w.sunDir);
    this.uniforms.uSunColor.value.copy(w.sunColor);
    this.uniforms.uSkyColor.value.copy(w.skyColor);
    this.uniforms.uHorizonColor.value.copy(w.horizonColor);
    this.uniforms.uFogColor.value.copy(w.fogColor);
    this.uniforms.uFogDensity.value = w.fogDensity;
  }

  public dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
