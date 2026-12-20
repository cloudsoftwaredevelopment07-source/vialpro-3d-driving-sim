export type TrafficSignType = 'STOP' | 'YIELD' | 'ROUNDABOUT_YIELD' | 'SPEED_LIMIT';

export type RoadZone = 'closed_track' | 'urban' | 'highway';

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

export interface LaneSegment {
  readonly id: string;
  readonly zone: RoadZone;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly lengthM: number;
  readonly laneWidthM: number;
  readonly speedLimitKmh: number;
  readonly nextLaneIds: readonly string[];
  readonly adjacentLeftLaneId?: string;
  readonly adjacentRightLaneId?: string;
  readonly trafficLightId?: string;
  readonly stopSign?: TrafficSignType;
  readonly stopLineSM?: number;
  readonly crosswalkId?: string;
  readonly isRoundaboutRing?: boolean;
}

export type TrafficLightPhase = 'green' | 'yellow' | 'red';

export interface TrafficSignalConfig {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly greenDurationS: number;
  readonly yellowDurationS: number;
  readonly redDurationS: number;
  readonly phaseOffsetS: number;
}

export interface TrafficLightState {
  id: string;
  x: number;
  z: number;
  phase: TrafficLightPhase;
  elapsedInPhaseS: number;
}

export interface CrosswalkSpec {
  readonly id: string;
  readonly startX: number;
  readonly startZ: number;
  readonly endX: number;
  readonly endZ: number;
  readonly widthM: number;
  readonly lengthM: number;
  readonly controlledByLightId?: string;
  readonly intersectingLaneIds: readonly string[];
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
  widthM?: number;
  politeness?: number;
  laneChangeCooldownS?: number;
  turnIndicator?: 'none' | 'left' | 'right';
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
