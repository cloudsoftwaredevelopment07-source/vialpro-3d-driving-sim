import type {
  CrosswalkSpec,
  LaneNode,
  LaneSegment,
  TrafficLightPhase,
  TrafficLightState,
  TrafficSignalConfig,
} from '../../types/traffic';

export interface RoadGraphData {
  readonly nodes: Record<string, LaneNode>;
  readonly lanes: Record<string, LaneSegment>;
  readonly signals: readonly TrafficSignalConfig[];
  readonly crosswalks: Record<string, CrosswalkSpec>;
}

export interface LanePoseSample {
  readonly x: number;
  readonly z: number;
  readonly yawRad: number;
  readonly speedLimitKmh: number;
  readonly laneWidthM: number;
}

export interface RoadProjectionResult {
  readonly laneId: string;
  readonly s: number;
  readonly lateralOffsetM: number;
  readonly distanceToCenterM: number;
  readonly isCurbInvasion: boolean;
  readonly speedLimitKmh: number;
  readonly lane: LaneSegment;
}

function makeLane(
  nodes: Record<string, LaneNode>,
  cfg: Omit<LaneSegment, 'lengthM'>
): LaneSegment {
  const from = nodes[cfg.fromNodeId];
  const to = nodes[cfg.toNodeId];
  if (!from || !to) {
    throw new Error(`Nodo faltante para carril ${cfg.id}: ${cfg.fromNodeId} -> ${cfg.toNodeId}`);
  }
  const lengthM = Math.hypot(to.x - from.x, to.z - from.z);
  return {
    ...cfg,
    lengthM: Math.max(0.1, lengthM),
  };
}

/**
 * Red vial unificada que conecta las tres zonas del simulador:
 * - Zona Urbana (intersección semaforizada NS/EO, STOP, pasos de cebra y rotonda)
 * - Autopista 2x2 (carriles paralelos Este/Oeste para adelantamientos MOBIL)
 * - Circuito Cerrado Escuela (prácticas, A2 rápido, rampa 12 % y estacionamiento)
 */
