import type {
  PedestrianState,
  TrafficLightState,
  TrafficVehicleState,
} from '../../types/traffic';
import {
  projectPointToRoadGraph,
  sampleLanePose,
  type RoadGraphData,
} from './RoadGraph';

export interface IdmParams {
  readonly minGapM: number;
  readonly timeHeadwayS: number;
  readonly maxAccelMs2: number;
  readonly comfortDecelMs2: number;
  readonly maxDecelMs2: number;
  readonly exponent: number;
}

export interface MobilParams {
  readonly politeness: number;
  readonly thresholdAccelMs2: number;
  readonly safeBrakingLimitMs2: number;
  readonly rightLaneBiasMs2: number;
  readonly minPhysicalGapM: number;
  readonly cooldownS: number;
}

export const DEFAULT_IDM_PARAMS: IdmParams = {
  minGapM: 2.5,
  timeHeadwayS: 1.6,
  maxAccelMs2: 1.8,
  comfortDecelMs2: 2.6,
  maxDecelMs2: 8.0,
  exponent: 4,
};

export const DEFAULT_MOBIL_PARAMS: MobilParams = {
  politeness: 0.35,
  thresholdAccelMs2: 0.2,
  safeBrakingLimitMs2: 4.0,
  rightLaneBiasMs2: 0.15,
  minPhysicalGapM: 4.5,
  cooldownS: 4.0,
};

export interface EgoVehiclePose {
  readonly x: number;
  readonly z: number;
  readonly speedMs: number;
  readonly lengthM: number;
}

export interface EgoLeadMetrics {
  readonly leaderId: string | null;
  readonly gapM: number;
  readonly headwaySeconds: number;
  readonly ttcSeconds: number;
}

