import { create } from 'zustand';
import type {
  CameraMode,
  DriveMode4x4,
  MotoSteeringMode,
  TimeOfDay,
  TransmissionType,
  VehicleId,
  VehicleTelemetrySnapshot,
  WeatherCondition,
} from '../types';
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
  selectedVehicleId: VehicleId;
  payloadKg: number;
  transmissionMode: TransmissionType;
  driveMode: DriveMode4x4;
  motoSteeringMode: MotoSteeringMode;
  timeOfDay: TimeOfDay;
  weather: WeatherCondition;
  cameraMode: CameraMode;
  lastHudSyncMs: number;
  hud: VehicleTelemetrySnapshot;
  setActiveSection: (section: AppSection) => void;
  selectVehicle: (vehicleId: VehicleId) => void;
  setPayloadKg: (payloadKg: number) => void;
  setDriveMode: (driveMode: DriveMode4x4) => void;
  setMotoSteeringMode: (mode: MotoSteeringMode) => void;
  setTimeOfDay: (timeOfDay: TimeOfDay) => void;
  setWeather: (weather: WeatherCondition) => void;
  setCameraMode: (mode: CameraMode) => void;
  syncHudFromLiveState: (nowMs: number) => boolean;
}

const initialProfile = BOOTSTRAP_VEHICLE_PROFILES['sedan-corolla'];

export const useVialStore = create<VialStoreState>((set, get) => ({
  activeSection: 'simulador',
  selectedVehicleId: initialProfile.id,
  payloadKg: 0,
  transmissionMode: initialProfile.defaultTransmission,
  driveMode: initialProfile.defaultDriveMode,
  motoSteeringMode: 'countersteer_real',
  timeOfDay: 'day',
  weather: 'dry',
  cameraMode: 'third_person',
  lastHudSyncMs: 0,
  hud: createTelemetrySnapshot(0),

  setActiveSection: (activeSection) => set({ activeSection }),

  selectVehicle: (vehicleId) => {
    const profile = BOOTSTRAP_VEHICLE_PROFILES[vehicleId];
    resetLiveSimState(vehicleId, 0);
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

  setDriveMode: (driveMode) => {
    const profile = BOOTSTRAP_VEHICLE_PROFILES[get().selectedVehicleId];
    if (!profile.availableDriveModes.includes(driveMode)) return;
    liveSimState.driveMode = driveMode;
    set({
      driveMode,
      hud: createTelemetrySnapshot(get().lastHudSyncMs),
    });
  },

  setMotoSteeringMode: (motoSteeringMode) => {
    liveSimState.motoSteeringMode = motoSteeringMode;
    set({ motoSteeringMode });
  },

  setTimeOfDay: (timeOfDay) => set({ timeOfDay }),

  setWeather: (weather) => {
    liveSimState.surface = weather === 'rain' ? 'asphalt_wet' : 'asphalt_dry';
    set({
      weather,
      hud: createTelemetrySnapshot(get().lastHudSyncMs),
    });
  },

  setCameraMode: (cameraMode) => set({ cameraMode }),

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
