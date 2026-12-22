export type VehicleId =
  | 'sedan-corolla'
  | 'suv-rav4'
  | 'pickup-hilux'
  | 'pickup-chevy'
  | 'moto-cb300r';

export type VehicleCategory = 'motorcycle' | 'sedan' | 'suv' | 'pickup';

export type TransmissionType =
  | '6MT'
  | 'CVT'
  | '6AT'
  | '8AT'
  | '6MT_SEQ'
  | 'AUTO_SCOOTER';

export type DriveMode4x4 = 'FWD' | 'AWD' | 'RWD' | '2H' | '4H' | '4L';

export type MotoSteeringMode = 'countersteer_real' | 'beginner_assist';

export type SurfaceType =
  | 'asphalt_dry'
  | 'asphalt_wet'
  | 'road_paint'
  | 'gravel'
  | 'ramp_12pct';

export type TimeOfDay = 'day' | 'sunset' | 'night';

export type WeatherCondition = 'dry' | 'rain';

export type CameraMode =
  | 'third_person'
  | 'hood'
  | 'cockpit'
  | 'top_down'
  | 'orbit';

export type EngineSoundProfile = 'i4_na' | 'i4_turbo_diesel' | 'i4_turbo_gas' | 'v8_na' | 'single_moto';

export interface TorqueCurvePoint {
  readonly rpm: number;
  readonly torqueNm: number;
}

export interface VehicleSuspensionSpec {
  readonly wheelRadiusM: number;
  readonly wheelInertiaKgM2: number;
  readonly rollStiffnessNmPerRad: number;
  readonly rollDampingNmsPerRad: number;
  readonly frontBrakeBias: number;
  readonly maxBrakeTorquePerAxleNm: number;
  readonly maxSteerDeg: number;
  readonly crr: number;
  readonly dragCdA: number;
}

export interface OptionalEngineProfile {
  readonly name: string;
  readonly powerHp: number;
  readonly torqueNm: number;
  readonly redlineRpm: number;
  readonly torqueCurve: readonly TorqueCurvePoint[];
}

export interface VehicleDimensions {
  lengthM: number;
  widthM: number;
  heightM: number;
  wheelbaseM: number;
  trackWidthM: number;
  groundClearanceM: number;
  cgHeightEmptyM: number;
  cgHeightLoadedM?: number;
  frontWeightFractionEmpty: number;
  frontWeightFractionLoaded?: number;
  ssfEmpty?: number;
  ssfLoaded?: number;
  rakeDeg?: number;
  trailMm?: number;
  rearTireWidthM?: number;
}

export interface VehicleBedSpec {
  payloadOptionsKg: readonly number[];
  cgFromFrontAxleM: number;
  cgHeightM: number;
  maxSquatM: number;
}

export interface VehicleSpec {
  id: VehicleId;
  category: VehicleCategory;
  name: string;
  oemReference: string;
  description: string;
  curbMassKg: number;
  curbMass4wdKg?: number;
  groundClearance4wdM?: number;
  riderOrPassengerMassKg: number;
  powerHp: number;
  torqueNm: number;
  cylinders: number;
  idleRpm: number;
  stallRpm: number;
  redlineRpm: number;
  soundProfile: EngineSoundProfile;
  torqueCurve: readonly TorqueCurvePoint[];
  optionalV8Profile?: OptionalEngineProfile;
  defaultTransmission: TransmissionType;
  availableTransmissions: readonly TransmissionType[];
  gearRatios: readonly number[];
  alternateManualRatios?: readonly number[];
  reverseRatio: number;
  primaryReduction?: number;
  finalDriveRatio: number;
  lowRangeRatio?: number;
  defaultDriveMode: DriveMode4x4;
  availableDriveModes: readonly DriveMode4x4[];
  dimensions: VehicleDimensions;
  bed?: VehicleBedSpec;
  suspension: VehicleSuspensionSpec;
  hasSideStandCutoff?: boolean;
  stoppieLimitG?: number;
  accentHex: string;
}

export type TurnSignalMode = 'none' | 'left' | 'right' | 'hazards';

export interface VehicleTelemetrySnapshot {
  vehicleId: VehicleId;
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  speedKmh: number;
  rpm: number;
  gear: number;
  clutch: number;
  throttle: number;
  frontBrake: number;
  rearBrake: number;
  steeringDeg: number;
  engineRunning: boolean;
  stalled: boolean;
  sideStandDown: boolean;
  driveMode: DriveMode4x4;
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
  syncedAtMs: number;
  turnSignal: TurnSignalMode;
  turnBlinkOn: boolean;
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
}
