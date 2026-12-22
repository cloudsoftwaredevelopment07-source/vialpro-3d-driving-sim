/**
 * Repositorio de persistencia IndexedDB versionada con Dexie.js (v2).
 * Almacena lecciones, quizzes, inspecciones, intentos de misión, faltas L/D/E y replays binarios VP3R.
 */

import type {
  DrivingFaultEvent,
  ReplayPackage,
  ReplaySessionMeta,
  VehicleId,
} from '../../types';
import {
  deserializeReplayBinary,
  serializeReplayBinary,
} from '../replay/ReplayRecorder';
import {
  VIALPRO_DB_SCHEMA_VERSION,
  bootstrapDb,
  type StoredFaultRecord,
  type StoredMissionAttemptRecord,
  type VialProDatabase,
} from './dbHealth';

export type {
  StoredFaultRecord,
  StoredInspectionRecord,
  StoredLessonProgress,
  StoredMissionAttemptRecord,
  StoredQuizProgress,
  StoredReplayRecord,
} from './dbHealth';

export interface UserProgressSnapshot {
  completedLessonIds: string[];
  moduleQuizScores: Record<string, number>;
  completedInspectionVehicles: VehicleId[];
  missionAttempts: StoredMissionAttemptRecord[];
  recentFaults: StoredFaultRecord[];
  replayMetas: ReplaySessionMeta[];
}

export class ProgressRepository {
  private readonly db: VialProDatabase;

  constructor(customDb?: VialProDatabase) {
    this.db = customDb ?? bootstrapDb;
  }

  public getSchemaVersion(): number {
    return VIALPRO_DB_SCHEMA_VERSION;
  }

  public async saveLessonCompleted(lessonId: string): Promise<void> {
    await this.db.lessons.put({
      lessonId,
      completedAtIso: new Date().toISOString(),
    });
  }

  public async getCompletedLessonIds(): Promise<string[]> {
    const rows = await this.db.lessons.toArray();
    return rows.map((r) => r.lessonId);
  }

  public async saveQuizScore(moduleId: string, scorePct: number): Promise<void> {
    const rounded = Math.max(0, Math.min(100, Math.round(scorePct)));
    const existing = await this.db.quizzes.get(moduleId);
    await this.db.quizzes.put({
      moduleId,
      bestScorePct: Math.max(existing?.bestScorePct ?? 0, rounded),
      attempts: (existing?.attempts ?? 0) + 1,
      updatedAtIso: new Date().toISOString(),
    });
  }

  public async getModuleQuizScores(): Promise<Record<string, number>> {
    const rows = await this.db.quizzes.toArray();
    const map: Record<string, number> = {};
    for (const r of rows) {
      map[r.moduleId] = r.bestScorePct;
    }
    return map;
  }

  public async saveInspectionResult(record: {
    vehicleId: VehicleId;
    scorePct: number;
    hiddenFaultsFound: number;
    passed: boolean;
  }): Promise<void> {
    const existing = await this.db.inspections.get(record.vehicleId);
    await this.db.inspections.put({
      vehicleId: record.vehicleId,
      scorePct: Math.max(existing?.scorePct ?? 0, Math.round(record.scorePct)),
      hiddenFaultsFound: Math.max(
        existing?.hiddenFaultsFound ?? 0,
        record.hiddenFaultsFound
      ),
      passed: Boolean(existing?.passed || record.passed),
      passedAtIso: new Date().toISOString(),
    });
  }

  public async getCompletedInspectionVehicles(): Promise<VehicleId[]> {
    const rows = await this.db.inspections.toArray();
    return rows.filter((r) => r.passed).map((r) => r.vehicleId);
  }

  public async saveMissionAttempt(
    record: Omit<StoredMissionAttemptRecord, 'completedAtIso'> & {
      completedAtIso?: string;
    }
  ): Promise<void> {
    await this.db.missions.put({
      ...record,
      completedAtIso: record.completedAtIso ?? new Date().toISOString(),
    });
  }

  public async getMissionAttempts(limit = 50): Promise<StoredMissionAttemptRecord[]> {
    const rows = await this.db.missions
      .orderBy('completedAtIso')
      .reverse()
      .limit(limit)
      .toArray();
    return rows;
  }

  public async saveFaultBatch(
    sessionId: string,
    faults: readonly DrivingFaultEvent[]
  ): Promise<void> {
    if (faults.length === 0) return;
    const nowIso = new Date().toISOString();
    const records: StoredFaultRecord[] = faults.map((f) => ({
      id: `${sessionId}:${f.id}`,
      sessionId,
      timestampS: f.timestampS,
      severity: f.severity,
      category: f.category,
      message: f.message,
      positionX: f.positionX,
      positionZ: f.positionZ,
      speedKmh: f.speedKmh,
      recordedAtIso: nowIso,
    }));
    await this.db.faults.bulkPut(records);
  }

  public async getFaultHistory(limit = 200): Promise<StoredFaultRecord[]> {
    return this.db.faults
      .orderBy('recordedAtIso')
      .reverse()
      .limit(limit)
      .toArray();
  }

  public async saveReplayPackage(
    pkg: ReplayPackage,
    maxRetainedReplays = 25
  ): Promise<void> {
    const binaryPayload = serializeReplayBinary(pkg);
    await this.db.replays.put({
      id: pkg.meta.id,
      createdAtIso: pkg.meta.createdAtIso,
      vehicleId: pkg.meta.vehicleId,
      missionId: pkg.meta.missionId ?? 'free-drive',
      meta: pkg.meta,
      binaryPayload,
    });

    if (maxRetainedReplays > 0) {
      const all = await this.db.replays
        .orderBy('createdAtIso')
        .reverse()
        .toArray();
      if (all.length > maxRetainedReplays) {
        const toDelete = all.slice(maxRetainedReplays).map((r) => r.id);
        await this.db.replays.bulkDelete(toDelete);
      }
    }
  }

  public async getReplayPackage(id: string): Promise<ReplayPackage | null> {
    const row = await this.db.replays.get(id);
    if (!row) return null;
    return deserializeReplayBinary(row.binaryPayload);
  }

  public async listReplayMetas(): Promise<ReplaySessionMeta[]> {
    const rows = await this.db.replays
      .orderBy('createdAtIso')
      .reverse()
      .toArray();
    return rows.map((r) => r.meta);
  }

  public async deleteReplay(id: string): Promise<void> {
    await this.db.replays.delete(id);
  }

  public async loadProgressSnapshot(): Promise<UserProgressSnapshot> {
    const [
      completedLessonIds,
      moduleQuizScores,
      completedInspectionVehicles,
      missionAttempts,
      recentFaults,
      replayMetas,
    ] = await Promise.all([
      this.getCompletedLessonIds(),
      this.getModuleQuizScores(),
      this.getCompletedInspectionVehicles(),
      this.getMissionAttempts(50),
      this.getFaultHistory(200),
      this.listReplayMetas(),
    ]);
    return {
      completedLessonIds,
      moduleQuizScores,
      completedInspectionVehicles,
      missionAttempts,
      recentFaults,
      replayMetas,
    };
  }

  public async clearAllProgress(): Promise<void> {
    await Promise.all([
      this.db.lessons.clear(),
      this.db.quizzes.clear(),
      this.db.inspections.clear(),
      this.db.missions.clear(),
      this.db.faults.clear(),
      this.db.replays.clear(),
    ]);
  }
}

export const progressRepository = new ProgressRepository();
