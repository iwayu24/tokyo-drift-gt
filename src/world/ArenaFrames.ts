import type { JumpRamp } from '../types';
import type { StageAssetPose } from './ScenicKit';

/** Only decorate matching Odaiba profiles; the centre four use port-kit. */
export function arenaFramePlacements(ramps: readonly JumpRamp[]): StageAssetPose[] {
  const poses: StageAssetPose[] = [];
  for (const { width, length, height, x, z, baseY, heading } of ramps) {
    let part: string;
    if (width === 9.5 && length === 22 && height === 7.2) part = 'arena_diagonal_frame';
    else if (width === 10 && length === 26 && height === 9.5) part = 'arena_vault_frame';
    else continue;
    poses.push({ part, x, y: baseY, z, yaw: heading });
  }
  return poses;
}
