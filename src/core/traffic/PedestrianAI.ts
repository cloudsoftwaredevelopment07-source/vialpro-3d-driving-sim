import type {
  CrosswalkSpec,
  PedestrianState,
  TrafficLightState,
} from '../../types/traffic';
import type { RoadGraphData } from './RoadGraph';

export interface ApproachingHazardVehicle {
  readonly x: number;
  readonly z: number;
  readonly speedMs: number;
}

export interface CrosswalkConflictResult {
  readonly hasConflict: boolean;
  readonly crosswalkId: string | null;
  readonly pedestrianId: string | null;
  readonly distanceM: number;
}

function getCrosswalkCoords(cw: CrosswalkSpec, progress: number): { x: number; z: number; headingRad: number } {
  const p = Math.max(0, Math.min(1, progress));
  const dx = cw.endX - cw.startX;
  const dz = cw.endZ - cw.startZ;
  return {
    x: cw.startX + dx * p,
    z: cw.startZ + dz * p,
    headingRad: Math.atan2(dz, dx),
  };
}

export function createPedestrian(
  graph: RoadGraphData,
  id: string,
  crosswalkId: string,
  speedMs = 1.35
): PedestrianState {
  const cw = graph.crosswalks[crosswalkId];
  if (!cw) {
    throw new Error(`Paso peatonal desconocido: ${crosswalkId}`);
  }
  const start = getCrosswalkCoords(cw, 0);
  return {
    id,
    crosswalkId,
    x: start.x,
    z: start.z,
    headingRad: start.headingRad,
    speedMs: Math.max(0.6, speedMs),
    state: 'waiting',
    progress: 0,
  };
}

/**
 * Avanza peatones reactivos sobre pasos peatonales semaforizados y no semaforizados.
 * Incluye pausa defensiva de autopreservación si detecta un vehículo con TTC < 1.2 s a alta velocidad.
 */
export function stepPedestrians(
  graph: RoadGraphData,
  pedestrians: readonly PedestrianState[],
  signals: readonly TrafficLightState[],
  dt: number,
  approachingVehicles: readonly ApproachingHazardVehicle[] = []
): PedestrianState[] {
  const safeDt = Math.max(0, Math.min(0.1, dt));

  return pedestrians.map((ped) => {
    const cw = graph.crosswalks[ped.crosswalkId];
    if (!cw || ped.state === 'cleared') {
      return { ...ped };
    }

    const controlledSignal = cw.controlledByLightId
      ? signals.find((s) => s.id === cw.controlledByLightId)
      : undefined;

    // En pasos semaforizados el peatón espera mientras el tráfico vehicular tiene verde o amarillo.
    const canStartSignal = !controlledSignal || controlledSignal.phase === 'red';

    // Detección de peligro inmediato para autopreservación.
    const imminentDanger = approachingVehicles.some((veh) => {
      if (veh.speedMs <= 3.0) return false;
      const dist = Math.hypot(veh.x - ped.x, veh.z - ped.z);
      if (dist > 14) return false;
      const ttc = dist / veh.speedMs;
      return ttc < 1.2;
    });

    let nextState: PedestrianState['state'] = ped.state;
    let nextProgress = ped.progress;

    if (ped.state === 'waiting' && canStartSignal && !imminentDanger) {
      nextState = 'crossing';
    }
    if (nextState === 'crossing' && !imminentDanger) {
      nextProgress = Math.min(1, ped.progress + (ped.speedMs * safeDt) / Math.max(1, cw.lengthM));
      if (nextProgress >= 1) {
        nextState = 'cleared';
      }
    }

    const pos = getCrosswalkCoords(cw, nextProgress);
    return {
      ...ped,
      x: pos.x,
      z: pos.z,
      headingRad: pos.headingRad,
      state: nextState,
      progress: nextProgress,
    };
  });
}

/**
 * Evalúa si el vehículo ego invade un paso de cebra con peatón cruzando
 * o no cede el paso a velocidad incompatible.
 */
export function evaluateCrosswalkConflicts(
  graph: RoadGraphData,
  pedestrians: readonly PedestrianState[],
  egoX: number,
  egoZ: number,
  egoSpeedMs: number
): CrosswalkConflictResult {
  for (const ped of pedestrians) {
    if (ped.state !== 'crossing') continue;
    const cw = graph.crosswalks[ped.crosswalkId];
    if (!cw) continue;

    const midX = (cw.startX + cw.endX) * 0.5;
    const midZ = (cw.startZ + cw.endZ) * 0.5;
    const distToCenter = Math.hypot(egoX - midX, egoZ - midZ);
    const distToPed = Math.hypot(egoX - ped.x, egoZ - ped.z);

    if (distToCenter <= Math.max(4.0, cw.lengthM * 0.55) && egoSpeedMs > 1.2) {
      return {
        hasConflict: true,
        crosswalkId: cw.id,
        pedestrianId: ped.id,
        distanceM: distToPed,
      };
    }
  }

  return {
    hasConflict: false,
    crosswalkId: null,
    pedestrianId: null,
    distanceM: Number.POSITIVE_INFINITY,
  };
}
