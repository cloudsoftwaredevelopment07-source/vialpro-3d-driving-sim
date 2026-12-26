import { create } from 'zustand';
import type {
  CameraMode,
  DriveMode4x4,
  ExamContextMode,
  LearningTrack,
  MotoSteeringMode,
  ReplayPackage,
  TimeOfDay,
  TransmissionType,
  VehicleId,
  VehicleTelemetrySnapshot,
  WeatherCondition,
} from '../types';
import type { ClassroomLabId } from '../data/curriculum';
import { DEFAULT_MISSION_ID, MISSIONS_BY_ID } from '../data/missions';
import {
  createDefaultGamepadProfile,
  type WheelCalibrationProfile,
} from '../core/input/WheelCalibrator';
import { progressRepository } from '../core/persistence/ProgressRepository';
import type {
  OfficialPracticalStageRecord,
  OfficialTheoryExamResult,
} from '../core/reports/CertificateGenerator';
import {
  globalSimController,
  type SimControlMode,
} from '../core/sim/LiveSimController';
import {
  BOOTSTRAP_VEHICLE_PROFILES,
  computeBootstrapDynamicMetrics,
  createTelemetrySnapshot,
  liveSimState,
  resetLiveSimState,
} from '../core/sim/liveSimState';

export type AppSection =
  | 'dashboard'
  | 'simulador'
  | 'aula'
  | 'inspeccion'
  | 'debrief'
  | 'certificacion';

/** Frecuencia máxima de sincronización HUD (~15.15 Hz). */
export const HUD_SYNC_INTERVAL_MS = 66;

const WHEEL_PROFILE_STORAGE_KEY = 'vialpro_wheel_profile_v1';
const THEORY_EXAM_STORAGE_KEY = 'vialpro_official_theory_v1';

function loadStoredWheelProfile(): WheelCalibrationProfile {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(WHEEL_PROFILE_STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as WheelCalibrationProfile;
      }
    }
  } catch {
    // Fallback al perfil predeterminado si localStorage no está disponible.
  }
  return createDefaultGamepadProfile();
}

function loadStoredTheoryResult(): OfficialTheoryExamResult | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(THEORY_EXAM_STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as OfficialTheoryExamResult;
      }
    }
  } catch {
    // Ignorar error de lectura local.
  }
  return null;
}

export interface VialStoreState {
  activeSection: AppSection;
  activeMissionId: string;
  selectedVehicleId: VehicleId;
  payloadKg: number;
  transmissionMode: TransmissionType;
  driveMode: DriveMode4x4;
  motoSteeringMode: MotoSteeringMode;
  timeOfDay: TimeOfDay;
  weather: WeatherCondition;
  cameraMode: CameraMode;
  controlMode: SimControlMode;
  audioEnabled: boolean;
  learningTrack: LearningTrack;
  completedLessonIds: string[];
  moduleQuizScores: Record<string, number>;
  completedInspectionVehicles: VehicleId[];
  activeClassroomLab: ClassroomLabId;
  classroomViewMode: 'modules' | 'labs';
  activeReplayId: string | null;
  candidateName: string;
  wheelCalibratorOpen: boolean;
  wheelProfile: WheelCalibrationProfile;
  officialExamMode: boolean;
  officialExamStage: ExamContextMode | null;
  officialTheoryResult: OfficialTheoryExamResult | null;
  officialPracticalClosed: OfficialPracticalStageRecord | null;
  officialPracticalOpen: OfficialPracticalStageRecord | null;
  lastHudSyncMs: number;
  hud: VehicleTelemetrySnapshot;
  setActiveSection: (section: AppSection) => void;
  selectMission: (missionId: string) => void;
  restartMission: () => void;
  selectVehicle: (vehicleId: VehicleId) => void;
  setPayloadKg: (payloadKg: number) => void;
  setTransmissionMode: (transmission: TransmissionType) => void;
  setDriveMode: (driveMode: DriveMode4x4) => void;
  setMotoSteeringMode: (mode: MotoSteeringMode) => void;
  setTimeOfDay: (timeOfDay: TimeOfDay) => void;
  setWeather: (weather: WeatherCondition) => void;
  setCameraMode: (mode: CameraMode) => void;
  setControlMode: (mode: SimControlMode) => void;
  setAudioEnabled: (enabled: boolean) => void;
  setLearningTrack: (track: LearningTrack) => void;
  markLessonCompleted: (lessonId: string) => void;
  recordModuleQuizScore: (moduleId: string, scorePct: number) => void;
  recordInspectionPassed: (vehicleId: VehicleId) => void;
  openClassroomLab: (lab: ClassroomLabId) => void;
  setClassroomViewMode: (mode: 'modules' | 'labs') => void;
  setActiveReplayId: (id: string | null) => void;
  setCandidateName: (name: string) => void;
  setWheelCalibratorOpen: (open: boolean) => void;
  setWheelProfile: (profile: WheelCalibrationProfile) => void;
  recordOfficialTheoryResult: (result: OfficialTheoryExamResult) => void;
  startOfficialPracticalExam: (stage: ExamContextMode) => void;
  finishOfficialPracticalExam: () => Promise<OfficialPracticalStageRecord | null>;
  cancelOfficialPracticalExam: () => void;
  captureAndSaveActiveReplay: () => Promise<ReplayPackage>;
  hydrateFromPersistence: () => Promise<void>;
  triggerTurnSignal: (signal: 'left' | 'right' | 'hazards') => void;
  triggerHeadlightsToggle: () => void;
  triggerSideStandToggle: () => void;
  triggerEngineRestart: () => void;
  syncHudFromLiveState: (nowMs: number) => boolean;
}