export interface LaneChangeDecision {
  readonly shouldChange: boolean;
  readonly targetLaneId: string | null;
  readonly direction: 'left' | 'right' | 'none';
  readonly incentiveMs2: number;
  readonly blockedBySafety: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Ecuación Intelligent Driver Model (IDM) de Treiber con acotación segura de brecha.
 */
export function computeIdmAcceleration(
  speedMs: number,
  desiredSpeedMs: number,
  netGapM: number,
  approachingRateMs: number,
  params: IdmParams = DEFAULT_IDM_PARAMS
): number {
  const v = Math.max(0, speedMs);
  if (desiredSpeedMs <= 0.01) {
    return v > 0 ? -Math.min(params.maxDecelMs2, Math.max(params.comfortDecelMs2, v * 2.0)) : 0;
  }
  const v0 = Math.max(0.5, desiredSpeedMs);
  const freeTerm = 1 - Math.pow(v / v0, params.exponent);

  if (!Number.isFinite(netGapM) || netGapM > 200) {
    return clamp(params.maxAccelMs2 * freeTerm, -params.maxDecelMs2, params.maxAccelMs2);
  }

  const safeGap = Math.max(0.05, netGapM);
  const sStar =
    params.minGapM +
    Math.max(
      0,
      v * params.timeHeadwayS +
        (v * approachingRateMs) / (2 * Math.sqrt(params.maxAccelMs2 * params.comfortDecelMs2))
    );
  const interactionTerm = Math.pow(sStar / safeGap, 2);
  return clamp(
    params.maxAccelMs2 * (freeTerm - interactionTerm),
    -params.maxDecelMs2,
    params.maxAccelMs2
  );
}

interface ObstacleRef {
  readonly gapM: number;
  readonly approachingRateMs: number;
  readonly isSignalOrPedestrian: boolean;
  readonly hardStopLimit: boolean;
}

function findNearestVehicleInLane(
  laneId: string,
  sRef: number,
  refLengthM: number,
  vehicles: readonly TrafficVehicleState[],
  ignoreId: string,
  direction: 'ahead' | 'behind'
): { vehicle: TrafficVehicleState; netGapM: number } | null {
  let best: { vehicle: TrafficVehicleState; netGapM: number } | null = null;
  for (const other of vehicles) {
    if (other.id === ignoreId || other.laneId !== laneId) continue;
    if (direction === 'ahead' && other.s > sRef) {
      const gap = other.s - other.lengthM * 0.5 - (sRef + refLengthM * 0.5);
      if (!best || gap < best.netGapM) {
        best = { vehicle: other, netGapM: gap };
      }
    } else if (direction === 'behind' && other.s < sRef) {
      const gap = sRef - refLengthM * 0.5 - (other.s + other.lengthM * 0.5);
      if (!best || gap < best.netGapM) {
        best = { vehicle: other, netGapM: gap };
      }
    }
  }
  return best;
}

function findObstacleForVehicle(
  graph: RoadGraphData,
  v: TrafficVehicleState,
  vehicles: readonly TrafficVehicleState[],
  signals: readonly TrafficLightState[],
  pedestrians: readonly PedestrianState[],
  ego?: EgoVehiclePose
): ObstacleRef {
  const lane = graph.lanes[v.laneId];
  const frontS = v.s + v.lengthM * 0.5;
  let best: ObstacleRef = {
    gapM: Number.POSITIVE_INFINITY,
    approachingRateMs: 0,
    isSignalOrPedestrian: false,
    hardStopLimit: false,
  };

  const consider = (cand: ObstacleRef) => {
    if (cand.gapM < best.gapM) {
      best = cand;
    }
  };

  // 1. Vehículo líder en el mismo carril o primer carril conectado.
  const aheadSame = findNearestVehicleInLane(v.laneId, v.s, v.lengthM, vehicles, v.id, 'ahead');
  if (aheadSame) {
    consider({
      gapM: aheadSame.netGapM,
      approachingRateMs: v.speedMs - aheadSame.vehicle.speedMs,
      isSignalOrPedestrian: false,
      hardStopLimit: false,
    });
  } else if (lane && lane.nextLaneIds.length > 0) {
    const nextId = lane.nextLaneIds[0];
    if (nextId) {
      let bestNext: TrafficVehicleState | null = null;
      let bestNextS = Number.POSITIVE_INFINITY;
      for (const other of vehicles) {
        if (other.id === v.id || other.laneId !== nextId) continue;
        if (other.s < bestNextS) {
          bestNextS = other.s;
          bestNext = other;
        }
      }
      if (bestNext) {
        const gap = lane.lengthM + bestNext.s - bestNext.lengthM * 0.5 - frontS;
        consider({
          gapM: gap,
          approachingRateMs: v.speedMs - bestNext.speedMs,
          isSignalOrPedestrian: false,
          hardStopLimit: false,
        });
      }
    }
  }

  // 2. Vehículo del alumno proyectado sobre la red (la IA nunca lo embiste).
  if (ego) {
    const egoProj = projectPointToRoadGraph(graph, ego.x, ego.z);
    if (egoProj && egoProj.laneId === v.laneId && Math.abs(egoProj.lateralOffsetM) < 2.2) {
      if (egoProj.s > v.s) {
        const gap = egoProj.s - ego.lengthM * 0.5 - frontS;
        consider({
          gapM: gap,
          approachingRateMs: v.speedMs - ego.speedMs,
          isSignalOrPedestrian: false,
          hardStopLimit: false,
        });
      }
    }
  }

  // 3. Semáforo rojo o amarillo frenable en línea de detención.
  if (lane?.trafficLightId && lane.stopLineSM !== undefined) {
    const signal = signals.find((s) => s.id === lane.trafficLightId);
    const stopTargetS = lane.stopLineSM - 1.0;
    const distToStop = stopTargetS - frontS;
    if (signal && distToStop >= -0.8) {
      const canStopYellow =
        signal.phase === 'yellow' && distToStop >= (v.speedMs * v.speedMs) / (2 * 3.5);
      if (signal.phase === 'red' || canStopYellow) {
        consider({
          gapM: Math.max(0.05, distToStop),
          approachingRateMs: v.speedMs,
          isSignalOrPedestrian: true,
          hardStopLimit: true,
        });
      }
    }
  }

  // 4. Paso de cebra ocupado por peatón en cruce.
  if (lane?.crosswalkId) {
    const stopS = (lane.stopLineSM ?? lane.lengthM - 4) - 1.0;
    const distToCw = stopS - frontS;
    const hasCrossingPed = pedestrians.some(
      (p) => p.crosswalkId === lane.crosswalkId && p.state === 'crossing'
    );
    if (hasCrossingPed && distToCw >= -0.8) {
      consider({
        gapM: Math.max(0.05, distToCw),
        approachingRateMs: v.speedMs,
        isSignalOrPedestrian: true,
        hardStopLimit: true,
      });
    }
  }

  // 5. Ceda el paso en entrada a rotonda si circula tráfico prioritario en el anillo cercano.
  if (lane?.stopSign === 'ROUNDABOUT_YIELD' && lane.stopLineSM !== undefined) {
    const distToYield = lane.stopLineSM - 1.0 - frontS;
    if (distToYield >= -0.5 && distToYield < 18) {
      const ringConflict = vehicles.some((other) => {
        if (other.id === v.id) return false;
        const otherLane = graph.lanes[other.laneId];
        if (!otherLane?.isRoundaboutRing) return false;
        const dist = Math.hypot(other.x - v.x, other.z - v.z);
        return dist < Math.max(12, other.speedMs * 4.0);
      });
      if (ringConflict) {
        consider({
          gapM: Math.max(0.05, distToYield),
          approachingRateMs: v.speedMs,
          isSignalOrPedestrian: true,
          hardStopLimit: true,
        });
      }
    }
  }

  return best;
}

/**
 * Evalúa el criterio MOBIL (minimizar frenada total con factor de cortesía p)
 * exigiendo siempre seguridad física y desaceleración acotada del nuevo seguidor.
 */
export function evaluateMobilLaneChange(
  graph: RoadGraphData,
  subject: TrafficVehicleState,
  vehicles: readonly TrafficVehicleState[],
  idmParams: IdmParams = DEFAULT_IDM_PARAMS,
  mobilParams: MobilParams = DEFAULT_MOBIL_PARAMS
): LaneChangeDecision {
  if ((subject.laneChangeCooldownS ?? 0) > 0) {
    return {
      shouldChange: false,
      targetLaneId: null,
      direction: 'none',
      incentiveMs2: 0,
      blockedBySafety: false,
    };
  }

  const currentLane = graph.lanes[subject.laneId];
  if (!currentLane) {
    return {
      shouldChange: false,
      targetLaneId: null,
      direction: 'none',
      incentiveMs2: 0,
      blockedBySafety: false,
    };
  }

  const candidates: { id: string; dir: 'left' | 'right' }[] = [];
  if (currentLane.adjacentLeftLaneId) {
    candidates.push({ id: currentLane.adjacentLeftLaneId, dir: 'left' });
  }
  if (currentLane.adjacentRightLaneId) {
    candidates.push({ id: currentLane.adjacentRightLaneId, dir: 'right' });
  }

  const curLeader = findNearestVehicleInLane(
    subject.laneId,
    subject.s,
    subject.lengthM,
    vehicles,
    subject.id,
    'ahead'
  );
  const aSelfBefore = computeIdmAcceleration(
    subject.speedMs,
    subject.targetSpeedMs,
    curLeader ? curLeader.netGapM : Number.POSITIVE_INFINITY,
    curLeader ? subject.speedMs - curLeader.vehicle.speedMs : 0,
    idmParams
  );

  let bestDecision: LaneChangeDecision = {
    shouldChange: false,
    targetLaneId: null,
    direction: 'none',
    incentiveMs2: 0,
    blockedBySafety: false,
  };

  const p = subject.politeness ?? mobilParams.politeness;

  for (const cand of candidates) {
    const newLeader = findNearestVehicleInLane(
      cand.id,
      subject.s,
      subject.lengthM,
      vehicles,
      subject.id,
      'ahead'
    );
    const newFollower = findNearestVehicleInLane(
      cand.id,
      subject.s,
      subject.lengthM,
      vehicles,
      subject.id,
      'behind'
    );

    // Chequeo obligatorio de holgura física.
    if (newLeader && newLeader.netGapM < mobilParams.minPhysicalGapM) {
      bestDecision = { ...bestDecision, blockedBySafety: true };
      continue;
    }
    if (newFollower && newFollower.netGapM < mobilParams.minPhysicalGapM) {
      bestDecision = { ...bestDecision, blockedBySafety: true };
      continue;
    }

    // Chequeo de seguridad sobre desaceleración inducida al nuevo seguidor.
    let followerDiff = 0;
    if (newFollower) {
      const fBefore = computeIdmAcceleration(
        newFollower.vehicle.speedMs,
        newFollower.vehicle.targetSpeedMs,
        newLeader
          ? newLeader.vehicle.s -
              newLeader.vehicle.lengthM * 0.5 -
              (newFollower.vehicle.s + newFollower.vehicle.lengthM * 0.5)
          : Number.POSITIVE_INFINITY,
        newLeader ? newFollower.vehicle.speedMs - newLeader.vehicle.speedMs : 0,
        idmParams
      );
      const fAfter = computeIdmAcceleration(
        newFollower.vehicle.speedMs,
        newFollower.vehicle.targetSpeedMs,
        newFollower.netGapM,
        newFollower.vehicle.speedMs - subject.speedMs,
        idmParams
      );
      if (fAfter < -mobilParams.safeBrakingLimitMs2) {
        bestDecision = { ...bestDecision, blockedBySafety: true };
        continue;
      }
      followerDiff = fAfter - fBefore;
    }

    const aSelfAfter = computeIdmAcceleration(
      subject.speedMs,
      subject.targetSpeedMs,
      newLeader ? newLeader.netGapM : Number.POSITIVE_INFINITY,
      newLeader ? subject.speedMs - newLeader.vehicle.speedMs : 0,
      idmParams
    );

    const bias =
      cand.dir === 'right'
        ? mobilParams.rightLaneBiasMs2
        : -mobilParams.rightLaneBiasMs2;
    const incentive = aSelfAfter - aSelfBefore + p * followerDiff + bias;

    if (incentive > mobilParams.thresholdAccelMs2 && incentive > bestDecision.incentiveMs2) {
      bestDecision = {
        shouldChange: true,
        targetLaneId: cand.id,
        direction: cand.dir,
        incentiveMs2: incentive,
        blockedBySafety: false,
      };
    }
  }

  return bestDecision;
}

/**
 * Avanza todos los agentes IA usando integración balística exacta de Treiber (v >= 0),
 * obstáculos virtuales de semáforo/paso peatonal/rotonda y cambios de carril MOBIL.
 */
export function stepTrafficSimulation(
  graph: RoadGraphData,
  vehicles: readonly TrafficVehicleState[],
  signals: readonly TrafficLightState[],
  pedestrians: readonly PedestrianState[],
  dt: number,
  options?: {
    ego?: EgoVehiclePose;
    enableMobil?: boolean;
    idmParams?: IdmParams;
    mobilParams?: MobilParams;
  }
): TrafficVehicleState[] {
  const safeDt = Math.max(0, Math.min(0.1, dt));
  if (safeDt === 0) return vehicles.map((v) => ({ ...v }));

  const idm = options?.idmParams ?? DEFAULT_IDM_PARAMS;
  const mobil = options?.mobilParams ?? DEFAULT_MOBIL_PARAMS;
  const enableMobil = options?.enableMobil ?? true;

  // Copia de trabajo para evaluar cambios de carril sin interferencias de orden.
  const laneChanges = new Map<string, LaneChangeDecision>();
  if (enableMobil) {
    for (const v of vehicles) {
      const decision = evaluateMobilLaneChange(graph, v, vehicles, idm, mobil);
      if (decision.shouldChange && decision.targetLaneId) {
        laneChanges.set(v.id, decision);
      }
    }
  }

  const nextVehicles: TrafficVehicleState[] = [];
  for (const v of vehicles) {
    const lc = laneChanges.get(v.id);
    const activeLaneId = lc?.shouldChange && lc.targetLaneId ? lc.targetLaneId : v.laneId;
    const activeLane = graph.lanes[activeLaneId];
    if (!activeLane) {
      nextVehicles.push({ ...v });
      continue;
    }

    const obstacle = findObstacleForVehicle(
      graph,
      { ...v, laneId: activeLaneId },
      vehicles,
      signals,
      pedestrians,
      options?.ego
    );

    const accel = computeIdmAcceleration(
      v.speedMs,
      v.targetSpeedMs,
      obstacle.gapM,
      obstacle.approachingRateMs,
      idm
    );

    // Integración balística exacta de Treiber: jamás permite velocidad negativa.
    let nextSpeedMs = v.speedMs;
    let ds = 0;
    if (v.speedMs + accel * safeDt < 0) {
      const decel = Math.max(1e-6, -accel);
      const tStop = v.speedMs / decel;
      ds = 0.5 * v.speedMs * tStop;
      nextSpeedMs = 0;
    } else {
      nextSpeedMs = Math.max(0, v.speedMs + accel * safeDt);
      ds = 0.5 * (v.speedMs + nextSpeedMs) * safeDt;
    }

    // Guarda dura para no invadir línea de detención en rojo ni solapar vehículo líder.
    if (obstacle.hardStopLimit && obstacle.gapM <= ds + 0.15) {
      ds = Math.max(0, obstacle.gapM - 0.15);
      nextSpeedMs = 0;
    } else if (obstacle.isSignalOrPedestrian && nextSpeedMs < 0.05 && obstacle.gapM < 4.5 && accel <= 0.1) {
      nextSpeedMs = 0;
      ds = 0;
    } else if (!obstacle.isSignalOrPedestrian && Number.isFinite(obstacle.gapM) && obstacle.gapM < ds + 0.6) {
      ds = Math.max(0, obstacle.gapM - 0.6);
      nextSpeedMs = Math.min(nextSpeedMs, Math.max(0, v.speedMs - obstacle.approachingRateMs));
    }

    let nextS = v.s + ds;
    let finalLaneId = activeLaneId;
    if (nextS > activeLane.lengthM) {
      const nextId = activeLane.nextLaneIds[0];
      if (nextId && graph.lanes[nextId]) {
        nextS -= activeLane.lengthM;
        finalLaneId = nextId;
      } else {
        nextS = activeLane.lengthM;
        nextSpeedMs = 0;
      }
    }

    const pose = sampleLanePose(graph, finalLaneId, nextS);
    const isStoppedForSignal =
      obstacle.isSignalOrPedestrian && nextSpeedMs < 0.15 && obstacle.gapM < 6.0;

    nextVehicles.push({
      ...v,
      laneId: finalLaneId,
      s: nextS,
      x: pose.x,
      z: pose.z,
      yawRad: pose.yawRad,
      speedMs: nextSpeedMs,
      accelerationMs2: accel,
      isStoppedForSignal,
      laneChangeCooldownS: lc?.shouldChange
        ? mobil.cooldownS
        : Math.max(0, (v.laneChangeCooldownS ?? 0) - safeDt),
      turnIndicator: lc?.shouldChange ? lc.direction : 'none',
    });
  }

  return nextVehicles;
}

/**
 * Evento defensivo SIPDE: reduce bruscamente la velocidad deseada de un líder IA
 * para evaluar la anticipación y brecha de seguimiento del alumno.
 */
export function triggerDefensiveLeadBrake(
  vehicles: readonly TrafficVehicleState[],
  leaderId: string,
  targetSpeedMs: number
): TrafficVehicleState[] {
  const clampedTarget = Math.max(0, targetSpeedMs);
  return vehicles.map((v) =>
    v.id === leaderId
      ? {
          ...v,
          targetSpeedMs: clampedTarget,
          accelerationMs2: Math.min(v.accelerationMs2, -4.5),
        }
      : { ...v }
  );
}

/**
 * Calcula brecha neta, tiempo de seguimiento (headway) y TTC respecto al líder del mismo carril.
 */
export function computeEgoLeadMetrics(
  graph: RoadGraphData,
  vehicles: readonly TrafficVehicleState[],
  ego: EgoVehiclePose
): EgoLeadMetrics {
  const egoProj = projectPointToRoadGraph(graph, ego.x, ego.z);
  if (!egoProj) {
    return {
      leaderId: null,
      gapM: Number.POSITIVE_INFINITY,
      headwaySeconds: Number.POSITIVE_INFINITY,
      ttcSeconds: Number.POSITIVE_INFINITY,
    };
  }

  const egoFrontS = egoProj.s + ego.lengthM * 0.5;
  let bestVehicle: TrafficVehicleState | null = null;
  let bestGapM = Number.POSITIVE_INFINITY;

  for (const v of vehicles) {
    if (v.laneId !== egoProj.laneId) continue;
    const gap = v.s - v.lengthM * 0.5 - egoFrontS;
    if (gap > -0.5 && gap < bestGapM) {
      bestGapM = Math.max(0, gap);
      bestVehicle = v;
    }
  }

  if (!bestVehicle) {
    return {
      leaderId: null,
      gapM: Number.POSITIVE_INFINITY,
      headwaySeconds: Number.POSITIVE_INFINITY,
      ttcSeconds: Number.POSITIVE_INFINITY,
    };
  }

  const headwaySeconds = ego.speedMs > 0.5 ? bestGapM / ego.speedMs : Number.POSITIVE_INFINITY;
  const closingSpeedMs = ego.speedMs - bestVehicle.speedMs;
  const ttcSeconds =
    closingSpeedMs > 0.25 ? bestGapM / closingSpeedMs : Number.POSITIVE_INFINITY;

  return {
    leaderId: bestVehicle.id,
    gapM: bestGapM,
    headwaySeconds,
    ttcSeconds,
  };
}
