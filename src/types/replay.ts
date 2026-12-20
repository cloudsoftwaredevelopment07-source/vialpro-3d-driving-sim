import type { FaultSeverity } from './evaluation';
import type { VehicleId, TransmissionType } from './vehicle';

export const REPLAY_SAMPLE_RATE_HZ = 10;
export const REPLAY_FLOATS_PER_FRAME = 16;

export interface ReplayPinEvent {
  id: string;
  timeS: number;
  frameIndex: number;
  severity: FaultSeverity | 'SIF';
  label: string;
  detail: string;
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
}
