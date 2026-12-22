import type { ExamContextMode, FaultCategory, FaultSeverity } from './evaluation';
import type {
  DriveMode4x4,
  TimeOfDay,
  TransmissionType,
  VehicleId,
  WeatherCondition,
} from './vehicle';

export const REPLAY_SAMPLE_RATE_HZ = 10;
export const REPLAY_FLOATS_PER_FRAME = 16;
export const REPLAY_BYTES_PER_FRAME = REPLAY_FLOATS_PER_FRAME * 4;
export const REPLAY_BYTES_PER_MINUTE = REPLAY_SAMPLE_RATE_HZ * 60 * REPLAY_BYTES_PER_FRAME;
export const REPLAY_KIB_PER_MINUTE = REPLAY_BYTES_PER_MINUTE / 1024;

export interface ReplayPinEvent {
  id: string;
  timeS: number;
  frameIndex: number;
  severity: FaultSeverity | 'SIF';
  label: string;
  detail: string;
  category?: FaultCategory | 'sif_ttc';
  positionX?: number;
  positionZ?: number;
  speedKmh?: number;
}

export interface ReplaySessionMeta {
  id: string;
  createdAtIso: string;
  vehicleId: VehicleId;
  transmission: TransmissionType;
  payloadKg: number;
  durationS: number;
  frameCount: number;
  sampleRateHz: number;
  floatsPerFrame: number;
  passed: boolean;
  overallScore: number;
  pins: ReplayPinEvent[];
  missionId?: string;
  missionCode?: string;
  missionTitle?: string;
  driveMode?: DriveMode4x4;
  timeOfDay?: TimeOfDay;
  weather?: WeatherCondition;
  examMode?: ExamContextMode;
  faultCounts?: { L: number; D: number; E: number };
}

export interface ReplayFrameSample {
  timeS: number;
  x: number;
  y: number;
  z: number;
  yawRad: number;
  pitchRad: number;
  rollRad: number;
  steeringRad: number;
  speedKmh: number;
  rpm: number;
  gear: number;
  throttle: number;
  frontBrake: number;
  rearBrake: number;
  clutch: number;
  ltrOrLean: number;
}

export interface ReplayPackage {
  meta: ReplaySessionMeta;
  frames: Float32Array;
}

export interface DiagnosticRecommendation {
  id: string;
  severity: FaultSeverity | 'SIF' | 'INFO';
  title: string;
  detail: string;
  normativeRef: string;
  relatedModuleId: string;
  relatedMissionId?: string;
}
