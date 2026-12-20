export interface LaneNode {
  id: string;
  x: number;
  z: number;
  speedLimitKmh: number;
  nextIds: readonly string[];
  laneWidthM: number;
  isStopLine?: boolean;
  trafficLightId?: string;
  isCrosswalk?: boolean;
  isRoundabout?: boolean;
}

export type TrafficLightPhase = 'green' | 'yellow' | 'red';

export interface TrafficLightState {
  id: string;
  x: number;
  z: number;
  phase: TrafficLightPhase;
  elapsedInPhaseS: number;
}

export interface TrafficVehicleState {
  id: string;
  laneId: string;
  s: number;
  x: number;
  z: number;
  yawRad: number;
  speedMs: number;
  accelerationMs2: number;
  lengthM: number;
  targetSpeedMs: number;
  colorHex: string;
  isStoppedForSignal: boolean;
}

export interface PedestrianState {
  id: string;
  crosswalkId: string;
  x: number;
  z: number;
  headingRad: number;
  speedMs: number;
  state: 'waiting' | 'crossing' | 'cleared';
  progress: number;
}
