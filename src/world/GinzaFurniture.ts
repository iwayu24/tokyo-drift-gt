/// <reference types="vite/client" />
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Original Blender prop, loaded once and shared between the Ginza sidewalks. */
export class GinzaFurniture {
  private readonly group = new THREE.Group();
  private requested = false;

  constructor(scene: THREE.Scene) {
    this.group.name = 'Ginza / granite planters and bollard lights';
    this.group.visible = false;
    scene.add(this.group);
  }

  setActive(active: boolean): void {
    this.group.visible = active;
    if (!active || this.requested) return;
    this.requested = true;
    new GLTFLoader().load(
      import.meta.env.BASE_URL + 'models/ginza-planter.glb',
      (gltf) => {
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.receiveShadow = true;
            obj.castShadow = true;
          }
        });
        for (const [x, z, angle] of [
          [151.8, -23, Math.PI / 2], [151.8, -32, Math.PI / 2],
          [120.2, -25, -Math.PI / 2], [120.2, -34, -Math.PI / 2],
          [151.8, 25, Math.PI / 2], [120.2, 27, -Math.PI / 2],
          [159, 15.8, Math.PI], [112, 15.8, Math.PI],
        ]) {
          const prop = gltf.scene.clone(true);
          prop.position.set(x, .34, z);
          prop.rotation.y = angle;
          this.group.add(prop);
        }
      },
      undefined,
      () => { this.requested = false; }, // Optional decor must not block entering a stage.
    );
  }
}
