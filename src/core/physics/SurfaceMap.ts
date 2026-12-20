import type { SurfaceType, WeatherCondition } from '../../types/vehicle';

export const GRAVITY = 9.80665;
export const PHYSICS_HZ = 240;
export const PHYSICS_DT = 1 / PHYSICS_HZ;
export const AIR_DENSITY_KG_M3 = 1.225;

export interface SurfaceProperties {
  readonly type: SurfaceType;
  readonly label: string;
  readonly muPeak: number;
  readonly muSlide: number;
  readonly crrMultiplier: number;
  readonly slopeGrade: number;
  readonly slopeAngleRad: number;
}

export interface SurfaceZone {
  readonly id: string;
  readonly surface: SurfaceType;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export const SURFACE_CATALOG: Record<SurfaceType, SurfaceProperties> = {
  asphalt_dry: {
    type: 'asphalt_dry',
    label: 'Asfalto seco',
    muPeak: 0.9,
    muSlide: 0.8,
    crrMultiplier: 1.0,
    slopeGrade: 0,
    slopeAngleRad: 0,
  },
  asphalt_wet: {
    type: 'asphalt_wet',
    label: 'Asfalto mojado',
    muPeak: 0.55,
    muSlide: 0.46,
    crrMultiplier: 1.08,
    slopeGrade: 0,
    slopeAngleRad: 0,
  },
  road_paint: {
    type: 'road_paint',
    label: 'Pintura vial húmeda / paso de cebra',
    muPeak: 0.35,
    muSlide: 0.28,
    crrMultiplier: 0.98,
    slopeGrade: 0,
    slopeAngleRad: 0,
  },
  gravel: {
    type: 'gravel',
    label: 'Grava suelta',
    muPeak: 0.35,
    muSlide: 0.3,
    crrMultiplier: 1.8,
    slopeGrade: 0,
    slopeAngleRad: 0,
  },
  ramp_12pct: {
    type: 'ramp_12pct',
    label: 'Rampa hormigón pendiente 12%',
    muPeak: 0.9,
    muSlide: 0.8,
    crrMultiplier: 1.0,
    slopeGrade: 0.12,
    slopeAngleRad: Math.atan(0.12),
  },
};

/**
 * Zonas espaciales por defecto de la pista escuela para consultas determinísticas.
 */
export const DEFAULT_TRACK_SURFACE_ZONES: readonly SurfaceZone[] = [
  { id: 'zone-ramp-12', surface: 'ramp_12pct', minX: -12, maxX: 12, minZ: 40, maxZ: 68 },
  { id: 'zone-gravel', surface: 'gravel', minX: 25, maxX: 55, minZ: -15, maxZ: 20 },
  { id: 'zone-road-paint', surface: 'road_paint', minX: -6, maxX: 6, minZ: 12, maxZ: 22 },
  { id: 'zone-wet-pad', surface: 'asphalt_wet', minX: -48, maxX: -20, minZ: -20, maxZ: 20 },
];

export function getSurfaceProperties(
  surface: SurfaceType,
  weather: WeatherCondition = 'dry'
): SurfaceProperties {
  const base = SURFACE_CATALOG[surface];
  if (weather === 'rain' && surface === 'asphalt_dry') {
    return SURFACE_CATALOG.asphalt_wet;
  }
  if (weather === 'rain' && surface === 'ramp_12pct') {
    return {
      ...base,
      label: 'Rampa pendiente 12% (mojada)',
      muPeak: 0.55,
      muSlide: 0.46,
      crrMultiplier: 1.08,
    };
  }
  return base;
}

export function queryTrackSurfaceAt(
  x: number,
  z: number,
  weather: WeatherCondition = 'dry',
  zones: readonly SurfaceZone[] = DEFAULT_TRACK_SURFACE_ZONES
): SurfaceProperties {
  for (const zone of zones) {
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      return getSurfaceProperties(zone.surface, weather);
    }
  }
  return getSurfaceProperties(weather === 'rain' ? 'asphalt_wet' : 'asphalt_dry', weather);
}
