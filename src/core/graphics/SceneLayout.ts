/**
 * Layout procedural determinístico del mundo 3D y helpers puros de rigs.
 *
 * Convención de coordenadas del vehículo (mano derecha, Three.js):
 * - Adelante local = +X, arriba local = +Y, derecha local = +Z.
 * - Yaw (`rotation.y = yawRad`): adelante en mundo = (cos(yawRad), 0, -sin(yawRad)).
 * - Pitch: rotación sobre eje local Z (positivo = nariz arriba).
 * - Roll: rotación sobre eje local X (positivo = inclinación hacia la derecha / +Z).
 */

import type { VehicleCategory } from '../../types';
import { mulberry32 } from './ProceduralPBR';

export interface InstanceTransform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
}

export interface TrafficLightHeadInstance extends InstanceTransform {
  readonly signalId: 'tl-ns' | 'tl-ew';
}

export interface RampSpec {
  readonly x: number;
  readonly z: number;
  readonly lengthM: number;
  readonly widthM: number;
  readonly riseM: number;
  readonly gradient: number;
}

export interface PadSpec {
  readonly x: number;
  readonly z: number;
  readonly widthM: number;
  readonly depthM: number;
}

export interface RoundaboutSpec {
  readonly cx: number;
  readonly cz: number;
  readonly innerR: number;
  readonly outerR: number;
}

export interface WorldLayout {
  readonly asphaltStrips: readonly InstanceTransform[];
  readonly laneDashes: readonly InstanceTransform[];
  readonly solidLines: readonly InstanceTransform[];
  readonly zebraStripes: readonly InstanceTransform[];
  readonly parkingLines: readonly InstanceTransform[];
  readonly cones: readonly InstanceTransform[];
  readonly jalones: readonly InstanceTransform[];
  readonly trafficLightPoles: readonly InstanceTransform[];
  readonly trafficLightHeads: readonly TrafficLightHeadInstance[];
  readonly streetlights: readonly InstanceTransform[];
  readonly trees: readonly InstanceTransform[];
  readonly buildings: readonly InstanceTransform[];
  readonly guardrails: readonly InstanceTransform[];
  readonly ramp: RampSpec;
  readonly gravelPad: PadSpec;
  readonly wetPad: PadSpec;
  readonly roundabout: RoundaboutSpec;
}

export const RAIN_DROP_COUNT = 1200;

export const SHOWCASE_SPEED_MS = {
  car: 5.5,
  moto: 7.5,
} as const;

/** Constantes de draw calls para auditoría de presupuesto (< 150 DC). */
export const WORLD_INSTANCED_MESH_COUNT = 15;
export const WORLD_STANDALONE_MESH_COUNT = 4;
export const WORLD_SHADOW_CASTER_GROUPS = 7;

export const RIG_DRAW_CALLS: Record<
  VehicleCategory,
  { readonly main: number; readonly shadowCasters: number }
> = {
  sedan: { main: 8, shadowCasters: 4 },
  suv: { main: 8, shadowCasters: 3 },
  pickup: { main: 9, shadowCasters: 5 },
  motorcycle: { main: 9, shadowCasters: 5 },
};

function makeTransform(
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  rotY = 0
): InstanceTransform {
  return { x, y, z, rotY, sx, sy, sz };
}

function addZebraCrosswalk(
  target: InstanceTransform[],
  cx: number,
  cz: number,
  axis: 'x' | 'z',
  stripeCount: number,
  stripeLenM: number
): void {
  const pitch = 1.0;
  const stripeWidth = 0.5;
  const halfSpan = ((stripeCount - 1) * pitch) / 2;
  for (let i = 0; i < stripeCount; i += 1) {
    const offset = -halfSpan + i * pitch;
    if (axis === 'x') {
      // Franjas alineadas en Z, espaciadas en X
      target.push(makeTransform(cx + offset, 0.035, cz, stripeWidth, 1, stripeLenM));
    } else {
      // Franjas alineadas en X, espaciadas en Z
      target.push(makeTransform(cx, 0.035, cz + offset, stripeLenM, 1, stripeWidth));
    }
  }
}

