import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

const heroX = 136;
const heroZ = 0;
const heroRadius = 94;

export function shouldReflectWetStreet(stage: string, weather: string, quality: string, x: number, z: number): boolean {
  return stage === 'ginza' && weather === 'rain' && quality === 'ultra' &&
    (x - heroX) ** 2 + (z - heroZ) ** 2 <= heroRadius ** 2;
}

const wetShader = {
  name: 'Ginza wet asphalt',
  uniforms: {
    color: { value: new THREE.Color(0xffffff) },
    tDiffuse: { value: null },
    textureMatrix: { value: new THREE.Matrix4() },
    wetTime: { value: 0 },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 vReflectionUV;
    varying vec3 vWorld;
    varying vec2 vPuddleUV;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main() {
      vPuddleUV = uv;
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      vReflectionUV = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float wetTime;
    varying vec4 vReflectionUV;
    varying vec3 vWorld;
    varying vec2 vPuddleUV;
    #include <common>
    #include <logdepthbuf_pars_fragment>

    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f*f*(3.0-2.0*f);
      vec4 h = vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1.,0.),vec2(127.1,311.7)),
                    dot(i+vec2(0.,1.),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7)));
      vec4 n = fract(sin(h)*43758.5453);
      return mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);
    }

    void main() {
      #include <logdepthbuf_fragment>
      vec2 v = vPuddleUV*2.0-1.0;
      vec2 p = vWorld.xz;
      float irregular = noise(p*.29)*.32 + noise(p*1.1)*.13;
      float elongated = abs(v.x)*.68 + pow(abs(v.y),3.0)*.37 + irregular;
      float wet = 1.0 - smoothstep(.63,.99,elongated);
      wet *= smoothstep(.12,.55,noise(p*.17)*.64 + noise(p*.72)*.36);
      if (wet < .025 || vReflectionUV.w <= 0.0) discard;
      vec2 suv = vReflectionUV.xy/vReflectionUV.w;
      if (any(lessThan(suv,vec2(0.002))) || any(greaterThan(suv,vec2(.998)))) discard;
      vec2 ripple = vec2(noise(p*3.35+wetTime*.42),noise(p*2.53-wetTime*.36))-.5;
      suv += ripple*.0034;
      vec3 lit = texture2D(tDiffuse,suv).rgb;
      lit += texture2D(tDiffuse,suv+vec2(.0014,.0032)).rgb;
      lit += texture2D(tDiffuse,suv-vec2(.0014,.0032)).rgb;
      lit *= vec3(.86,.92,1.02)/3.0;
      float grazing = 1.0 - clamp(normalize(cameraPosition-vWorld).y,0.,1.);
      float strength = wet*(.23 + pow(grazing,2.0)*.61);
      gl_FragColor = vec4(lit, strength);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

function makeWetGeometry(): THREE.BufferGeometry {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  const add = (x: number, z: number, width: number, length: number, eastWest = false) => {
    const i = positions.length / 3;
    for (const [u,v] of [[0,0],[1,0],[1,1],[0,1]]) {
      const a = (u - .5) * width, b = (v - .5) * length;
      // XY geometry faces the reflector's +Z normal. The mesh rotates onto XZ.
      positions.push(x + (eastWest ? b : a), -z + (eastWest ? a : b), 0);
      uvs.push(u,v);
    }
    if (eastWest) indices.push(i,i+2,i+1,i,i+3,i+2);
    else indices.push(i,i+1,i+2,i,i+2,i+3);
  };
  for (const [x,z,w,h] of [[-9,-41,3.2,48],[-4.2,-19,4.8,32],[3.8,-47,5.6,54],[9.4,-17,2.4,33],
                            [-8.5,28,3.1,48],[-3.5,25,4.4,42],[4.3,37,5.8,51],[9.4,20,2.3,36]]) {
    add(x,z,w,h);
  }
  for (const [x,z,w,h] of [[-29,-8,3.2,45],[-36,4.4,4,46],[31,-4.8,5,38],[29,8.8,2.2,31]]) {
    add(x,z,w,h,true);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs,2));
  g.setIndex(indices);
  g.computeBoundingSphere();
  return g;
}

/** A single, bounded reflected camera, enabled only for ultra rain near Ginza's hero crossing. */
export class WetStreetReflection {
  public readonly mesh: Reflector;
  private readonly shader: THREE.ShaderMaterial;

  constructor() {
    this.mesh = new Reflector(makeWetGeometry(), {
      textureWidth: 768, textureHeight: 432, clipBias: .001, multisample: 0, shader: wetShader,
    });
    this.mesh.name = 'Ginza / wet reflection';
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(heroX, .039, heroZ);
    this.mesh.visible = false;
    this.mesh.renderOrder = 15;
    this.shader = this.mesh.material as THREE.ShaderMaterial;
    this.shader.transparent = true;
    this.shader.depthWrite = false;
  }

  update(active: boolean, time: number) {
    this.mesh.visible = active;
    if (active) this.shader.uniforms.wetTime.value = time;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
    this.mesh.removeFromParent();
  }
}
