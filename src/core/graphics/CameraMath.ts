/**
 * Matemática pura de cámaras, retrovisores FBO throttled y presets de iluminación/clima.
 * Sigue la convención de SceneLayout.ts: adelante local = +X, arriba = +Y,
 * yawRad sobre Y => adelante mundo = (cos(yaw), 0, -sin(yaw)).
 */

import type { CameraMode, TimeOfDay, VehicleCategory, WeatherCondition } from '../../types';
import type { PbrMaterialPreset } from './ProceduralPBR';

export const MIRROR_FBO_SIZE = { width: 256, height: 128 } as const;
export const MIRROR_UPDATE_INTERVAL = 3;
export const DPR_RANGE = [0.85, 1.5] as const;

export interface CameraPose {
  readonly position: [number, number, number];
  readonly target: [number, number, number];
  readonly fov: number;
}

export interface LightingPreset {
  readonly backgroundColor: string;
  readonly fogColor: string;
  readonly fogNear: number;
  readonly fogFar: number;
  readonly ambientIntensity: number;
  readonly hemiSkyColor: string;
  readonly hemiGroundColor: string;
  readonly hemiIntensity: number;
  readonly sunColor: string;
  readonly sunIntensity: number;
  readonly sunOffset: readonly [number, number, number];
  readonly shadowMapSize: 1024;
  readonly envFrames: 1;
  readonly envResolution: 256;
  readonly lightformerTopIntensity: number;
  readonly lightformerRingIntensity: number;
  readonly lightformerTopColor: string;
  readonly headlightIntensity: number;
  readonly streetlightEmissive: number;
  readonly asphaltPreset: PbrMaterialPreset;
}

/** Decide si el retrovisor useFBO debe renderizar en el frame indicado (intervalo acotado a [3, 4]). */
export function shouldRenderMirror(
  frameIndex: number,
  interval: number = MIRROR_UPDATE_INTERVAL
): boolean {
  const safeInterval = Math.min(4, Math.max(3, Math.round(interval)));
  const safeFrame = Math.max(0, Math.floor(frameIndex));
  return safeFrame % safeInterval === 0;
}

/** Mapea el factor [0, 1] de PerformanceMonitor al rango de DPR [0.85, 1.5]. */
export function dprFromPerformanceFactor(factor: number): number {
  const clampedFactor = Math.min(1, Math.max(0, factor));
  const raw = DPR_RANGE[0] + clampedFactor * (DPR_RANGE[1] - DPR_RANGE[0]);
  return Number(Math.min(DPR_RANGE[1], Math.max(DPR_RANGE[0], raw)).toFixed(2));
}

/** Calcula posición, objetivo y FOV ideales según modo de cámara y vehículo. */
export function computeCameraPose(
  mode: CameraMode,
  vehicle: { x: number; y: number; z: number; yawRad: number },
  dims: { lengthM: number; heightM: number; category: VehicleCategory }
): CameraPose {
  const fx = Math.cos(vehicle.yawRad);
  const fz = -Math.sin(vehicle.yawRad);
  // Derecha local (+Z) rotada por yawRad en Y
  const rx = Math.sin(vehicle.yawRad);
  const rz = Math.cos(vehicle.yawRad);

  if (mode === 'top_down') {
    return {
      position: [vehicle.x, 60, vehicle.z + 0.01],
      target: [vehicle.x, 0, vehicle.z],
      fov: 45,
    };
  }

  if (mode === 'hood') {
    const fwdOff = dims.lengthM * 0.18;
    const camY = vehicle.y + dims.heightM * 0.82;
    return {
      position: [vehicle.x + fx * fwdOff, camY, vehicle.z + fz * fwdOff],
      target: [vehicle.x + fx * 20, camY - 0.15, vehicle.z + fz * 20],
      fov: 58,
    };
  }

  if (mode === 'cockpit') {
    const isMoto = dims.category === 'motorcycle';
    const isPickup = dims.category === 'pickup';
    const fwdOff = isMoto ? -0.15 : -dims.lengthM * 0.08;
    const latOff = isMoto ? 0 : -0.35;
    const camY = vehicle.y + (isMoto ? 1.45 : isPickup ? dims.heightM * 0.85 : dims.heightM * 0.78);
    return {
      position: [
        vehicle.x + fx * fwdOff + rx * latOff,
        camY,
        vehicle.z + fz * fwdOff + rz * latOff,
      ],
      target: [
        vehicle.x + fx * 25 + rx * latOff * 0.5,
        camY - 0.1,
        vehicle.z + fz * 25 + rz * latOff * 0.5,
      ],
      fov: 62,
    };
  }

  // third_person y posición inicial para orbit
  const backDist = dims.lengthM * 1.6 + 4;
  return {
    position: [
      vehicle.x - fx * backDist,
      vehicle.y + dims.heightM + 1.8,
      vehicle.z - fz * backDist,
    ],
    target: [
      vehicle.x + fx * 4,
      vehicle.y + dims.heightM * 0.65,
      vehicle.z + fz * 4,
    ],
    fov: 50,
  };
}