export function buildWorldLayout(): WorldLayout {
  const rng = mulberry32(202604);

  const asphaltStrips: InstanceTransform[] = [
    // Zona urbana: eje N-S (x=0, z in [-70, 70]) y eje E-O (z=0, x in [-70, 70])
    makeTransform(0, 0.01, 0, 7.6, 1, 140),
    makeTransform(0, 0.012, 0, 140, 1, 7.6),
    // Acceso urbano secundario con STOP (z=32, x in [-45, -2])
    makeTransform(-23.5, 0.011, 32, 43, 1, 6.4),
    // Conector hacia rotonda (x in [70, 97], z=0) y acceso sur (x=110, z in [13, 54])
    makeTransform(83.5, 0.011, 0, 27, 1, 7.6),
    makeTransform(110, 0.011, 33.5, 7.6, 1, 41),
    // Autopista 2x2: sentido Este (z=-120) y sentido Oeste (z=-132)
    makeTransform(0, 0.01, -120, 240, 1, 8.8),
    makeTransform(0, 0.01, -132, 240, 1, 8.8),
    // Circuito cerrado escuela: banda principal, A2, plataforma rampa y estacionamiento
    makeTransform(0, 0.01, 120, 120, 1, 22),
    makeTransform(0, 0.011, 136, 100, 1, 9.2),
    makeTransform(5, 0.011, 152, 42, 1, 7.6),
    makeTransform(-30, 0.011, 164, 34, 1, 12),
    // Conectores laterales del circuito cerrado
    makeTransform(-49, 0.01, 136, 14, 1, 48),
    makeTransform(49, 0.01, 132, 14, 1, 38),
  ];

  const laneDashes: InstanceTransform[] = [];
  const solidLines: InstanceTransform[] = [];

  // Separadores discontinuos en zona urbana
  for (let z = -66; z <= 66; z += 6) {
    if (Math.abs(z) < 9) continue;
    laneDashes.push(makeTransform(0, 0.03, z, 0.16, 1, 2.8));
  }
  for (let x = -66; x <= 66; x += 6) {
    if (Math.abs(x) < 9) continue;
    laneDashes.push(makeTransform(x, 0.03, 0, 2.8, 1, 0.16));
  }
  // Líneas discontinuas autopista 2x2 (separación entre carriles -118/-122 y -130/-134)
  for (let x = -114; x <= 114; x += 8) {
    laneDashes.push(makeTransform(x, 0.03, -120, 3.6, 1, 0.18));
    laneDashes.push(makeTransform(x, 0.03, -132, 3.6, 1, 0.18));
  }

  // Líneas de borde en autopista
  solidLines.push(makeTransform(0, 0.028, -116, 240, 1, 0.2));
  solidLines.push(makeTransform(0, 0.028, -124, 240, 1, 0.2));
  solidLines.push(makeTransform(0, 0.028, -128, 240, 1, 0.2));
  solidLines.push(makeTransform(0, 0.028, -136, 240, 1, 0.2));

  // Líneas de detención urbanas (STOP / semáforo)
  solidLines.push(makeTransform(0, 0.032, -6.2, 7.0, 1, 0.45));
  solidLines.push(makeTransform(6.2, 0.032, 0, 0.45, 1, 7.0));
  solidLines.push(makeTransform(-5.2, 0.032, 32, 0.45, 1, 6.0));

  // Bandas paralelas continuas en pista cerrada (z=112, z=120, z=128)
  solidLines.push(makeTransform(0, 0.03, 110.2, 116, 1, 0.22));
  solidLines.push(makeTransform(0, 0.03, 113.8, 116, 1, 0.22));
  solidLines.push(makeTransform(0, 0.03, 126.2, 116, 1, 0.22));
  solidLines.push(makeTransform(0, 0.03, 129.8, 116, 1, 0.22));
  // Líneas de borde circuito A2
  solidLines.push(makeTransform(0, 0.03, 132.1, 100, 1, 0.18));
  solidLines.push(makeTransform(0, 0.03, 139.9, 100, 1, 0.18));

  // Pasos de cebra (3 cruces x 7 franjas = 21 franjas)
  const zebraStripes: InstanceTransform[] = [];
  addZebraCrosswalk(zebraStripes, 0, -8.5, 'x', 7, 3.0);
  addZebraCrosswalk(zebraStripes, 8.5, 0, 'z', 7, 3.0);
  addZebraCrosswalk(zebraStripes, 110, 20, 'x', 7, 3.0);

  // Cajones de estacionamiento en batería (6 cajones de 2.5 m x 5.0 m => 7 líneas divisorias + fondo)
  const parkingLines: InstanceTransform[] = [];
  const bayCount = 6;
  const bayWidth = 2.5;
  const bayDepth = 5.0;
  const bayStartX = -42;
  const bayCenterZ = 166.5;
  for (let i = 0; i <= bayCount; i += 1) {
    parkingLines.push(makeTransform(bayStartX + i * bayWidth, 0.032, bayCenterZ, 0.16, 1, bayDepth));
  }
  // Línea trasera de delimitación de cajones
  parkingLines.push(
    makeTransform(
      bayStartX + (bayCount * bayWidth) / 2,
      0.032,
      bayCenterZ + bayDepth / 2,
      bayCount * bayWidth,
      1,
      0.16
    )
  );

  // Conos DGT A2 (24 conos: pares formando pasillo y slalom en z=136)
  const cones: InstanceTransform[] = [];
  for (let i = 0; i < 12; i += 1) {
    const x = -44 + i * 7.2;
    const slalomOffset = i >= 3 && i <= 8 ? (i % 2 === 0 ? 1.1 : -1.1) : 0;
    cones.push(makeTransform(x, 0.25, 134.2 + slalomOffset * 0.4, 1, 1, 1));
    cones.push(makeTransform(x, 0.25, 137.8 + slalomOffset * 0.4, 1, 1, 1));
  }

  // Exactamente 5 jalones verticales en la banda principal (espaciados 7 m)
  const jalones: InstanceTransform[] = [];
  for (let i = 0; i < 5; i += 1) {
    const x = -14 + i * 7;
    const z = 120 + (i % 2 === 0 ? -0.9 : 0.9);
    jalones.push(makeTransform(x, 0.75, z, 1, 1, 1));
  }

  // Semáforos alineados con RoadGraph (tl-ns en (0, -6) y tl-ew en (6, 0))
  const trafficLightPoles: InstanceTransform[] = [
    makeTransform(-4.2, 2.4, -6, 1, 1, 1),
    makeTransform(6, 2.4, 4.2, 1, 1, 1),
  ];
  const trafficLightHeads: TrafficLightHeadInstance[] = [
    { ...makeTransform(-4.2, 4.35, -6, 1, 1, 1, 0), signalId: 'tl-ns' },
    { ...makeTransform(6, 4.35, 4.2, 1, 1, 1, Math.PI / 2), signalId: 'tl-ew' },
  ];

  // Farolas a lo largo de ejes urbanos y autopista (20 unidades)
  const streetlights: InstanceTransform[] = [];
  for (const x of [-52, -28, 28, 52]) {
    streetlights.push(makeTransform(x, 3.5, -5.2, 1, 1, 1));
    streetlights.push(makeTransform(x, 3.5, 5.2, 1, 1, 1));
  }
  for (const z of [-52, -28, 28, 52]) {
    streetlights.push(makeTransform(-5.2, 3.5, z, 1, 1, 1));
  }
  for (const x of [-90, -54, -18, 18, 54, 90]) {
    streetlights.push(makeTransform(x, 3.5, -126, 1, 1, 1));
  }
  streetlights.push(makeTransform(110, 3.5, 0, 1, 1, 1));
  streetlights.push(makeTransform(0, 3.5, 108, 1, 1, 1));

  // Guardarraíles de autopista (mediana central en z=-126 y exteriores en z=-115 / -137)
  const guardrails: InstanceTransform[] = [];
  for (let x = -112; x <= 112; x += 16) {
    guardrails.push(makeTransform(x, 0.55, -126, 15.6, 1, 1));
    guardrails.push(makeTransform(x, 0.55, -115, 15.6, 1, 1));
    guardrails.push(makeTransform(x, 0.55, -137, 15.6, 1, 1));
  }

  // Edificios urbanos (24 bloques fuera de calzadas)
  const buildings: InstanceTransform[] = [];
  const blockAnchors: readonly [number, number][] = [
    [-26, -26], [-48, -26], [-26, -48], [-48, -48],
    [26, -26], [48, -26], [26, -48], [48, -48],
    [-26, 52], [-48, 52], [-26, 18], [-48, 18],
    [26, 26], [48, 26], [26, 50], [48, 50],
    [76, -26], [76, 26], [136, -24], [136, 24],
    [-76, -26], [-76, 26], [-76, -54], [76, -54],
  ];
  for (const [bx, bz] of blockAnchors) {
    const w = 10 + rng() * 6;
    const d = 10 + rng() * 6;
    const h = 8 + rng() * 18;
    buildings.push(makeTransform(bx, h / 2, bz, w, h, d));
  }

  // Árboles procedurales (60 instancias evitando calzadas y pistas)
  const trees: InstanceTransform[] = [];
  let attempts = 0;
  while (trees.length < 60 && attempts < 500) {
    attempts += 1;
    const tx = -125 + rng() * 265;
    const tz = -155 + rng() * 340;
    const onUrbanRoad = (Math.abs(tx) < 11 && Math.abs(tz) < 76) || (Math.abs(tz) < 11 && Math.abs(tx) < 102);
    const onStopRoad = tx > -50 && tx < 0 && Math.abs(tz - 32) < 9;
    const onRoundabout = Math.hypot(tx - 110, tz) < 20 || (Math.abs(tx - 110) < 9 && tz > 0 && tz < 60);
    const onHighway = tz < -110 && tz > -142;
    const onTrack = tx > -68 && tx < 68 && tz > 102 && tz < 176;
    const nearBuilding = buildings.some((b) => Math.abs(tx - b.x) < b.sx * 0.72 + 2.5 && Math.abs(tz - b.z) < b.sz * 0.72 + 2.5);
    if (onUrbanRoad || onStopRoad || onRoundabout || onHighway || onTrack || nearBuilding) {
      continue;
    }
    const scale = 0.8 + rng() * 0.55;
    trees.push(makeTransform(tx, 0, tz, scale, scale, scale, rng() * Math.PI * 2));
  }

  return {
    asphaltStrips,
    laneDashes,
    solidLines,
    zebraStripes,
    parkingLines,
    cones,
    jalones,
    trafficLightPoles,
    trafficLightHeads,
    streetlights,
    trees,
    buildings,
    guardrails,
    ramp: {
      x: 5,
      z: 152,
      lengthM: 20,
      widthM: 4,
      riseM: 2.4,
      gradient: 0.12,
    },
    gravelPad: {
      x: 40,
      z: 160,
      widthM: 30,
      depthM: 20,
    },
    wetPad: {
      x: -40,
      z: 145,
      widthM: 30,
      depthM: 10,
    },
    roundabout: {
      cx: 110,
      cz: 0,
      innerR: 8,
      outerR: 14,
    },
  };
}

