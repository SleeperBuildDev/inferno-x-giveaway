import * as THREE from 'three';
import type { CountdownStage } from '../types/giveaway';

export const PALETTE = {
  obsidianDeep: 0x050507,
  obsidianMid: 0x090b12,
  infernoGold: 0xffe11a,
  moltenAmber: 0xffb800,
  solarOrange: 0xff6b00,
  titaniumWhite: 0xffffff,
  champagneGold: 0xfff2b2,
} as const;

export interface FighterPaletteDef {
  id: number;
  coreHex: number;
  rimHex: number;
  shardHex: number;
  cssHighlight: string;
  cssMid: string;
  cssDeep: string;
  ringColor: string;
}

/**
 * 8 vibrant luxury cosmic fighter ball palettes harmonized with
 * INFERNO X Obsidian (#050507) & Electric Gold (#FFE11A).
 */
export const FIGHTER_PALETTES: readonly FighterPaletteDef[] = [
  {
    id: 0,
    coreHex: 0xffe11a,
    rimHex: 0xffb800,
    shardHex: 0xffe11a,
    cssHighlight: '#FFF6B3',
    cssMid: '#FFB800',
    cssDeep: '#5C3300',
    ringColor: '#FFE11A',
  },
  {
    id: 1,
    coreHex: 0xff3b5c,
    rimHex: 0xff8c1a,
    shardHex: 0xff4d6d,
    cssHighlight: '#FFC2CD',
    cssMid: '#E11D48',
    cssDeep: '#4C0519',
    ringColor: '#FFE11A',
  },
  {
    id: 2,
    coreHex: 0x22d3ee,
    rimHex: 0x3b82f6,
    shardHex: 0x38e8ff,
    cssHighlight: '#CFFAFE',
    cssMid: '#0284C7',
    cssDeep: '#082F49',
    ringColor: '#FFE11A',
  },
  {
    id: 3,
    coreHex: 0xc084fc,
    rimHex: 0x7c3aed,
    shardHex: 0xb76eff,
    cssHighlight: '#F3E8FF',
    cssMid: '#7C3AED',
    cssDeep: '#2E1065',
    ringColor: '#FFE11A',
  },
  {
    id: 4,
    coreHex: 0x34d399,
    rimHex: 0x059669,
    shardHex: 0x22f0a8,
    cssHighlight: '#D1FAE5',
    cssMid: '#059669',
    cssDeep: '#022C22',
    ringColor: '#FFE11A',
  },
  {
    id: 5,
    coreHex: 0xff7b29,
    rimHex: 0xff4500,
    shardHex: 0xff8c24,
    cssHighlight: '#FFEDD5',
    cssMid: '#EA580C',
    cssDeep: '#431407',
    ringColor: '#FFE11A',
  },
  {
    id: 6,
    coreHex: 0xf472b6,
    rimHex: 0xdb2777,
    shardHex: 0xf95cb0,
    cssHighlight: '#FCE7F3',
    cssMid: '#DB2777',
    cssDeep: '#500724',
    ringColor: '#FFE11A',
  },
  {
    id: 7,
    coreHex: 0x60a5fa,
    rimHex: 0x2563eb,
    shardHex: 0x60b0ff,
    cssHighlight: '#DBEAFE',
    cssMid: '#2563EB',
    cssDeep: '#172554',
    ringColor: '#FFE11A',
  },
];

/**
 * Extract a crisp 2-character fighter monogram from a Telegram username.
 * e.g. "mg_thura" -> "MT", "inferno_king" -> "IK", "kyawzin" -> "KY"
 */
export function extractMonogram(username: string): string {
  const clean = username.replace(/^@/, '').trim();
  if (!clean) return 'IX';
  const parts = clean.split('_').filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  if (clean.length >= 2) {
    return clean.slice(0, 2).toUpperCase();
  }
  return clean[0].toUpperCase();
}

export interface StageVisualParams {
  orbitSpeedMultiplier: number;
  coronaIntensity: number;
  corePulseStrength: number;
  corePulseRate: number;
  coreHeat: number; // 0 = royal gold, 1 = incandescent white-orange plasma
  zoomFactor: number; // multiplier on base camera distance
  emberSpeed: number;
  emberBrightness: number;
  starWarp: number;
  trailLength: number; // 0..1 normalized trail stretch
  ringShimmerSpeed: number;
  sheenInterval: number; // seconds between diagonal emblem sheen sweeps
}

