import Dexie, { type Table } from 'dexie';
import type {
  FaultCategory,
  FaultSeverity,
  ReplaySessionMeta,
  TransmissionType,
  VehicleId,
} from '../../types';

export interface HealthCheckRecord {
  id: string;
  checkedAtIso: string;
  schemaVersion: number;
}

export interface StoredLessonProgress {
  lessonId: string;
  completedAtIso: string;
}

export interface StoredQuizProgress {
  moduleId: string;
  bestScorePct: number;
  attempts: number;
  updatedAtIso: string;
}

export interface StoredInspectionRecord {
  vehicleId: VehicleId;
  scorePct: number;
  hiddenFaultsFound: number;
  passed: boolean;
  passedAtIso: string;
}

export interface StoredMissionAttemptRecord {
  id: string;
  missionId: string;
  vehicleId: VehicleId;
  transmission: TransmissionType;
  payloadKg: number;
  passed: boolean;
  overallScore: number;
  faultCounts: { L: number; D: number; E: number };
  durationS: number;
  replayId?: string;
  completedAtIso: string;
}

export interface StoredFaultRecord {
  id: string;
  sessionId: string;
  timestampS: number;
  severity: FaultSeverity;
  category: FaultCategory;
  message: string;
  positionX: number;
  positionZ: number;
  speedKmh: number;
  recordedAtIso: string;
}

export interface StoredReplayRecord {
  id: string;
  createdAtIso: string;
  vehicleId: VehicleId;
  missionId: string;
  meta: ReplaySessionMeta;
  binaryPayload: ArrayBuffer;
}

export const VIALPRO_DB_NAME = 'vialpro_3d_db';
export const VIALPRO_DB_SCHEMA_VERSION = 2;

export class VialProDatabase extends Dexie {
  healthChecks!: Table<HealthCheckRecord, string>;
  lessons!: Table<StoredLessonProgress, string>;
  quizzes!: Table<StoredQuizProgress, string>;
  inspections!: Table<StoredInspectionRecord, VehicleId>;
  missions!: Table<StoredMissionAttemptRecord, string>;
  faults!: Table<StoredFaultRecord, string>;
  replays!: Table<StoredReplayRecord, string>;

  constructor(dbName: string = VIALPRO_DB_NAME) {
    super(dbName);
    this.version(1).stores({
      healthChecks: 'id, checkedAtIso',
    });
    this.version(2).stores({
      healthChecks: 'id, checkedAtIso',
      lessons: 'lessonId, completedAtIso',
      quizzes: 'moduleId, bestScorePct, updatedAtIso',
      inspections: 'vehicleId, scorePct, passedAtIso',
      missions: 'id, missionId, vehicleId, completedAtIso',
      faults: 'id, sessionId, severity, category, recordedAtIso',
      replays: 'id, createdAtIso, vehicleId, missionId',
    });
  }
}

export const bootstrapDb = new VialProDatabase();

export interface DbHealthResult {
  ready: boolean;
  schemaVersion: number;
  lastCheckedAtIso: string | null;
}

/** Mantiene schemaVersion: 1 en el registro bootstrap_m0 por compatibilidad estricta con M0. */
export async function checkIndexedDbReady(): Promise<DbHealthResult> {
  const checkedAtIso = new Date().toISOString();
  const key = 'bootstrap_m0';
  try {
    await bootstrapDb.healthChecks.put({
      id: key,
      checkedAtIso,
      schemaVersion: 1,
    });
    const record = await bootstrapDb.healthChecks.get(key);
    return {
      ready: record?.id === key,
      schemaVersion: record?.schemaVersion ?? 1,
      lastCheckedAtIso: record?.checkedAtIso ?? null,
    };
  } catch {
    return {
      ready: false,
      schemaVersion: 1,
      lastCheckedAtIso: null,
    };
  }
}
