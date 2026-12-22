import type {
  DriveMode4x4,
  MotoSteeringMode,
  PedestrianState,
  SurfaceType,
  TrafficLightState,
  TrafficVehicleState,
  TransmissionType,
  TurnSignalMode,
  VehicleCategory,
  VehicleId,
  VehicleTelemetrySnapshot,
} from '../../types';

export interface BootstrapVehicleProfile {
  id: VehicleId;
  category: VehicleCategory;
  name: string;
  oemRef: string;
  curbMassKg: number;
  powerHp: number;
  torqueNm: number;
  idleRpm: number;
  stallRpm: number;
  transmissionLabel: string;
  defaultTransmission: TransmissionType;
  defaultDriveMode: DriveMode4x4;
  availableDriveModes: readonly DriveMode4x4[];
  payloadOptionsKg: readonly number[];
  ssfEmpty: number;
  ssfLoaded: number;
  cgHeightEmptyM: number;
  cgHeightLoadedM: number;
  wheelbaseM: number;
  trackWidthM: number;
  groundClearanceM: number;
  lengthM: number;
  widthM: number;
  heightM: number;
  maxSquatM: number;
  rakeDeg?: number;
  trailMm?: number;
  accentHex: string;
  summary: string;
}

export const BOOTSTRAP_VEHICLE_PROFILES: Record<VehicleId, BootstrapVehicleProfile> = {
  'sedan-corolla': {
    id: 'sedan-corolla',
    category: 'sedan',
    name: 'Sedán Compacto',
    oemRef: 'Toyota Corolla 2.0L',
    curbMassKg: 1340,
    powerHp: 169,
    torqueNm: 205,
    idleRpm: 750,
    stallRpm: 520,
    transmissionLabel: '6MT / CVT-AT',
    defaultTransmission: '6MT',
    defaultDriveMode: 'FWD',
    availableDriveModes: ['FWD'],
    payloadOptionsKg: [0],
    ssfEmpty: 1.43,
    ssfLoaded: 1.43,
    cgHeightEmptyM: 0.54,
    cgHeightLoadedM: 0.54,
    wheelbaseM: 2.7,
    trackWidthM: 1.54,
    groundClearanceM: 0.135,
    lengthM: 4.63,
    widthM: 1.78,
    heightM: 1.435,
    maxSquatM: 0.015,
    accentHex: '#38bdf8',
    summary: 'Centro de gravedad bajo (0.54 m), reparto 60/40% FWD y alta estabilidad lateral.',
  },
  'suv-rav4': {
    id: 'suv-rav4',
    category: 'suv',
    name: 'SUV Compacta AWD',
    oemRef: 'Toyota RAV4 2.5L AWD',
    curbMassKg: 1594,
    powerHp: 203,
    torqueNm: 249,
    idleRpm: 750,
    stallRpm: 520,
    transmissionLabel: '8AT / 6MT práctica',
    defaultTransmission: '8AT',
    defaultDriveMode: 'AWD',
    availableDriveModes: ['AWD'],
    payloadOptionsKg: [0, 250, 497],
    ssfEmpty: 1.22,
    ssfLoaded: 1.15,
    cgHeightEmptyM: 0.66,
    cgHeightLoadedM: 0.71,
    wheelbaseM: 2.69,
    trackWidthM: 1.609,
    groundClearanceM: 0.213,
    lengthM: 4.6,
    widthM: 1.855,
    heightM: 1.7,
    maxSquatM: 0.04,
    accentHex: '#34d399',
    summary: 'Mayor despeje (213 mm), tracción AWD y sensibilidad moderada al balanceo en curva.',
  },
  'pickup-hilux': {
    id: 'pickup-hilux',
    category: 'pickup',
    name: 'Pick-Up 4x4 Diésel',
    oemRef: 'Toyota Hilux Doble Cabina 2.8D',
    curbMassKg: 2200,
    powerHp: 201,
    torqueNm: 500,
    idleRpm: 700,
    stallRpm: 480,
    transmissionLabel: '6AT / 6MT (4x4 2H/4H/4L)',
    defaultTransmission: '6AT',
    defaultDriveMode: '2H',
    availableDriveModes: ['2H', '4H', '4L'],
    payloadOptionsKg: [0, 450, 850],
    ssfEmpty: 1.14,
    ssfLoaded: 0.99,
    cgHeightEmptyM: 0.68,
    cgHeightLoadedM: 0.78,
    wheelbaseM: 3.085,
    trackWidthM: 1.545,
    groundClearanceM: 0.312,
    lengthM: 5.325,
    widthM: 1.855,
    heightM: 1.815,
    maxSquatM: 0.11,
    accentHex: '#fbbf24',
    summary: 'Carga variable 0/450/850 kg, reductora 4L (2.57:1), ballestas traseras con squat y SSF 1.14→0.99.',
  },
  'pickup-chevy': {
    id: 'pickup-chevy',
    category: 'pickup',
    name: 'Pick-Up 4x2/4x4 Gasolina',
    oemRef: 'Chevrolet Colorado Crew Cab 2.7T',
    curbMassKg: 1907,
    powerHp: 310,
    torqueNm: 583,
    idleRpm: 720,
    stallRpm: 500,
    transmissionLabel: '8AT / 6MT práctica (V8 opc.)',
    defaultTransmission: '8AT',
    defaultDriveMode: 'RWD',
    availableDriveModes: ['RWD', '4H', '4L'],
    payloadOptionsKg: [0, 400, 750],
    ssfEmpty: 1.19,
    ssfLoaded: 1.04,
    cgHeightEmptyM: 0.67,
    cgHeightLoadedM: 0.77,
    wheelbaseM: 3.337,
    trackWidthM: 1.595,
    groundClearanceM: 0.201,
    lengthM: 5.41,
    widthM: 1.9,
    heightM: 1.795,
    maxSquatM: 0.095,
    accentHex: '#60a5fa',
    summary: 'Batalla larga (3.337 m), 583 Nm turbo gasolina y tendencia a sobreviraje RWD vacía en lluvia.',
  },
  'moto-cb300r': {
    id: 'moto-cb300r',
    category: 'motorcycle',
    name: 'Motocicleta Escuela',
    oemRef: 'Honda CB300R ABS',
    curbMassKg: 218,
    powerHp: 31,
    torqueNm: 27.5,
    idleRpm: 1400,
    stallRpm: 950,
    transmissionLabel: '6MT secuencial (1-N-2-3-4-5-6)',
    defaultTransmission: '6MT_SEQ',
    defaultDriveMode: 'RWD',
    availableDriveModes: ['RWD'],
    payloadOptionsKg: [0],
    ssfEmpty: 1.0,
    ssfLoaded: 1.0,
    cgHeightEmptyM: 0.64,
    cgHeightLoadedM: 0.64,
    wheelbaseM: 1.352,
    trackWidthM: 0.15,
    groundClearanceM: 0.151,
    lengthM: 2.012,
    widthM: 0.802,
    heightM: 1.052,
    maxSquatM: 0,
    rakeDeg: 24.7,
    trailMm: 94,
    accentHex: '#f43f5e',
    summary: '143 kg + 75 kg piloto, rake 24.7°, trail 94 mm, frenos 70/30, stoppie 1.03 g y contramanillar Cossalter.',
  },
};

