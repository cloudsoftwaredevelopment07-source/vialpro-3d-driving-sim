import { create } from 'zustand';
import type {
  CameraMode,
  DriveMode4x4,
  LearningTrack,
  MotoSteeringMode,
  TimeOfDay,
  TransmissionType,
  VehicleId,
  VehicleTelemetrySnapshot,
  WeatherCondition,
} from '../types';
import type { ClassroomLabId } from '../data/curriculum';
import { DEFAULT_MISSION_ID, MISSIONS_BY_ID } from '../data/missions';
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
  | 'simulador'
  | 'aula'
  | 'inspeccion'
  | 'debrief'
  | 'certificacion';

/** Frecuencia máxima de sincronización HUD (~15.15 Hz). */
export const HUD_SYNC_INTERVAL_MS = 66;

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
    globalSimController.setControlMode(controlMode);
    set({ controlMode });
  },

  setAudioEnabled: (audioEnabled) => set({ audioEnabled }),

  setLearningTrack: (learningTrack) => set({ learningTrack }),

  markLessonCompleted: (lessonId) =>
    set((state) =>
      state.completedLessonIds.includes(lessonId)
        ? state
        : { completedLessonIds: [...state.completedLessonIds, lessonId] }
    ),

  recordModuleQuizScore: (moduleId, scorePct) =>
    set((state) => ({
      moduleQuizScores: {
        ...state.moduleQuizScores,
        [moduleId]: Math.max(state.moduleQuizScores[moduleId] ?? 0, Math.round(scorePct)),
      },
    })),

  recordInspectionPassed: (vehicleId) =>
    set((state) =>
      state.completedInspectionVehicles.includes(vehicleId)
        ? state
        : {
            completedInspectionVehicles: [
              ...state.completedInspectionVehicles,
              vehicleId,
            ],
          }
    ),

  openClassroomLab: (activeClassroomLab) =>
    set({
      activeSection: 'aula',
      classroomViewMode: 'labs',
      activeClassroomLab,
    }),

  setClassroomViewMode: (classroomViewMode) => set({ classroomViewMode }),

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