export function createDefaultRoadGraph(): RoadGraphData {
  const nodes: Record<string, LaneNode> = {
    // Intersección urbana principal centrada en (0, 0)
    'u-n-start': { id: 'u-n-start', x: 0, z: -70, speedLimitKmh: 50, nextIds: ['u-n-stop'], laneWidthM: 3.5 },
    'u-n-stop': { id: 'u-n-stop', x: 0, z: -6, speedLimitKmh: 50, nextIds: ['u-s-end'], laneWidthM: 3.5, isStopLine: true, trafficLightId: 'tl-ns', isCrosswalk: true },
    'u-s-end': { id: 'u-s-end', x: 0, z: 70, speedLimitKmh: 50, nextIds: ['u-n-start'], laneWidthM: 3.5 },

    'u-e-start': { id: 'u-e-start', x: 70, z: 0, speedLimitKmh: 50, nextIds: ['u-e-stop'], laneWidthM: 3.5 },
    'u-e-stop': { id: 'u-e-stop', x: 6, z: 0, speedLimitKmh: 50, nextIds: ['u-w-end'], laneWidthM: 3.5, isStopLine: true, trafficLightId: 'tl-ew', isCrosswalk: true },
    'u-w-end': { id: 'u-w-end', x: -70, z: 0, speedLimitKmh: 50, nextIds: ['u-e-start'], laneWidthM: 3.5 },

    // Acceso urbano secundario con STOP
    'u-stop-start': { id: 'u-stop-start', x: -45, z: 32, speedLimitKmh: 30, nextIds: ['u-stop-line'], laneWidthM: 3.2 },
    'u-stop-line': { id: 'u-stop-line', x: -5, z: 32, speedLimitKmh: 30, nextIds: ['u-s-end'], laneWidthM: 3.2, isStopLine: true },

    // Rotonda centrada en (110, 0) radio ~14 m
    'rb-n': { id: 'rb-n', x: 110, z: -14, speedLimitKmh: 30, nextIds: ['rb-w'], laneWidthM: 4.0, isRoundabout: true },
    'rb-w': { id: 'rb-w', x: 96, z: 0, speedLimitKmh: 30, nextIds: ['rb-s'], laneWidthM: 4.0, isRoundabout: true },
    'rb-s': { id: 'rb-s', x: 110, z: 14, speedLimitKmh: 30, nextIds: ['rb-e'], laneWidthM: 4.0, isRoundabout: true },
    'rb-e': { id: 'rb-e', x: 124, z: 0, speedLimitKmh: 30, nextIds: ['rb-n'], laneWidthM: 4.0, isRoundabout: true },
    'rb-s-in-start': { id: 'rb-s-in-start', x: 110, z: 54, speedLimitKmh: 30, nextIds: ['rb-s'], laneWidthM: 3.5, isCrosswalk: true },

    // Autopista 2x2 carriles (z = -120 Este, z = -132 Oeste)
    'hwy-eb-r-0': { id: 'hwy-eb-r-0', x: -120, z: -118, speedLimitKmh: 100, nextIds: ['hwy-eb-r-1'], laneWidthM: 3.75 },
    'hwy-eb-r-1': { id: 'hwy-eb-r-1', x: 120, z: -118, speedLimitKmh: 100, nextIds: ['hwy-eb-r-0'], laneWidthM: 3.75 },
    'hwy-eb-l-0': { id: 'hwy-eb-l-0', x: -120, z: -122, speedLimitKmh: 100, nextIds: ['hwy-eb-l-1'], laneWidthM: 3.75 },
    'hwy-eb-l-1': { id: 'hwy-eb-l-1', x: 120, z: -122, speedLimitKmh: 100, nextIds: ['hwy-eb-l-0'], laneWidthM: 3.75 },

    'hwy-wb-r-0': { id: 'hwy-wb-r-0', x: 120, z: -134, speedLimitKmh: 100, nextIds: ['hwy-wb-r-1'], laneWidthM: 3.75 },
    'hwy-wb-r-1': { id: 'hwy-wb-r-1', x: -120, z: -134, speedLimitKmh: 100, nextIds: ['hwy-wb-r-0'], laneWidthM: 3.75 },
    'hwy-wb-l-0': { id: 'hwy-wb-l-0', x: 120, z: -130, speedLimitKmh: 100, nextIds: ['hwy-wb-l-1'], laneWidthM: 3.75 },
    'hwy-wb-l-1': { id: 'hwy-wb-l-1', x: -120, z: -130, speedLimitKmh: 100, nextIds: ['hwy-wb-l-0'], laneWidthM: 3.75 },

    // Circuito cerrado escuela (zona sur)
    'tr-main-0': { id: 'tr-main-0', x: -60, z: 120, speedLimitKmh: 30, nextIds: ['tr-main-1'], laneWidthM: 3.5 },
    'tr-main-1': { id: 'tr-main-1', x: 60, z: 120, speedLimitKmh: 30, nextIds: ['tr-main-0'], laneWidthM: 3.5 },
    'tr-a2-0': { id: 'tr-a2-0', x: -50, z: 136, speedLimitKmh: 50, nextIds: ['tr-a2-1'], laneWidthM: 4.0 },
    'tr-a2-1': { id: 'tr-a2-1', x: 50, z: 136, speedLimitKmh: 50, nextIds: [], laneWidthM: 4.0 },
    'tr-ramp-0': { id: 'tr-ramp-0', x: -15, z: 152, speedLimitKmh: 20, nextIds: ['tr-ramp-1'], laneWidthM: 3.8 },
    'tr-ramp-1': { id: 'tr-ramp-1', x: 25, z: 152, speedLimitKmh: 20, nextIds: [], laneWidthM: 3.8 },
    'tr-park-0': { id: 'tr-park-0', x: -45, z: 164, speedLimitKmh: 15, nextIds: ['tr-park-1'], laneWidthM: 3.2 },
    'tr-park-1': { id: 'tr-park-1', x: -15, z: 164, speedLimitKmh: 15, nextIds: [], laneWidthM: 3.2 },
  };

  const laneSpecs: Omit<LaneSegment, 'lengthM'>[] = [
    // Zona urbana semaforizada
    {
      id: 'urban-n-in',
      zone: 'urban',
      fromNodeId: 'u-n-start',
      toNodeId: 'u-n-stop',
      laneWidthM: 3.5,
      speedLimitKmh: 50,
      nextLaneIds: ['urban-s-out'],
      trafficLightId: 'tl-ns',
      stopLineSM: 60,
      crosswalkId: 'cw-urban-north',
    },
    {
      id: 'urban-s-out',
      zone: 'urban',
      fromNodeId: 'u-n-stop',
      toNodeId: 'u-s-end',
      laneWidthM: 3.5,
      speedLimitKmh: 50,
      nextLaneIds: ['urban-n-in'],
    },
    {
      id: 'urban-e-in',
      zone: 'urban',
      fromNodeId: 'u-e-start',
      toNodeId: 'u-e-stop',
      laneWidthM: 3.5,
      speedLimitKmh: 50,
      nextLaneIds: ['urban-w-out'],
      trafficLightId: 'tl-ew',
      stopLineSM: 60,
      crosswalkId: 'cw-urban-east',
    },
    {
      id: 'urban-w-out',
      zone: 'urban',
      fromNodeId: 'u-e-stop',
      toNodeId: 'u-w-end',
      laneWidthM: 3.5,
      speedLimitKmh: 50,
      nextLaneIds: ['urban-e-in'],
    },
    {
      id: 'urban-stop-approach',
      zone: 'urban',
      fromNodeId: 'u-stop-start',
      toNodeId: 'u-stop-line',
      laneWidthM: 3.2,
      speedLimitKmh: 30,
      nextLaneIds: ['urban-s-out'],
      stopSign: 'STOP',
      stopLineSM: 37,
    },

    // Rotonda (anillo + acceso con Ceda)
    {
      id: 'rb-seg-nw',
      zone: 'urban',
      fromNodeId: 'rb-n',
      toNodeId: 'rb-w',
      laneWidthM: 4.0,
      speedLimitKmh: 30,
      nextLaneIds: ['rb-seg-ws'],
      isRoundaboutRing: true,
    },
    {
      id: 'rb-seg-ws',
      zone: 'urban',
      fromNodeId: 'rb-w',
      toNodeId: 'rb-s',
      laneWidthM: 4.0,
      speedLimitKmh: 30,
      nextLaneIds: ['rb-seg-se'],
      isRoundaboutRing: true,
    },
    {
      id: 'rb-seg-se',
      zone: 'urban',
      fromNodeId: 'rb-s',
      toNodeId: 'rb-e',
      laneWidthM: 4.0,
      speedLimitKmh: 30,
      nextLaneIds: ['rb-seg-en'],
      isRoundaboutRing: true,
    },
    {
      id: 'rb-seg-en',
      zone: 'urban',
      fromNodeId: 'rb-e',
      toNodeId: 'rb-n',
      laneWidthM: 4.0,
      speedLimitKmh: 30,
      nextLaneIds: ['rb-seg-nw'],
      isRoundaboutRing: true,
    },
    {
      id: 'rb-south-in',
      zone: 'urban',
      fromNodeId: 'rb-s-in-start',
      toNodeId: 'rb-s',
      laneWidthM: 3.5,
      speedLimitKmh: 30,
      nextLaneIds: ['rb-seg-se'],
      stopSign: 'ROUNDABOUT_YIELD',
      stopLineSM: 36,
      crosswalkId: 'cw-roundabout-south',
    },

    // Autopista 2x2
    {
      id: 'hwy-eb-right',
      zone: 'highway',
      fromNodeId: 'hwy-eb-r-0',
      toNodeId: 'hwy-eb-r-1',
      laneWidthM: 3.75,
      speedLimitKmh: 100,
      nextLaneIds: ['hwy-eb-right'],
      adjacentLeftLaneId: 'hwy-eb-left',
    },
    {
      id: 'hwy-eb-left',
      zone: 'highway',
      fromNodeId: 'hwy-eb-l-0',
      toNodeId: 'hwy-eb-l-1',
      laneWidthM: 3.75,
      speedLimitKmh: 100,
      nextLaneIds: ['hwy-eb-left'],
      adjacentRightLaneId: 'hwy-eb-right',
    },
    {
      id: 'hwy-wb-right',
      zone: 'highway',
      fromNodeId: 'hwy-wb-r-0',
      toNodeId: 'hwy-wb-r-1',
      laneWidthM: 3.75,
      speedLimitKmh: 100,
      nextLaneIds: ['hwy-wb-right'],
      adjacentLeftLaneId: 'hwy-wb-left',
    },
    {
      id: 'hwy-wb-left',
      zone: 'highway',
      fromNodeId: 'hwy-wb-l-0',
      toNodeId: 'hwy-wb-l-1',
      laneWidthM: 3.75,
      speedLimitKmh: 100,
      nextLaneIds: ['hwy-wb-left'],
      adjacentRightLaneId: 'hwy-wb-right',
    },

    // Circuito cerrado escuela
    {
      id: 'track-main',
      zone: 'closed_track',
      fromNodeId: 'tr-main-0',
      toNodeId: 'tr-main-1',
      laneWidthM: 3.5,
      speedLimitKmh: 30,
      nextLaneIds: ['track-main'],
    },
    {
      id: 'track-a2-fast',
      zone: 'closed_track',
      fromNodeId: 'tr-a2-0',
      toNodeId: 'tr-a2-1',
      laneWidthM: 4.0,
      speedLimitKmh: 50,
      nextLaneIds: [],
    },
    {
      id: 'track-ramp-12',
      zone: 'closed_track',
      fromNodeId: 'tr-ramp-0',
      toNodeId: 'tr-ramp-1',
      laneWidthM: 3.8,
      speedLimitKmh: 20,
      nextLaneIds: [],
    },
    {
      id: 'track-parking-bay',
      zone: 'closed_track',
      fromNodeId: 'tr-park-0',
      toNodeId: 'tr-park-1',
      laneWidthM: 3.2,
      speedLimitKmh: 15,
      nextLaneIds: [],
    },
  ];

  const lanes: Record<string, LaneSegment> = {};
  for (const spec of laneSpecs) {
    lanes[spec.id] = makeLane(nodes, spec);
  }

  // Ciclo total 40 s con 1 s de despeje rojo simultáneo entre fases perpendiculares:
  // tl-ns verde [0,16), amarillo [16,19), rojo [19,40)
  // tl-ew verde [20,36), amarillo [36,39), rojo [39,20)
  const signals: TrafficSignalConfig[] = [
    {
      id: 'tl-ns',
      x: 0,
      z: -6,
      greenDurationS: 16,
      yellowDurationS: 3,
      redDurationS: 21,
      phaseOffsetS: 0,
    },
    {
      id: 'tl-ew',
      x: 6,
      z: 0,
      greenDurationS: 16,
      yellowDurationS: 3,
      redDurationS: 21,
      phaseOffsetS: 20,
    },
  ];

  const crosswalks: Record<string, CrosswalkSpec> = {
    'cw-urban-north': {
      id: 'cw-urban-north',
      startX: -4.5,
      startZ: -8.5,
      endX: 4.5,
      endZ: -8.5,
      widthM: 3.2,
      lengthM: 9.0,
      controlledByLightId: 'tl-ns',
      intersectingLaneIds: ['urban-n-in'],
    },
    'cw-urban-east': {
      id: 'cw-urban-east',
      startX: 8.5,
      startZ: -4.5,
      endX: 8.5,
      endZ: 4.5,
      widthM: 3.2,
      lengthM: 9.0,
      controlledByLightId: 'tl-ew',
      intersectingLaneIds: ['urban-e-in'],
    },
    'cw-roundabout-south': {
      id: 'cw-roundabout-south',
      startX: 105.5,
      startZ: 20,
      endX: 114.5,
      endZ: 20,
      widthM: 3.0,
      lengthM: 9.0,
      intersectingLaneIds: ['rb-south-in'],
    },
  };

  return { nodes, lanes, signals, crosswalks };
}