export const BOOTSTRAP_VEHICLE_LIST: readonly BootstrapVehicleProfile[] = [
  BOOTSTRAP_VEHICLE_PROFILES['sedan-corolla'],
  BOOTSTRAP_VEHICLE_PROFILES['suv-rav4'],
  BOOTSTRAP_VEHICLE_PROFILES['pickup-hilux'],
  BOOTSTRAP_VEHICLE_PROFILES['pickup-chevy'],
  BOOTSTRAP_VEHICLE_PROFILES['moto-cb300r'],
];

/**
 * Estado mutable de alta frecuencia (240 Hz física / 60 Hz render).
 * PROHIBIDO almacenar este objeto dentro de React state o Zustand.
 */
export interface LiveSimState {
  vehicleId: VehicleId;
  payloadKg: number;
  x: number;
  y: number;
  z: number;
  yawRad: number;
  pitchRad: number;
  rollRad: number;
  speedKmh: number;
  rpm: number;
  gear: number;
  clutch: number;
  throttle: number;
  frontBrake: number;
  rearBrake: number;
  steeringRad: number;
  engineRunning: boolean;
  stalled: boolean;
  sideStandDown: boolean;
  driveMode: DriveMode4x4;
  motoSteeringMode: MotoSteeringMode;
  surface: SurfaceType;
  ssf: number;
  ltr: number;
  rearSquatM: number;
  leanDeg: number;
  cossalterShiftDeg: number;
  kammUsageRatio: number;
  ttcSeconds: number;
  fps: number;
  drawCalls: number;
  dpr: number;
  previewTimeS: number;
  simTimeS: number;
  turnSignal: TurnSignalMode;
  headlightsOn: boolean;
  inFrictionZone: boolean;
  clutchEngagement: number;
  drivelineBindingActive: boolean;
  stoppieActive: boolean;
  lowsideFell: boolean;
  speedLimitKmh: number;
  headwaySeconds: number;
  missionElapsedS: number;
  missionProgressRatio: number;
  missionCompleted: boolean;
  faultCounts: { L: number; D: number; E: number };
  latestFaultMessage: string | null;
  latestFaultSeverity: 'L' | 'D' | 'E' | null;
  verdictPassed: boolean;
  competencyScore: number;
  trafficVehicles: TrafficVehicleState[];
  pedestrians: PedestrianState[];
  signals: TrafficLightState[];
}