/** Devuelve la configuración determinística de iluminación, niebla y reflejos procedurales. */
export function getLightingPreset(
  time: TimeOfDay,
  weather: WeatherCondition
): LightingPreset {
  const isRain = weather === 'rain';
  const asphaltPreset: PbrMaterialPreset = isRain ? 'asphalt_wet' : 'asphalt_dry';

  if (time === 'night') {
    return {
      backgroundColor: isRain ? '#030816' : '#020617',
      fogColor: isRain ? '#050d20' : '#030712',
      fogNear: isRain ? 22 : 45,
      fogFar: isRain ? 110 : 195,
      ambientIntensity: isRain ? 0.24 : 0.28,
      hemiSkyColor: '#38bdf8',
      hemiGroundColor: '#0f172a',
      hemiIntensity: 0.35,
      sunColor: '#93c5fd',
      sunIntensity: isRain ? 0.55 : 0.72,
      sunOffset: [26, 38, 22],
      shadowMapSize: 1024,
      envFrames: 1,
      envResolution: 256,
      lightformerTopIntensity: 0.55,
      lightformerRingIntensity: 0.85,
      lightformerTopColor: '#60a5fa',
      headlightIntensity: isRain ? 4.8 : 4.2,
      streetlightEmissive: 2.2,
      asphaltPreset,
    };
  }

  if (time === 'sunset') {
    return {
      backgroundColor: isRain ? '#1e1b2e' : '#312338',
      fogColor: isRain ? '#231f33' : '#3f2837',
      fogNear: isRain ? 24 : 50,
      fogFar: isRain ? 110 : 210,
      ambientIntensity: isRain ? 0.34 : 0.42,
      hemiSkyColor: '#fdba74',
      hemiGroundColor: '#1e293b',
      hemiIntensity: 0.55,
      sunColor: '#fb923c',
      sunIntensity: isRain ? 1.05 : 1.55,
      sunOffset: [42, 22, 18],
      shadowMapSize: 1024,
      envFrames: 1,
      envResolution: 256,
      lightformerTopIntensity: 1.25,
      lightformerRingIntensity: 1.0,
      lightformerTopColor: '#fdba74',
      headlightIntensity: isRain ? 2.6 : 1.8,
      streetlightEmissive: 1.1,
      asphaltPreset,
    };
  }

  // day
  return {
    backgroundColor: isRain ? '#1e293b' : '#0f1d33',
    fogColor: isRain ? '#1e293b' : '#13243f',
    fogNear: isRain ? 28 : 65,
    fogFar: isRain ? 115 : 230,
    ambientIntensity: isRain ? 0.42 : 0.52,
    hemiSkyColor: isRain ? '#94a3b8' : '#bae6fd',
    hemiGroundColor: '#1f2937',
    hemiIntensity: isRain ? 0.55 : 0.72,
    sunColor: isRain ? '#cbd5e1' : '#f8fafc',
    sunIntensity: isRain ? 1.15 : 2.15,
    sunOffset: [30, 44, 24],
    shadowMapSize: 1024,
    envFrames: 1,
    envResolution: 256,
    lightformerTopIntensity: isRain ? 1.35 : 2.2,
    lightformerRingIntensity: isRain ? 0.9 : 1.15,
    lightformerTopColor: isRain ? '#cbd5e1' : '#e0f2fe',
    headlightIntensity: isRain ? 1.8 : 0,
    streetlightEmissive: isRain ? 0.4 : 0.05,
    asphaltPreset,
  };
}