export function sampleLanePose(
  graph: RoadGraphData,
  laneId: string,
  s: number
): LanePoseSample {
  const lane = graph.lanes[laneId];
  if (!lane) {
    throw new Error(`Carril desconocido en RoadGraph: ${laneId}`);
  }
  const from = graph.nodes[lane.fromNodeId];
  const to = graph.nodes[lane.toNodeId];
  if (!from || !to) {
    throw new Error(`Nodos faltantes para carril ${laneId}`);
  }

  const clampedS = Math.max(0, Math.min(lane.lengthM, s));
  const t = clampedS / lane.lengthM;
  const dx = to.x - from.x;
  const dz = to.z - from.z;

  return {
    x: from.x + dx * t,
    z: from.z + dz * t,
    yawRad: Math.atan2(dz, dx),
    speedLimitKmh: lane.speedLimitKmh,
    laneWidthM: lane.laneWidthM,
  };
}

export function projectPointToRoadGraph(
  graph: RoadGraphData,
  x: number,
  z: number
): RoadProjectionResult | null {
  let best: RoadProjectionResult | null = null;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const lane of Object.values(graph.lanes)) {
    const from = graph.nodes[lane.fromNodeId];
    const to = graph.nodes[lane.toNodeId];
    if (!from || !to) continue;

    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 1e-6) continue;

    const t = Math.max(0, Math.min(1, ((x - from.x) * dx + (z - from.z) * dz) / lenSq));
    const px = from.x + t * dx;
    const pz = from.z + t * dz;
    const errX = x - px;
    const errZ = z - pz;
    const dist = Math.hypot(errX, errZ);

    if (dist < bestDist) {
      bestDist = dist;
      const len = Math.sqrt(lenSq);
      // Producto cruz 2D para signo lateral respecto al avance del carril.
      const cross = (dx * errZ - dz * errX) / len;
      best = {
        laneId: lane.id,
        s: t * len,
        lateralOffsetM: cross,
        distanceToCenterM: dist,
        isCurbInvasion: dist > lane.laneWidthM * 0.55,
        speedLimitKmh: lane.speedLimitKmh,
        lane,
      };
    }
  }

  return best;
}

