import * as THREE from 'three';

export interface WheelMotion {
  travel: number;
  turn: number;
}

/** The mesh faces +X on the left; the opposite side uses its own authored half-turn.
 * Integrate the inner/outer path difference about the car's local Y axis, then rotate
 * around the hub in the car frame, not the wheel's mirrored local frame. */
export function wheelInstance(out: THREE.Matrix4, world: THREE.Matrix4, hub: THREE.Matrix4, motion: WheelMotion) {
  const e = hub.elements;
  const radius = e[13] + .65; // GLB origin is 0.65 m above the ground.
  const angle = (motion.travel - e[12] * motion.turn) / radius;
  out.makeRotationX(angle).multiply(hub).setPosition(e[12], e[13], e[14]);
  return out.premultiply(world);
}