/**
 * Recorrido continuo en estadio dentro del circuito cerrado (z in [112, 128], x in [-45, 45]).
 * Garantiza posición y rumbo tangente continuos (C⁰/C¹).
 */
export function computeShowcasePose(
  tSeconds: number,
  isMoto: boolean
): { x: number; z: number; yawRad: number; curvature: number } {
  const speed = isMoto ? SHOWCASE_SPEED_MS.moto : SHOWCASE_SPEED_MS.car;
  const straightLen = 90;
  const radius = 8;
  const halfArc = Math.PI * radius;
  const perimeter = straightLen * 2 + halfArc * 2;
  const rawS = Math.max(0, tSeconds) * speed;
  const s = rawS % perimeter;

  if (s < straightLen) {
    return {
      x: -45 + s,
      z: 128,
      yawRad: 0,
      curvature: 0,
    };
  }

  if (s < straightLen + halfArc) {
    const arcS = s - straightLen;
    const angle = Math.PI / 2 - arcS / radius;
    return {
      x: 45 + radius * Math.cos(angle),
      z: 120 + radius * Math.sin(angle),
      yawRad: Math.PI / 2 - angle,
      curvature: 1 / radius,
    };
  }

  if (s < straightLen * 2 + halfArc) {
    const segS = s - (straightLen + halfArc);
    return {
      x: 45 - segS,
      z: 112,
      yawRad: Math.PI,
      curvature: 0,
    };
  }

  const arcS = s - (straightLen * 2 + halfArc);
  const angle = -Math.PI / 2 - arcS / radius;
  return {
    x: -45 + radius * Math.cos(angle),
    z: 120 + radius * Math.sin(angle),
    yawRad: Math.PI / 2 - angle,
    curvature: 1 / radius,
  };
}

