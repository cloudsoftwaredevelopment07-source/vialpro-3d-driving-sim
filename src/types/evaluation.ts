export type FaultSeverity = 'L' | 'D' | 'E';

export type ExamContextMode = 'circuito_cerrado' | 'circulacion_abierta';

export type FaultCategory =
  | 'stop_signal'
  | 'pedestrian'
  | 'collision'
  | 'curb_invasion'
  | 'moto_fall'
  | 'speeding'
  | 'stall'
  | 'following_distance'
  | 'ttc_critical'
  | 'turn_signal'
  | 'headlights'
  | 'driveline_4h_dry'
  | 'ltr_critical'
  | 'parking'
  | 'a2_time'
  | 'a2_speed';

export interface DrivingFaultEvent {
  id: string;
  timestampS: number;
  severity: FaultSeverity;
  category: FaultCategory;
  message: string;
  positionX: number;
  positionZ: number;
  speedKmh: number;
}

export interface SifNearMissEvent {
  readonly id: string;
  readonly timestampS: number;
  readonly ttcSeconds: number;
  readonly headwaySeconds: number;
  readonly riskLevel: 'warning' | 'critical_sif';
  readonly reason: string;
  readonly positionX: number;
  readonly positionZ: number;
}

export interface CompetencyBreakdown {
  theoryInspection: number;
  mechanicalControl: number;
  trafficCompliance: number;
  defensiveSafety: number;
  overallScore: number;
}

export interface ExamVerdict {
  passed: boolean;
  mode: ExamContextMode;
  counts: {
    L: number;
    D: number;
    E: number;
  };
  disqualificationReasons: string[];
  competency: CompetencyBreakdown;
}
