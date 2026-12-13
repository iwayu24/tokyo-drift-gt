export type WeatherPreset = 'twilight' | 'rain' | 'sunset' | 'noon';

export type CameraMode = 'chase' | 'cockpit' | 'hood' | 'bumper' | 'cinematic';

export type StageId = 'tokyo' | 'hakone' | 'shonan' | 'ginza' | 'wangan' | 'fuji' | 'stunt';

export interface JumpRamp {
  x: number;
  z: number;
  baseY: number;
  heading: number; // forward launch direction (rad)
  width: number;
  length: number;
  height: number;
}

export interface BoostPad {
  x: number;
  z: number;
  y: number;
  heading: number;
  width: number;
  length: number;
  boostSpeedMs: number;
}

export interface StageConfig {
  id: StageId;
  label: string;
  shortLabel: string;
  subLabel: string;
  badgeText: string;
  defaultWeather: WeatherPreset;
}

export interface BuildingBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export type VehicleId = 'ferrari' | 'tank' | 'formula' | 'monster';

export interface InputState {
  throttle: boolean;
  brake: boolean;
  steerLeft: boolean;
  steerRight: boolean;
  handbrake: boolean;
  boost: boolean;
  turretLeft: boolean;
  turretRight: boolean;
  fireCannon: boolean;
}

export interface RealRoadSegment {
  id: string;
  points: Array<{ x: number; z: number }>;
  width: number;
  category: string;
  isMajor: boolean;
  length: number;
}

export interface CarTelemetry {
  x: number;
  y: number;
  z: number;
  altitudeM: number;
  lat: number;
  lon: number;
  heading: number;
  speedKmh: number;
  signedSpeedMs: number;
  rpm: number;
  maxRpm: number;
  gear: number; // 0 = Reverse, 1..8 = Forward gears
  boost: number; // 0..1
  isBoosting: boolean;
  isDrifting: boolean;
  driftAngleDeg: number;
  driftSlipRad: number; // signed slip angle in rad (negative = left-turn drift / tail out right, positive = right-turn drift / tail out left)
  driftScore: number;
  driftMultiplier: number;
  totalDriftScore: number;
  bestDriftCombo: number;
  topSpeedKmh: number;
  distanceKm: number;
  steeringAngle: number;
  brakeLight: boolean;
  reverseLight: boolean;
  throttle: number;
  bodyPitch: number;
  bodyRoll: number;
  groundPitch: number;
  groundRoll: number;
  backfireFlash: number; // 0..1
  wheelSpin: number;
  lateralG: number;
  isAirborne: boolean;
  vehicleId: VehicleId;
  turretYaw: number;      // local turret angle in rad
  cannonCooldown: number; // 0 = ready, 0..1 = reloading fraction
  cannonRecoil: number;   // 0..1 visual recoil/muzzle flash intensity
}

export interface TrafficBox {
  index: number;
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  heading: number;
  crashed: boolean;
}

export interface PaintPreset {
  name: string;
  hex: number;
  css: string;
}

export const PAINT_PRESETS: PaintPreset[] = [
  { name: 'ROSSO', hex: 0xd4001f, css: '#d4001f' },
  { name: 'BLU', hex: 0x0b4fd6, css: '#0b4fd6' },
  { name: 'GIALLO', hex: 0xf2b705, css: '#f2b705' },
  { name: 'BIANCO', hex: 0xf2f5fa, css: '#f2f5fa' },
  { name: 'NERO', hex: 0x1b1f26, css: '#1b1f26' },
];

export type PoliceStatus = 'inactive' | 'standby' | 'pursuit' | 'evading' | 'escaped' | 'busted';

export interface PoliceUnitSnapshot {
  x: number;
  z: number;
  heading: number;
  crashed: boolean;
}

export interface PoliceState {
  enabled: boolean;
  status: PoliceStatus;
  heatLevel: number; // 1..5
  activeUnits: number;
  takedowns: number;
  bounty: number;
  chaseTimeSec: number;
  closestDist: number; // meters, Infinity if none active
  evadeProgress: number; // 0..1
  bustedProgress: number; // 0..1
  units: PoliceUnitSnapshot[];
}