/** Genera tripletas (x, y, z) determinísticas de gotas de lluvia. */
export function generateRainDrops(
  count: number,
  seed: number,
  halfExtentM = 30,
  heightM = 24
): Float32Array {
  const safeCount = Math.max(0, Math.round(count));
  const out = new Float32Array(safeCount * 3);
  const rng = mulberry32(seed);
  for (let i = 0; i < safeCount; i += 1) {
    out[i * 3] = (rng() * 2 - 1) * halfExtentM;
    out[i * 3 + 1] = rng() * heightM;
    out[i * 3 + 2] = (rng() * 2 - 1) * halfExtentM;
  }
  return out;
}

/** Número de cajas de carga visibles en batea (0..6; 850 kg => 5 cajas). */
export function computeBedCargoCrates(payloadKg: number, maxPayloadKg: number): number {
  if (payloadKg <= 0 || maxPayloadKg <= 0) {
    return 0;
  }
  const clampedKg = Math.min(payloadKg, maxPayloadKg);
  const count = Math.ceil(clampedKg / 170);
  return Math.max(1, Math.min(6, count));
}

/** Calcula hundimiento trasero (rear squat) y cabeceo positivo (nariz arriba) del rig. */
export function computeRigBodyOffsets(
  profile: { wheelbaseM: number; maxSquatM: number; category: VehicleCategory },
  rearSquatM: number
): { pitchRad: number; rearDropM: number; bodyDropM: number } {
  if (profile.category === 'motorcycle' || profile.wheelbaseM <= 0) {
    return { pitchRad: 0, rearDropM: 0, bodyDropM: 0 };
  }
  const rearDropM = Math.max(0, rearSquatM);
  const pitchRad = Math.atan(rearDropM / profile.wheelbaseM);
  const bodyDropM = rearDropM * 0.5;
  return { pitchRad, rearDropM, bodyDropM };
}

/** Estimación determinística de draw calls totales de la escena para validar < 150 DC. */
export function estimateSceneDrawCalls(opts: {
  category: VehicleCategory;
  rain: boolean;
  shadows: boolean;
  mirrors: boolean;
  traffic?: boolean;
}): number {
  const rig = RIG_DRAW_CALLS[opts.category];
  const worldMain = WORLD_INSTANCED_MESH_COUNT + WORLD_STANDALONE_MESH_COUNT;
  const worldShadows = opts.shadows ? WORLD_SHADOW_CASTER_GROUPS : 0;
  const rigShadows = opts.shadows ? rig.shadowCasters : 0;
  const rainCalls = opts.rain ? 1 : 0;
  const mirrorCalls = opts.mirrors ? (opts.category === 'motorcycle' ? 2 : 1) : 0;
  const trafficCalls = opts.traffic ? (opts.shadows ? 9 : 7) : 0;
  return worldMain + worldShadows + rig.main + rigShadows + rainCalls + mirrorCalls + trafficCalls;
}