export const liveSimState: LiveSimState = {
  vehicleId: 'sedan-corolla',
  payloadKg: 0,
  x: -42,
  y: 0,
  z: 120,
  yawRad: 0,
  pitchRad: 0,
  rollRad: 0,
  speedKmh: 0,
  rpm: 750,
  gear: 0,
  clutch: 1,
  throttle: 0,
  frontBrake: 0,
  rearBrake: 0,
  steeringRad: 0,
  engineRunning: true,
  stalled: false,
  sideStandDown: false,
  driveMode: 'FWD',
  motoSteeringMode: 'countersteer_real',
  surface: 'asphalt_dry',
  ssf: 1.43,
  ltr: 0,
  rearSquatM: 0,
  leanDeg: 0,
  cossalterShiftDeg: 0,
  kammUsageRatio: 0,
  ttcSeconds: 99,
  fps: 60,
  drawCalls: 12,
  dpr: 1,
  previewTimeS: 0,
  simTimeS: 0,
  turnSignal: 'none',
  headlightsOn: false,
  inFrictionZone: false,
  clutchEngagement: 0,
  drivelineBindingActive: false,
  stoppieActive: false,
  lowsideFell: false,
  speedLimitKmh: 30,
  headwaySeconds: 99,
  missionElapsedS: 0,
  missionProgressRatio: 0,
  missionCompleted: false,
  faultCounts: { L: 0, D: 0, E: 0 },
  latestFaultMessage: null,
  latestFaultSeverity: null,
  verdictPassed: true,
  competencyScore: 100,
  trafficVehicles: [],
  pedestrians: [],
  signals: [],
};

export function computeBootstrapDynamicMetrics(
  vehicleId: VehicleId,
  payloadKg: number
): { ssf: number; rearSquatM: number } {
  const profile = BOOTSTRAP_VEHICLE_PROFILES[vehicleId];
  const maxPayload = profile.payloadOptionsKg[profile.payloadOptionsKg.length - 1] ?? 0;
  const ratio = maxPayload > 0 ? Math.min(1, Math.max(0, payloadKg / maxPayload)) : 0;
  const ssf = profile.ssfEmpty + (profile.ssfLoaded - profile.ssfEmpty) * ratio;
  const rearSquatM = profile.maxSquatM * ratio;
  return {
    ssf: Number(ssf.toFixed(3)),
    rearSquatM: Number(rearSquatM.toFixed(4)),
  };
}

export function resetLiveSimState(vehicleId: VehicleId, payloadKg = 0): void {
  const profile = BOOTSTRAP_VEHICLE_PROFILES[vehicleId];
  const { ssf, rearSquatM } = computeBootstrapDynamicMetrics(vehicleId, payloadKg);

  liveSimState.vehicleId = vehicleId;
  liveSimState.payloadKg = payloadKg;
  liveSimState.x = 0;
  liveSimState.y = 0;
  liveSimState.z = 0;
  liveSimState.yawRad = 0.45;
  liveSimState.pitchRad = vehicleId === 'moto-cb300r' ? 0 : -rearSquatM * 0.25;
  liveSimState.rollRad = 0;
  liveSimState.speedKmh = 0;
  liveSimState.rpm = profile.idleRpm;
  liveSimState.gear = 0;
  liveSimState.clutch = 1;
  liveSimState.throttle = 0;
  liveSimState.frontBrake = 0;
  liveSimState.rearBrake = 0;
  liveSimState.steeringRad = 0;
  liveSimState.engineRunning = true;
  liveSimState.stalled = false;
  liveSimState.sideStandDown = false;
  liveSimState.driveMode = profile.defaultDriveMode;
  liveSimState.surface = 'asphalt_dry';
  liveSimState.ssf = ssf;
  liveSimState.ltr = 0;
  liveSimState.rearSquatM = rearSquatM;
  liveSimState.leanDeg = 0;
  liveSimState.cossalterShiftDeg = 0;
  liveSimState.kammUsageRatio = 0;
  liveSimState.ttcSeconds = 99;
  liveSimState.turnSignal = 'none';
  liveSimState.headlightsOn = false;
  liveSimState.inFrictionZone = false;
  liveSimState.clutchEngagement = 0;
  liveSimState.drivelineBindingActive = false;
  liveSimState.stoppieActive = false;
  liveSimState.lowsideFell = false;
  liveSimState.speedLimitKmh = 30;
  liveSimState.headwaySeconds = 99;
  liveSimState.missionElapsedS = 0;
  liveSimState.missionProgressRatio = 0;
  liveSimState.missionCompleted = false;
  liveSimState.faultCounts = { L: 0, D: 0, E: 0 };
  liveSimState.latestFaultMessage = null;
  liveSimState.latestFaultSeverity = null;
  liveSimState.verdictPassed = true;
  liveSimState.competencyScore = 100;
}

