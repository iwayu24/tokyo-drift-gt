import * as THREE from 'three';
import { StageAssetKit } from './ScenicKit';

/** The rim rotates, but gravity keeps the cabins upright on their pins. */
export function mountPortCabins(wheel: THREE.Group, pods: THREE.Mesh[]) {
  const mount = new THREE.Group();
  wheel.add(mount);
  const kit = new StageAssetKit(mount, 'port-kit.glb', 'Odaiba wheel');
  const cabins: THREE.InstancedMesh[] = [];
  const local = new THREE.Matrix4();
  let disposed = false, angle = 0;
  function update(radians: number) {
    angle = radians;
    if (!cabins.length) return;
    local.makeRotationZ(-angle);
    for (let i = 0; i < pods.length; i++) {
      local.setPosition(pods[i].position);
      for (const mesh of cabins) mesh.setMatrixAt(i, local);
    }
    for (const mesh of cabins) mesh.instanceMatrix.needsUpdate = true;
  }
  const poses = pods.map(({ position: { x, y, z } }) => ({ part: 'arena_wheel_cabin', x, y, z, yaw: 0 }));
  poses.push({ part: 'arena_wheel_bearing', x: 0, y: 0, z: 0, yaw: 0 });
  void kit.populate(poses).then(ready => {
    if (!ready || disposed) return;
    mount.traverse(obj => {
      if (obj instanceof THREE.InstancedMesh && obj.name.endsWith('arena_wheel_cabin')) {
        // Include each cabin's full swing rather than recomputing bounds every frame.
        obj.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 70);
        cabins.push(obj);
      }
    });
    if (!cabins.length) return;
    update(angle);
    for (const pod of pods) pod.visible = false;
  });
  return {
    update,
    dispose() {
      disposed = true;
      cabins.length = 0;
      for (const pod of pods) pod.visible = true;
      kit.dispose();
      mount.removeFromParent();
    },
  };
}