const initialProfile = BOOTSTRAP_VEHICLE_PROFILES['sedan-corolla'];

export const useVialStore = create<VialStoreState>((set, get) => ({
  activeSection: 'simulador',
  activeMissionId: DEFAULT_MISSION_ID,
  selectedVehicleId: initialProfile.id,
  payloadKg: 0,
  transmissionMode: initialProfile.defaultTransmission,
  driveMode: initialProfile.defaultDriveMode,
  motoSteeringMode: 'countersteer_real',
  timeOfDay: 'day',
  weather: 'dry',
  cameraMode: 'third_person',
  controlMode: 'manual',
  audioEnabled: false,
  learningTrack: 'integral',
  completedLessonIds: [],
  moduleQuizScores: {},
  completedInspectionVehicles: [],
  activeClassroomLab: 'clutch',
  classroomViewMode: 'modules',
  activeReplayId: null,
  candidateName: 'Alumno VialPro 3D',
  wheelCalibratorOpen: false,
  wheelProfile: loadStoredWheelProfile(),
  officialExamMode: false,
  officialExamStage: null,
  officialTheoryResult: loadStoredTheoryResult(),
  officialPracticalClosed: null,
  officialPracticalOpen: null,
  lastHudSyncMs: 0,
  hud: createTelemetrySnapshot(0),

  setActiveSection: (activeSection) => set({ activeSection }),

  selectMission: (missionId) => {
    const mission = MISSIONS_BY_ID[missionId];
    if (!mission) return;
    globalSimController.loadMission(mission);
    const { ssf, rearSquatM } = computeBootstrapDynamicMetrics(
      mission.recommendedVehicleId,
      mission.payloadKg ?? 0
    );
    liveSimState.ssf = ssf;
    liveSimState.rearSquatM = rearSquatM;
    set({
      activeMissionId: mission.id,
      selectedVehicleId: mission.recommendedVehicleId,
      payloadKg: mission.payloadKg ?? 0,
      transmissionMode: mission.recommendedTransmission,
      driveMode: mission.recommendedDriveMode,
      timeOfDay: mission.timeOfDay,
      weather: mission.weather,
      hud: createTelemetrySnapshot(get().lastHudSyncMs),
    });
  },

  restartMission: () => {
    const mission = MISSIONS_BY_ID[get().activeMissionId];
    if (!mission) return;
    const { selectedVehicleId, payloadKg, transmissionMode, driveMode, timeOfDay, weather, motoSteeringMode } = get();
    globalSimController.loadMission(mission, {
      vehicleId: selectedVehicleId,
      payloadKg,
      transmission: transmissionMode,
      driveMode,
      timeOfDay,
      weather,
      motoSteeringMode,
    });
    set({
      hud: createTelemetrySnapshot(get().lastHudSyncMs),
    });
  },

  selectVehicle: (vehicleId) => {
    const profile = BOOTSTRAP_VEHICLE_PROFILES[vehicleId];
    resetLiveSimState(vehicleId, 0);
    globalSimController.configureChassis({
      vehicleId,
      payloadKg: 0,
      transmission: profile.defaultTransmission,
      driveMode: profile.defaultDriveMode,
    });
    const { ssf, rearSquatM } = computeBootstrapDynamicMetrics(vehicleId, 0);
    liveSimState.ssf = ssf;
    liveSimState.rearSquatM = rearSquatM;
    set({
      selectedVehicleId: vehicleId,
      payloadKg: 0,
      transmissionMode: profile.defaultTransmission,
      driveMode: profile.defaultDriveMode,
      hud: createTelemetrySnapshot(get().lastHudSyncMs),
    });
  },

  setPayloadKg: (payloadKg) => {
    const { selectedVehicleId, lastHudSyncMs } = get();
    const profile = BOOTSTRAP_VEHICLE_PROFILES[selectedVehicleId];
    const allowed = profile.payloadOptionsKg.includes(payloadKg) ? payloadKg : 0;
    globalSimController.configureChassis({ payloadKg: allowed });
    const { ssf, rearSquatM } = computeBootstrapDynamicMetrics(selectedVehicleId, allowed);
    liveSimState.payloadKg = allowed;
    liveSimState.ssf = ssf;
    liveSimState.rearSquatM = rearSquatM;
    liveSimState.pitchRad = profile.category === 'motorcycle' ? 0 : -rearSquatM * 0.25;
    set({
      payloadKg: allowed,
      hud: createTelemetrySnapshot(lastHudSyncMs),
    });
  },

  setTransmissionMode: (transmissionMode) => {
    globalSimController.configureChassis({ transmission: transmissionMode });
    set({
      transmissionMode,
      hud: createTelemetrySnapshot(get().lastHudSyncMs),
    });
  },

  setDriveMode: (driveMode) => {
    const profile = BOOTSTRAP_VEHICLE_PROFILES[get().selectedVehicleId];
    if (!profile.availableDriveModes.includes(driveMode)) return;
    globalSimController.configureChassis({ driveMode });
    liveSimState.driveMode = driveMode;
    set({
      driveMode,
      hud: createTelemetrySnapshot(get().lastHudSyncMs),
    });
  },

  setMotoSteeringMode: (motoSteeringMode) => {
    globalSimController.configureChassis({ motoSteeringMode });
    liveSimState.motoSteeringMode = motoSteeringMode;
    set({ motoSteeringMode });
  },

  setTimeOfDay: (timeOfDay) => {
    globalSimController.configureChassis({ timeOfDay });
    set({
      timeOfDay,
      hud: createTelemetrySnapshot(get().lastHudSyncMs),
    });
  },

  setWeather: (weather) => {
    globalSimController.configureChassis({ weather });
    liveSimState.surface = weather === 'rain' ? 'asphalt_wet' : 'asphalt_dry';
    set({
      weather,
      hud: createTelemetrySnapshot(get().lastHudSyncMs),
    });
  },

  setCameraMode: (cameraMode) => set({ cameraMode }),

  setControlMode: (controlMode) => {
    if (get().officialExamMode && controlMode === 'autopilot') {
      return;
    }
    globalSimController.setControlMode(controlMode);
    set({ controlMode });
  },

  setAudioEnabled: (audioEnabled) => set({ audioEnabled }),

  setLearningTrack: (learningTrack) => set({ learningTrack }),

  markLessonCompleted: (lessonId) => {
    set((state) =>
      state.completedLessonIds.includes(lessonId)
        ? state
        : { completedLessonIds: [...state.completedLessonIds, lessonId] }
    );
    void progressRepository.saveLessonCompleted(lessonId).catch(() => {});
  },

  recordModuleQuizScore: (moduleId, scorePct) => {
    const rounded = Math.round(scorePct);
    set((state) => ({
      moduleQuizScores: {
        ...state.moduleQuizScores,
        [moduleId]: Math.max(state.moduleQuizScores[moduleId] ?? 0, rounded),
      },
    }));
    void progressRepository.saveQuizScore(moduleId, rounded).catch(() => {});
  },

  recordInspectionPassed: (vehicleId) => {
    set((state) =>
      state.completedInspectionVehicles.includes(vehicleId)
        ? state
        : {
            completedInspectionVehicles: [
              ...state.completedInspectionVehicles,
              vehicleId,
            ],
          }
    );
    void progressRepository
      .saveInspectionResult({
        vehicleId,
        scorePct: 100,
        hiddenFaultsFound: 4,
        passed: true,
      })
      .catch(() => {});
  },

  openClassroomLab: (activeClassroomLab) =>
    set({
      activeSection: 'aula',
      classroomViewMode: 'labs',
      activeClassroomLab,
    }),

  setClassroomViewMode: (classroomViewMode) => set({ classroomViewMode }),

  setActiveReplayId: (activeReplayId) => set({ activeReplayId }),

  setCandidateName: (candidateName) => set({ candidateName }),

  setWheelCalibratorOpen: (wheelCalibratorOpen) => set({ wheelCalibratorOpen }),

  setWheelProfile: (wheelProfile) => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          WHEEL_PROFILE_STORAGE_KEY,
          JSON.stringify(wheelProfile)
        );
      }
    } catch {
      // Ignorar fallo de cuota/acceso en localStorage.
    }
    set({ wheelProfile });
  },

  recordOfficialTheoryResult: (officialTheoryResult) => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          THEORY_EXAM_STORAGE_KEY,
          JSON.stringify(officialTheoryResult)
        );
      }
    } catch {
      // Ignorar fallo de almacenamiento local.
    }
    void progressRepository
      .saveQuizScore('official-theory-30q', officialTheoryResult.scorePct)
      .catch(() => {});
    set({ officialTheoryResult });
  },

  startOfficialPracticalExam: (stage) => {
    const {
      selectedVehicleId,
      payloadKg,
      transmissionMode,
      driveMode,
      lastHudSyncMs,
    } = get();

    const targetMissionId =
      stage === 'circuito_cerrado'
        ? selectedVehicleId === 'moto-cb300r'
          ? 'm03-moto-fast-a2'
          : selectedVehicleId === 'pickup-hilux' ||
              selectedVehicleId === 'pickup-chevy'
            ? 'm04-hilux-hill-12pct'
            : 'm05-parking-bay'
        : 'm12-final-dgt-exam';

    const mission = MISSIONS_BY_ID[targetMissionId] ?? MISSIONS_BY_ID[DEFAULT_MISSION_ID]!;
    globalSimController.setControlMode('manual');
    globalSimController.loadMission(mission, {
      vehicleId: selectedVehicleId,
      payloadKg,
      transmission: transmissionMode,
      driveMode,
      motoSteeringMode: 'countersteer_real',
    });

    set({
      officialExamMode: true,
      officialExamStage: stage,
      controlMode: 'manual',
      motoSteeringMode: 'countersteer_real',
      activeMissionId: mission.id,
      timeOfDay: mission.timeOfDay,
      weather: mission.weather,
      activeSection: 'simulador',
      hud: createTelemetrySnapshot(lastHudSyncMs),
    });
  },

  finishOfficialPracticalExam: async () => {
    const state = get();
    if (!state.officialExamMode || !state.officialExamStage) {
      return null;
    }

    const stage = state.officialExamStage;
    const mission = globalSimController.getActiveMission();
    const faults = [...globalSimController.auditor.getFaults()];
    const theoryScore = state.officialTheoryResult?.scorePct ?? 100;
    const inspectionScore = state.completedInspectionVehicles.includes(
      state.selectedVehicleId
    )
      ? 100
      : 0;
    const verdict = globalSimController.auditor.getVerdict(stage, {
      theoryScore,
      inspectionScore,
    });

    const pkg = await get().captureAndSaveActiveReplay();

    const record: OfficialPracticalStageRecord = {
      stage,
      missionId: mission.id,
      missionTitle: mission.title,
      vehicleId: state.selectedVehicleId,
      transmission: state.transmissionMode,
      driveMode: state.driveMode,
      payloadKg: state.payloadKg,
      durationS: pkg.meta.durationS,
      progressRatio: liveSimState.missionProgressRatio,
      verdict,
      faults,
      replayId: pkg.meta.id,
      completedAtIso: pkg.meta.createdAtIso,
    };

    if (stage === 'circuito_cerrado') {
      set({
        officialPracticalClosed: record,
        officialExamMode: false,
        officialExamStage: null,
        activeSection: 'certificacion',
      });
    } else {
      set({
        officialPracticalOpen: record,
        officialExamMode: false,
        officialExamStage: null,
        activeSection: 'certificacion',
      });
    }
    return record;
  },

  cancelOfficialPracticalExam: () =>
    set({
      officialExamMode: false,
      officialExamStage: null,
    }),

  captureAndSaveActiveReplay: async () => {
    const pkg = globalSimController.exportCurrentReplayPackage();
    const faults = globalSimController.auditor.getFaults();
    await progressRepository.saveReplayPackage(pkg);
    await progressRepository.saveMissionAttempt({
      id: `att-${pkg.meta.id}`,
      missionId: pkg.meta.missionId ?? get().activeMissionId,
      vehicleId: pkg.meta.vehicleId,
      transmission: pkg.meta.transmission,
      payloadKg: pkg.meta.payloadKg,
      passed: pkg.meta.passed,
      overallScore: pkg.meta.overallScore,
      faultCounts: pkg.meta.faultCounts ?? { L: 0, D: 0, E: 0 },
      durationS: pkg.meta.durationS,
      replayId: pkg.meta.id,
      completedAtIso: pkg.meta.createdAtIso,
    });
    await progressRepository.saveFaultBatch(pkg.meta.id, faults);
    set({ activeReplayId: pkg.meta.id });
    return pkg;
  },

  hydrateFromPersistence: async () => {
    try {
      const snap = await progressRepository.loadProgressSnapshot();
      set((state) => {
        const mergedLessons = Array.from(
          new Set([...state.completedLessonIds, ...snap.completedLessonIds])
        );
        const mergedInspections = Array.from(
          new Set([
            ...state.completedInspectionVehicles,
            ...snap.completedInspectionVehicles,
          ])
        );
        const mergedQuizzes: Record<string, number> = { ...snap.moduleQuizScores };
        for (const [k, v] of Object.entries(state.moduleQuizScores)) {
          mergedQuizzes[k] = Math.max(mergedQuizzes[k] ?? 0, v);
        }
        return {
          completedLessonIds: mergedLessons,
          completedInspectionVehicles: mergedInspections,
          moduleQuizScores: mergedQuizzes,
        };
      });
    } catch {
      // Ignora fallo si IndexedDB no está disponible en un navegador restringido.
    }
  },

  triggerTurnSignal: (signal) => {
    globalSimController.toggleTurnSignal(signal);
    set({ hud: createTelemetrySnapshot(get().lastHudSyncMs) });
  },

  triggerHeadlightsToggle: () => {
    globalSimController.toggleHeadlights();
    set({ hud: createTelemetrySnapshot(get().lastHudSyncMs) });
  },

  triggerSideStandToggle: () => {
    globalSimController.toggleSideStand();
    set({ hud: createTelemetrySnapshot(get().lastHudSyncMs) });
  },

  triggerEngineRestart: () => {
    globalSimController.restartEngine();
    set({ hud: createTelemetrySnapshot(get().lastHudSyncMs) });
  },

  syncHudFromLiveState: (nowMs) => {
    const last = get().lastHudSyncMs;
    if (last > 0 && nowMs - last < HUD_SYNC_INTERVAL_MS) {
      return false;
    }
    set({
      lastHudSyncMs: nowMs,
      hud: createTelemetrySnapshot(nowMs),
    });
    return true;
  },
}));