/**
 * Avanza la animación de calibración del banco 3D de M0 sin tocar React/Zustand.
 */
export function stepPreviewIdleTelemetry(dtSeconds: number): void {
  const clampedDt = Math.min(0.05, Math.max(0, dtSeconds));
  liveSimState.previewTimeS += clampedDt;
  const t = liveSimState.previewTimeS;
  const profile = BOOTSTRAP_VEHICLE_PROFILES[liveSimState.vehicleId];

  liveSimState.yawRad = (liveSimState.yawRad + clampedDt * 0.22) % (Math.PI * 2);
  liveSimState.rpm = Math.round(profile.idleRpm + Math.sin(t * 2.4) * 18);

  if (profile.category === 'motorcycle') {
    const lean = Math.sin(t * 0.9) * 12;
    liveSimState.leanDeg = lean;
    liveSimState.rollRad = (lean * Math.PI) / 180;
    liveSimState.cossalterShiftDeg = lean * 0.14;
    liveSimState.pitchRad = 0;
    liveSimState.steeringRad = -liveSimState.rollRad * 0.18;
  } else {
    liveSimState.leanDeg = 0;
    liveSimState.cossalterShiftDeg = 0;
    liveSimState.rollRad = Math.sin(t * 0.8) * 0.012;
    liveSimState.pitchRad = -liveSimState.rearSquatM * 0.25;
    liveSimState.steeringRad = Math.sin(t * 0.65) * 0.12;
  }
}

export function createTelemetrySnapshot(nowMs: number): VehicleTelemetrySnapshot {
  return {
    vehicleId: liveSimState.vehicleId,
    x: Number(liveSimState.x.toFixed(2)),
    y: Number(liveSimState.y.toFixed(2)),
    z: Number(liveSimState.z.toFixed(2)),
    yawDeg: Number((((liveSimState.yawRad * 180) / Math.PI) % 360 + 360) % 360),
    speedKmh: Number(liveSimState.speedKmh.toFixed(1)),
    rpm: Math.round(liveSimState.rpm),
    gear: liveSimState.gear,
    clutch: Number(liveSimState.clutch.toFixed(2)),
    throttle: Number(liveSimState.throttle.toFixed(2)),
    frontBrake: Number(liveSimState.frontBrake.toFixed(2)),
    rearBrake: Number(liveSimState.rearBrake.toFixed(2)),
    steeringDeg: Number(((liveSimState.steeringRad * 180) / Math.PI).toFixed(1)),
    engineRunning: liveSimState.engineRunning,
    stalled: liveSimState.stalled,
    sideStandDown: liveSimState.sideStandDown,
    driveMode: liveSimState.driveMode,
    surface: liveSimState.surface,
    ssf: liveSimState.ssf,
    ltr: Number(liveSimState.ltr.toFixed(2)),
    rearSquatM: liveSimState.rearSquatM,
    leanDeg: Number(liveSimState.leanDeg.toFixed(1)),
    cossalterShiftDeg: Number(liveSimState.cossalterShiftDeg.toFixed(1)),
    kammUsageRatio: Number(liveSimState.kammUsageRatio.toFixed(2)),
    ttcSeconds: liveSimState.ttcSeconds,
    fps: Math.round(liveSimState.fps),
    drawCalls: Math.round(liveSimState.drawCalls),
    dpr: Number(liveSimState.dpr.toFixed(2)),
    syncedAtMs: nowMs,
    turnSignal: liveSimState.turnSignal,
    turnBlinkOn:
      liveSimState.turnSignal !== 'none' &&
      Math.floor(liveSimState.simTimeS * 3) % 2 === 0,
    headlightsOn: liveSimState.headlightsOn,
    inFrictionZone: liveSimState.inFrictionZone,
    clutchEngagement: Number(liveSimState.clutchEngagement.toFixed(2)),
    drivelineBindingActive: liveSimState.drivelineBindingActive,
    stoppieActive: liveSimState.stoppieActive,
    lowsideFell: liveSimState.lowsideFell,
    speedLimitKmh: liveSimState.speedLimitKmh,
    headwaySeconds: Number(liveSimState.headwaySeconds.toFixed(1)),
    missionElapsedS: Number(liveSimState.missionElapsedS.toFixed(1)),
    missionProgressRatio: liveSimState.missionProgressRatio,
    missionCompleted: liveSimState.missionCompleted,
    faultCounts: { ...liveSimState.faultCounts },
    latestFaultMessage: liveSimState.latestFaultMessage,
    latestFaultSeverity: liveSimState.latestFaultSeverity,
    verdictPassed: liveSimState.verdictPassed,
    competencyScore: Math.round(liveSimState.competencyScore),
  };
}