export function evaluateTrafficSignals(
  signals: readonly TrafficSignalConfig[],
  simTimeS: number
): TrafficLightState[] {
  return signals.map((cfg) => {
    const cycle = cfg.greenDurationS + cfg.yellowDurationS + cfg.redDurationS;
    const raw = (simTimeS + cfg.phaseOffsetS) % cycle;
    const t = raw < 0 ? raw + cycle : raw;

    let phase: TrafficLightPhase = 'red';
    let elapsedInPhaseS = 0;

    if (t < cfg.greenDurationS) {
      phase = 'green';
      elapsedInPhaseS = t;
    } else if (t < cfg.greenDurationS + cfg.yellowDurationS) {
      phase = 'yellow';
      elapsedInPhaseS = t - cfg.greenDurationS;
    } else {
      phase = 'red';
      elapsedInPhaseS = t - cfg.greenDurationS - cfg.yellowDurationS;
    }

    return {
      id: cfg.id,
      x: cfg.x,
      z: cfg.z,
      phase,
      elapsedInPhaseS,
    };
  });
}

export function stepTrafficSignals(
  configs: readonly TrafficSignalConfig[],
  states: readonly TrafficLightState[],
  dt: number
): TrafficLightState[] {
  const safeDt = Math.max(0, dt);
  return configs.map((cfg) => {
    const prev = states.find((s) => s.id === cfg.id);
    if (!prev) {
      return evaluateTrafficSignals([cfg], 0)[0]!;
    }
    let phase: TrafficLightPhase = prev.phase;
    let elapsed = prev.elapsedInPhaseS + safeDt;

    while (elapsed >= getPhaseDuration(cfg, phase)) {
      elapsed -= getPhaseDuration(cfg, phase);
      phase = phase === 'green' ? 'yellow' : phase === 'yellow' ? 'red' : 'green';
    }

    return {
      id: cfg.id,
      x: cfg.x,
      z: cfg.z,
      phase,
      elapsedInPhaseS: elapsed,
    };
  });
}

function getPhaseDuration(cfg: TrafficSignalConfig, phase: TrafficLightPhase): number {
  if (phase === 'green') return cfg.greenDurationS;
  if (phase === 'yellow') return cfg.yellowDurationS;
  return cfg.redDurationS;
}