export const STAGE_PARAMS: Record<CountdownStage, StageVisualParams> = {
  calm: {
    orbitSpeedMultiplier: 1.0,
    coronaIntensity: 0.92,
    corePulseStrength: 0.06,
    corePulseRate: 1.15,
    coreHeat: 0.12,
    zoomFactor: 1.0,
    emberSpeed: 1.0,
    emberBrightness: 0.78,
    starWarp: 0.0,
    trailLength: 0.22,
    ringShimmerSpeed: 0.45,
    sheenInterval: 4.2,
  },
  ignition: {
    orbitSpeedMultiplier: 1.65,
    coronaIntensity: 1.18,
    corePulseStrength: 0.11,
    corePulseRate: 2.0,
    coreHeat: 0.34,
    zoomFactor: 0.95,
    emberSpeed: 1.65,
    emberBrightness: 1.0,
    starWarp: 0.18,
    trailLength: 0.42,
    ringShimmerSpeed: 0.9,
    sheenInterval: 2.9,
  },
  hyperdrive: {
    orbitSpeedMultiplier: 3.25,
    coronaIntensity: 1.52,
    corePulseStrength: 0.17,
    corePulseRate: 3.4,
    coreHeat: 0.66,
    zoomFactor: 0.84,
    emberSpeed: 2.8,
    emberBrightness: 1.32,
    starWarp: 0.65,
    trailLength: 0.88,
    ringShimmerSpeed: 1.85,
    sheenInterval: 1.9,
  },
  final10: {
    orbitSpeedMultiplier: 4.4,
    coronaIntensity: 1.85,
    corePulseStrength: 0.25,
    corePulseRate: 6.28,
    coreHeat: 0.9,
    zoomFactor: 0.78,
    emberSpeed: 3.9,
    emberBrightness: 1.55,
    starWarp: 1.0,
    trailLength: 1.0,
    ringShimmerSpeed: 2.9,
    sheenInterval: 1.2,
  },
  roulette: {
    // 1v1 Ball Clash Gauntlet Arena stage
    orbitSpeedMultiplier: 2.2,
    coronaIntensity: 1.28,
    corePulseStrength: 0.16,
    corePulseRate: 4.2,
    coreHeat: 0.68,
    zoomFactor: 0.94,
    emberSpeed: 2.4,
    emberBrightness: 1.25,
    starWarp: 0.32,
    trailLength: 0.85,
    ringShimmerSpeed: 1.8,
    sheenInterval: 2.2,
  },
  crowned: {
    orbitSpeedMultiplier: 0.55,
    coronaIntensity: 1.48,
    corePulseStrength: 0.1,
    corePulseRate: 1.4,
    coreHeat: 0.45,
    zoomFactor: 0.9,
    emberSpeed: 1.35,
    emberBrightness: 1.25,
    starWarp: 0.08,
    trailLength: 0.28,
    ringShimmerSpeed: 0.72,
    sheenInterval: 2.6,
  },
};

export interface OrbitTrackDef {
  id: number;
  radiusX: number;
  radiusZ: number;
  tiltX: number;
  tiltZ: number;
  rotY: number;
  angularSpeed: number; // rad/sec baseline (Kepler: inner faster, outer slower)
  opacity: number;
  color: number;
}

/**
 * 4 inclined 3D elliptical golden tracks arranged harmoniously around
 * the INFERNO X solar centerpiece. Sized for mobile-first 390x844 framing
 * and majestic expansion on 1440x900 desktop screens.
 */
export const ORBIT_TRACKS: readonly OrbitTrackDef[] = [
  {
    id: 0,
    radiusX: 3.35,
    radiusZ: 2.95,
    tiltX: 0.36,
    tiltZ: -0.25,
    rotY: 0.18,
    angularSpeed: 0.36,
    opacity: 0.34,
    color: PALETTE.infernoGold,
  },
  {
    id: 1,
    radiusX: 4.25,
    radiusZ: 3.72,
    tiltX: 0.24,
    tiltZ: 0.24,
    rotY: 1.12,
    angularSpeed: 0.25,
    opacity: 0.28,
    color: PALETTE.moltenAmber,
  },
  {
    id: 2,
    radiusX: 5.15,
    radiusZ: 4.48,
    tiltX: 0.46,
    tiltZ: -0.16,
    rotY: 2.08,
    angularSpeed: 0.175,
    opacity: 0.23,
    color: PALETTE.infernoGold,
  },
  {
    id: 3,
    radiusX: 6.02,
    radiusZ: 5.22,
    tiltX: 0.19,
    tiltZ: 0.31,
    rotY: -0.78,
    angularSpeed: 0.125,
    opacity: 0.18,
    color: PALETTE.solarOrange,
  },
];

const _trackEuler = new THREE.Euler();
const _trackQuat = new THREE.Quaternion();

/** Precomputed quaternions for each track to avoid per-frame Euler math */
export const ORBIT_TRACK_QUATS: readonly THREE.Quaternion[] = ORBIT_TRACKS.map(
  (t) => {
    _trackEuler.set(t.tiltX, t.rotY, t.tiltZ, 'YXZ');
    return new THREE.Quaternion().setFromEuler(_trackEuler);
  }
);

/**
 * Compute a 3D world position on an inclined elliptical orbit track.
 */
export function computeOrbitPoint(
  trackIndex: number,
  angle: number,
  out: THREE.Vector3,
  radiusScale = 1.0,
  verticalOffset = 0
): THREE.Vector3 {
  const track = ORBIT_TRACKS[trackIndex] ?? ORBIT_TRACKS[0];
  const quat = ORBIT_TRACK_QUATS[trackIndex] ?? ORBIT_TRACK_QUATS[0];
  out.set(
    Math.cos(angle) * track.radiusX * radiusScale,
    verticalOffset,
    Math.sin(angle) * track.radiusZ * radiusScale
  );
  out.applyQuaternion(quat);
  return out;
}

/**
 * Deterministic [0, 1) value from either float or large integer orbitSeed.
 */
export function normalizeSeed(seed: number, salt = 0): number {
  if (!Number.isFinite(seed)) return 0.5;
  const x = Math.sin(seed * 127.1 + salt * 311.7 + 1.6180339) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Fast deterministic string hash for fallback seeding.
 */
export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/**
 * Smooth exponential damping helper invariant to frame rate.
 */
export function damp(
  current: number,
  target: number,
  lambda: number,
  dt: number
): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function getTrackQuaternion(trackIndex: number): THREE.Quaternion {
  return ORBIT_TRACK_QUATS[trackIndex] ?? _trackQuat.identity();
}
