import type {
  DriveMode4x4,
  TimeOfDay,
  TransmissionType,
  VehicleId,
  WeatherCondition,
} from './vehicle';

export type LearningTrack = 'moto' | 'four_wheel' | 'integral';

export interface LessonSpec {
  id: string;
  moduleId: string;
  sectionId: string;
  title: string;
  summary: string;
  content: string[];
  estimatedMinutes: number;
  tracks: readonly LearningTrack[];
}

export interface QuizQuestion {
  id: string;
  moduleId: string;
  prompt: string;
  options: readonly string[];
  correctIndex: number;
  explanation: string;
  tracks: readonly LearningTrack[];
}

export interface ModuleSpec {
  id: string;
  number: number;
  title: string;
  description: string;
  normativeRef: string;
  sections: readonly {
    id: string;
    title: string;
    lessonIds: readonly string[];
  }[];
}

export interface InspectionItem {
  id: string;
  group: 'T-CLOCS' | '360-EXTERIOR' | 'FLUIDS-CABIN' | 'PICKUP-BED';
  label: string;
  description: string;
  vehicleCategories: readonly ('motorcycle' | 'sedan' | 'suv' | 'pickup')[];
  anchorLocalPos: readonly [number, number, number];
}

export interface MissionSpec {
  id: string;
  title: string;
  description: string;
  zone: 'closed_track' | 'urban' | 'highway';
  recommendedVehicleId: VehicleId;
  payloadKg?: number;
  weather: WeatherCondition;
  timeOfDay: TimeOfDay;
  examMode: 'circuito_cerrado' | 'circulacion_abierta';
  timeLimitSeconds?: number;
  minSpeedKmh?: number;
  objectives: readonly string[];
  spawnX?: number;
  spawnZ?: number;
  spawnYawRad?: number;
  targetX?: number;
  targetZ?: number;
  targetRadiusM?: number;
  recommendedTransmission?: TransmissionType;
  recommendedDriveMode?: DriveMode4x4;
}
