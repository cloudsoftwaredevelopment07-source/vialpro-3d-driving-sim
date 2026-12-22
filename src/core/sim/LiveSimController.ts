/**
 * Controlador puro de simulación unificada (240 Hz física + Tráfico IA IDM/MOBIL + Peatones + Auditor DGT).
 * Cero dependencias de React o del DOM.
 *
 * Puente de coordenadas entre física/RoadGraph y Three.js:
 * - Física (`FourWheelDynamics`, `MotorcycleDynamics`), `RoadGraph.sampleLanePose`,
 *   `TrafficVehicleState.yawRad` y `PedestrianState.headingRad` usan ψ = atan2(dz, dx)
 *   con adelante = (cos ψ, 0, sin ψ).
 * - Three.js (`+X` adelante local, `+Y` arriba) y `CameraMath.ts` (fx = cos θ, fz = -sin θ)
 *   usan θ_three = -ψ.
 * - Por tanto: `liveSimState.yawRad = -egoPhysicsYawRad`,
 *   `liveSimState.steeringRad = -wheelSteerRad`,
 *   4 ruedas: `liveSimState.rollRad = -fourWheelState.rollRad`,
 *   moto: `liveSimState.rollRad = +(effectiveLeanDeg * Math.PI) / 180`.
 */

import type {
  DriveMode4x4,
  MotoSteeringMode,
  PedestrianState,
  ReplayPackage,
  TimeOfDay,
  TrafficLightState,
  TrafficVehicleState,
  TransmissionType,
  TurnSignalMode,
  VehicleId,
  WeatherCondition,
} from '../../types';
import type { DrivingInputFrame } from '../input/InputManager';
import { VEHICLES } from '../../data/vehicles';
import {
  DEFAULT_MISSION_ID,
  MISSIONS_BY_ID,
  computeMissionProgress,
  type ActiveMissionDefinition,
} from '../../data/missions';
import { DrivingAuditor } from '../evaluation/DrivingAuditor';
import { isManualTransmission } from '../physics/DrivetrainEngine';
import {
  createInitialFourWheelState,
  stepFourWheelDynamics,
  type FourWheelState,
} from '../physics/FourWheelDynamics';
import {
  COUNTERSTEER_THRESHOLD_KMH,
  createInitialMotorcycleState,
  stepMotorcycleDynamics,
  type MotorcycleState,
} from '../physics/MotorcycleDynamics';
import {
  WORLD_SURFACE_ZONES,
  queryTrackSurfaceAt,
  queryWorldElevationAt,
} from '../physics/SurfaceMap';
import { ReplayRecorder } from '../replay/ReplayRecorder';
import {
  computeEgoLeadMetrics,
  stepTrafficSimulation,
} from '../traffic/IdmMobilSolver';
import {
  createPedestrian,
  evaluateCrosswalkConflicts,
  stepPedestrians,
  type ApproachingHazardVehicle,
} from '../traffic/PedestrianAI';
import {
  createDefaultRoadGraph,
  evaluateTrafficSignals,
  projectPointToRoadGraph,
  sampleLanePose,
  type RoadGraphData,
} from '../traffic/RoadGraph';
import { liveSimState } from './liveSimState';

export type SimControlMode = 'manual' | 'autopilot';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function normalizeAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function createEmptyInput(): DrivingInputFrame {
  return {
    source: 'keyboard',
    steer: 0,
    throttle: 0,
    brake: 0,
    rearBrake: 0,
    clutchPedal: 0,
    handbrake: false,
    hornActive: false,
    shiftUpPressed: false,
    shiftDownPressed: false,
    toggleLeftSignal: false,
    toggleRightSignal: false,
    toggleHazards: false,
    toggleHeadlights: false,
    cycleDriveMode: false,
    toggleSideStand: false,
    cycleCamera: false,
    scanMirrorLeft: false,
    scanMirrorRight: false,
    restartEnginePressed: false,
    resetMissionPressed: false,
  };
}

/** Genera la flota inicial de 12 vehículos IA distribuidos sin solapamiento sobre RoadGraph. */
export function createInitialTrafficFleet(graph: RoadGraphData): TrafficVehicleState[] {
  const specs: readonly {
    id: string;
    laneId: string;
    s: number;
    targetSpeedMs: number;
    colorHex: string;
    lengthM?: number;
  }[] = [
    // Zona urbana semaforizada
    { id: 'ai-u-n-1', laneId: 'urban-n-in', s: 12, targetSpeedMs: 11.0, colorHex: '#94a3b8' },
    { id: 'ai-u-s-1', laneId: 'urban-s-out', s: 24, targetSpeedMs: 11.5, colorHex: '#38bdf8' },
    { id: 'ai-u-e-1', laneId: 'urban-e-in', s: 16, targetSpeedMs: 10.5, colorHex: '#f59e0b' },
    { id: 'ai-u-w-1', laneId: 'urban-w-out', s: 22, targetSpeedMs: 11.0, colorHex: '#e2e8f0' },
    // Rotonda y acceso sur
    { id: 'ai-rb-1', laneId: 'rb-seg-nw', s: 6, targetSpeedMs: 7.2, colorHex: '#10b981' },
    { id: 'ai-rb-2', laneId: 'rb-seg-se', s: 6, targetSpeedMs: 7.2, colorHex: '#a78bfa' },
    { id: 'ai-rb-in', laneId: 'rb-south-in', s: 10, targetSpeedMs: 7.8, colorHex: '#fb7185' },
    // Autopista 2x2 con diferencial de velocidad para adelantamientos MOBIL
    { id: 'ai-hwy-eb-slow', laneId: 'hwy-eb-right', s: 125, targetSpeedMs: 19.5, colorHex: '#64748b', lengthM: 4.8 },
    { id: 'ai-hwy-eb-fast', laneId: 'hwy-eb-right', s: 70, targetSpeedMs: 26.5, colorHex: '#0ea5e9' },
    { id: 'ai-hwy-eb-left', laneId: 'hwy-eb-left', s: 165, targetSpeedMs: 27.5, colorHex: '#f8fafc' },
    { id: 'ai-hwy-wb-right', laneId: 'hwy-wb-right', s: 90, targetSpeedMs: 23.0, colorHex: '#fbbf24' },
    { id: 'ai-hwy-wb-left', laneId: 'hwy-wb-left', s: 170, targetSpeedMs: 26.0, colorHex: '#cbd5e1' },
  ];

  return specs.map((sp) => {
    const pose = sampleLanePose(graph, sp.laneId, sp.s);
    return {
      id: sp.id,
      laneId: sp.laneId,
      s: sp.s,
      x: pose.x,
      z: pose.z,
      yawRad: pose.yawRad,
      speedMs: Math.min(sp.targetSpeedMs, 14),
      accelerationMs2: 0,
      lengthM: sp.lengthM ?? 4.4,
      widthM: 1.82,
      targetSpeedMs: sp.targetSpeedMs,
      colorHex: sp.colorHex,
      isStoppedForSignal: false,
      politeness: 0.35,
      laneChangeCooldownS: 0,
      turnIndicator: 'none',
    };
  });
}

/** Genera 3 peatones reactivos sobre los pasos de cebra principales. */
export function createInitialPedestrians(graph: RoadGraphData): PedestrianState[] {
  return [
    createPedestrian(graph, 'ped-urban-north', 'cw-urban-north', 1.35),
    createPedestrian(graph, 'ped-urban-east', 'cw-urban-east', 1.25),
    createPedestrian(graph, 'ped-rb-south', 'cw-roundabout-south', 1.3),
  ];
}

export interface ChassisConfigPatch {
  vehicleId?: VehicleId;
  payloadKg?: number;
  transmission?: TransmissionType;
  driveMode?: DriveMode4x4;
  motoSteeringMode?: MotoSteeringMode;
  weather?: WeatherCondition;
  timeOfDay?: TimeOfDay;
}

export class LiveSimController {
  public readonly roadGraph: RoadGraphData;
  public readonly auditor: DrivingAuditor;
  public readonly replayRecorder = new ReplayRecorder();

  private activeMission: ActiveMissionDefinition;
  private vehicleId: VehicleId;
  private payloadKg: number;
  private transmission: TransmissionType;
  private driveMode: DriveMode4x4;
  private motoSteeringMode: MotoSteeringMode = 'countersteer_real';
  private weather: WeatherCondition;
  private timeOfDay: TimeOfDay;
  private controlMode: SimControlMode = 'manual';

  private fourWheelState: FourWheelState;
  private motoState: MotorcycleState;
  private trafficVehicles: TrafficVehicleState[];
  private pedestrians: PedestrianState[];
  private signals: TrafficLightState[];
  private pedClearedTimers = new Map<string, number>();

  private requestedGear = 0;
  private turnSignal: TurnSignalMode = 'none';
  private headlightsOn = false;
  private sideStandDown = false;

  private simTimeS = 0;
  private missionElapsedS = 0;
  private missionProgressRatio = 0;
  private missionCompleted = false;
  private peakAvoidanceSpeedKmh = 0;
  private reverseEntriesCount = 0;
  private prevGear = 0;
  private prevLaneId: string | null = null;
  private prevLaneS = 0;
  private stoppedNearStopLine = false;
  private parkingAudited = false;
  private a2Audited = false;
  private steerSmoothForVisual = 0;

  constructor(initialMissionId: string = DEFAULT_MISSION_ID) {
    this.roadGraph = createDefaultRoadGraph();
    this.auditor = new DrivingAuditor();
    const mission = MISSIONS_BY_ID[initialMissionId] ?? Object.values(MISSIONS_BY_ID)[0]!;
    this.activeMission = mission;
    this.vehicleId = mission.recommendedVehicleId;
    this.payloadKg = mission.payloadKg ?? 0;
    this.transmission = mission.recommendedTransmission;
    this.driveMode = mission.recommendedDriveMode;
    this.weather = mission.weather;
    this.timeOfDay = mission.timeOfDay;

    this.fourWheelState = createInitialFourWheelState(VEHICLES['sedan-corolla']);
    this.motoState = createInitialMotorcycleState(VEHICLES['moto-cb300r']);
    this.trafficVehicles = createInitialTrafficFleet(this.roadGraph);
    this.pedestrians = createInitialPedestrians(this.roadGraph);
    this.signals = evaluateTrafficSignals(this.roadGraph.signals, 0);

    this.loadMission(mission);
  }

  public getActiveMission(): ActiveMissionDefinition {
    return this.activeMission;
  }

  public getControlMode(): SimControlMode {
    return this.controlMode;
  }

  public setControlMode(mode: SimControlMode): void {
    this.controlMode = mode;
  }

  public getTrafficVehicles(): readonly TrafficVehicleState[] {
    return this.trafficVehicles;
  }

  public getPedestrians(): readonly PedestrianState[] {
    return this.pedestrians;
  }

  public getSignals(): readonly TrafficLightState[] {
    return this.signals;
  }

  public loadMission(mission: ActiveMissionDefinition, overrides?: ChassisConfigPatch): void {
    this.activeMission = mission;
    this.vehicleId = overrides?.vehicleId ?? mission.recommendedVehicleId;
    const spec = VEHICLES[this.vehicleId];
    this.payloadKg = overrides?.payloadKg ?? mission.payloadKg ?? 0;
    this.transmission = overrides?.transmission ?? mission.recommendedTransmission;
    if (!spec.availableTransmissions.includes(this.transmission)) {
      this.transmission = spec.defaultTransmission;
    }
    this.driveMode = overrides?.driveMode ?? mission.recommendedDriveMode;
    if (!spec.availableDriveModes.includes(this.driveMode)) {
      this.driveMode = spec.defaultDriveMode;
    }
    this.weather = overrides?.weather ?? mission.weather;
    this.timeOfDay = overrides?.timeOfDay ?? mission.timeOfDay;
    if (overrides?.motoSteeringMode) {
      this.motoSteeringMode = overrides.motoSteeringMode;
    }

    this.headlightsOn = this.timeOfDay === 'night' || this.weather === 'rain';
    this.turnSignal = 'none';
    this.sideStandDown = false;
    this.requestedGear = isManualTransmission(this.transmission) ? 0 : 1;
    this.prevGear = this.requestedGear;
    this.missionElapsedS = 0;
    this.missionProgressRatio = 0;
    this.missionCompleted = false;
    this.peakAvoidanceSpeedKmh = 0;
    this.reverseEntriesCount = 0;
    this.prevLaneId = null;
    this.prevLaneS = 0;
    this.stoppedNearStopLine = false;
    this.parkingAudited = false;
    this.a2Audited = false;
    this.steerSmoothForVisual = 0;

    this.resetEgoPhysicsAt(mission.spawnX, mission.spawnZ, mission.spawnYawRad);
    this.auditor.reset();
    this.trafficVehicles = createInitialTrafficFleet(this.roadGraph);
    this.pedestrians = createInitialPedestrians(this.roadGraph);
    this.pedClearedTimers.clear();
    this.signals = evaluateTrafficSignals(this.roadGraph.signals, this.simTimeS);

    this.writeLiveSimState(0, 0, 0, 0);
    this.replayRecorder.reset();
    this.replayRecorder.step(0.001, liveSimState, [], []);
  }

  private resetEgoPhysicsAt(x: number, z: number, yawRad: number): void {
    const spec = VEHICLES[this.vehicleId];
    const y = queryWorldElevationAt(x, z);
    if (spec.category === 'motorcycle') {
      const mState = createInitialMotorcycleState(spec);
      this.motoState = { ...mState, x, y, z, yawRad };
    } else {
      const fState = createInitialFourWheelState(spec, {
        payloadKg: this.payloadKg,
        driveMode: this.driveMode,
      });
      this.fourWheelState = { ...fState, x, y, z, yawRad };
    }
  }

  public configureChassis(patch: ChassisConfigPatch): void {
    const prevVehicleId = this.vehicleId;
    if (patch.vehicleId !== undefined) this.vehicleId = patch.vehicleId;
    const spec = VEHICLES[this.vehicleId];

    if (patch.payloadKg !== undefined) {
      this.payloadKg = spec.bed ? patch.payloadKg : 0;
    } else if (patch.vehicleId !== undefined && patch.vehicleId !== prevVehicleId) {
      this.payloadKg = 0;
    }

    if (patch.transmission !== undefined && spec.availableTransmissions.includes(patch.transmission)) {
      this.transmission = patch.transmission;
    } else if (patch.vehicleId !== undefined && patch.vehicleId !== prevVehicleId) {
      this.transmission = spec.defaultTransmission;
    }

    if (patch.driveMode !== undefined && spec.availableDriveModes.includes(patch.driveMode)) {
      this.driveMode = patch.driveMode;
    } else if (patch.vehicleId !== undefined && patch.vehicleId !== prevVehicleId) {
      this.driveMode = spec.defaultDriveMode;
    }

    if (patch.motoSteeringMode !== undefined) {
      this.motoSteeringMode = patch.motoSteeringMode;
    }
    if (patch.weather !== undefined) {
      this.weather = patch.weather;
      if (patch.weather === 'rain') {
        this.headlightsOn = true;
      }
    }
    if (patch.timeOfDay !== undefined) {
      this.timeOfDay = patch.timeOfDay;
      if (patch.timeOfDay === 'night') {
        this.headlightsOn = true;
      }
    }

    if (patch.vehicleId !== undefined && patch.vehicleId !== prevVehicleId) {
      const curPose = this.getEgoPosePhysics();
      this.requestedGear = isManualTransmission(this.transmission) ? 0 : 1;
      this.sideStandDown = false;
      this.resetEgoPhysicsAt(curPose.x, curPose.z, curPose.yawRad);
    }

    this.writeLiveSimState(0, 0, 0, 0);
  }

  public toggleTurnSignal(mode: 'left' | 'right' | 'hazards'): void {
    this.turnSignal = this.turnSignal === mode ? 'none' : mode;
    liveSimState.turnSignal = this.turnSignal;
  }

  public toggleHeadlights(): void {
    this.headlightsOn = !this.headlightsOn;
    liveSimState.headlightsOn = this.headlightsOn;
  }

  public setHeadlights(on: boolean): void {
    this.headlightsOn = on;
    liveSimState.headlightsOn = on;
  }

  public toggleSideStand(): void {
    this.sideStandDown = !this.sideStandDown;
    liveSimState.sideStandDown = this.sideStandDown;
  }

  public restartEngine(): void {
    const spec = VEHICLES[this.vehicleId];
    if (spec.category === 'motorcycle') {
      this.motoState = {
        ...this.motoState,
        lowsideFell: false,
        drivetrain: {
          ...this.motoState.drivetrain,
          stalled: false,
          engineRunning: true,
          rpm: spec.idleRpm,
          gear: 0,
        },
      };
      this.requestedGear = 0;
      this.sideStandDown = false;
    } else {
      this.fourWheelState = {
        ...this.fourWheelState,
        drivetrain: {
          ...this.fourWheelState.drivetrain,
          stalled: false,
          engineRunning: true,
          rpm: spec.idleRpm,
          gear: 0,
        },
      };
      this.requestedGear = isManualTransmission(this.transmission) ? 0 : 1;
    }
    this.writeLiveSimState(0, 0, 0, 0);
  }

  private cycleDriveMode(): void {
    const spec = VEHICLES[this.vehicleId];
    const modes = spec.availableDriveModes;
    if (modes.length <= 1) return;
    const idx = modes.indexOf(this.driveMode);
    this.driveMode = modes[(idx + 1) % modes.length] ?? modes[0]!;
    liveSimState.driveMode = this.driveMode;
  }

  private getEgoPosePhysics(): { x: number; y: number; z: number; yawRad: number; speedMs: number } {
    const spec = VEHICLES[this.vehicleId];
    if (spec.category === 'motorcycle') {
      return {
        x: this.motoState.x,
        y: this.motoState.y,
        z: this.motoState.z,
        yawRad: this.motoState.yawRad,
        speedMs: this.motoState.speedMs,
      };
    }
    return {
      x: this.fourWheelState.x,
      y: this.fourWheelState.y,
      z: this.fourWheelState.z,
      yawRad: this.fourWheelState.yawRad,
      speedMs: this.fourWheelState.vx,
    };
  }

  private computeAutopilotInput(): DrivingInputFrame {
    const spec = VEHICLES[this.vehicleId];
    const isMoto = spec.category === 'motorcycle';
    const ego = this.getEgoPosePhysics();
    const speedKmh = Math.abs(ego.speedMs) * 3.6;

    const dx = this.activeMission.targetX - ego.x;
    const dz = this.activeMission.targetZ - ego.z;
    const distToGoal = Math.hypot(dx, dz);

    // Rumbo deseado hacia el objetivo en convención física ψ = atan2(dz, dx)
    const desiredYaw = Math.atan2(dz, dx);
    const headingErr = normalizeAngleRad(desiredYaw - ego.yawRad);

    let steer = clamp(headingErr * 2.2, -1, 1);
    if (isMoto && speedKmh > COUNTERSTEER_THRESHOLD_KMH && this.motoSteeringMode === 'countersteer_real') {
      steer = -steer;
    }

    // Respetar semáforo rojo, peatones y vehículo líder
    let shouldStop = distToGoal <= Math.max(1.5, this.activeMission.targetRadiusM * 0.75);
    const proj = projectPointToRoadGraph(this.roadGraph, ego.x, ego.z);
    if (proj?.lane.trafficLightId && proj.lane.stopLineSM !== undefined) {
      const sig = this.signals.find((s) => s.id === proj.lane.trafficLightId);
      const distToLine = proj.lane.stopLineSM - proj.s;
      if (sig && sig.phase !== 'green' && distToLine > -1.0 && distToLine < 18) {
        shouldStop = true;
      }
    }
    const pedConflict = this.pedestrians.some((p) => {
      if (p.state !== 'crossing') return false;
      const d = Math.hypot(p.x - ego.x, p.z - ego.z);
      return d < 14;
    });
    if (pedConflict) {
      shouldStop = true;
    }

    const lead = computeEgoLeadMetrics(this.roadGraph, this.trafficVehicles, {
      x: ego.x,
      z: ego.z,
      speedMs: ego.speedMs,
      lengthM: spec.dimensions.lengthM,
    });
    if (lead.gapM < 12) {
      shouldStop = true;
    }

    const cruiseTargetKmh =
      this.activeMission.id === 'm03-moto-fast-a2'
        ? 56
        : Math.min(proj?.speedLimitKmh ?? 40, this.activeMission.zone === 'highway' ? 88 : 34);

    if (this.requestedGear === 0 && !shouldStop) {
      this.requestedGear = 1;
    }
    const rpm = isMoto ? this.motoState.drivetrain.rpm : this.fourWheelState.drivetrain.rpm;
    const maxGear = spec.gearRatios.length;
    if (isManualTransmission(this.transmission)) {
      if (rpm > spec.redlineRpm * 0.65 && this.requestedGear < maxGear && !shouldStop) {
        this.requestedGear += 1;
      }
    }

    let clutchPedal = 0;
    if (isManualTransmission(this.transmission)) {
      if (shouldStop && speedKmh < 8) clutchPedal = 1;
      else if (speedKmh < 10 && !shouldStop) clutchPedal = 0.44;
    }

    const throttle = shouldStop ? 0 : speedKmh < cruiseTargetKmh ? 0.56 : 0.22;
    const brake = shouldStop ? (speedKmh > 1 ? 0.65 : 0.9) : speedKmh > cruiseTargetKmh + 4 ? 0.35 : 0;

    return {
      ...createEmptyInput(),
      steer,
      throttle,
      brake,
      rearBrake: isMoto ? brake * 0.4 : 0,
      clutchPedal,
    };
  }

  public step(
    dtSeconds: number,
    rawInput: DrivingInputFrame = createEmptyInput(),
    modeOverride?: SimControlMode
  ): void {
    const dt = clamp(dtSeconds, 0, 0.05);
    if (dt === 0) return;

    if (modeOverride !== undefined) {
      this.controlMode = modeOverride;
    }

    if (rawInput.resetMissionPressed) {
      this.loadMission(this.activeMission);
      return;
    }

    // Procesar bordes discretos del usuario (válidos tanto en manual como en demo)
    if (rawInput.toggleLeftSignal) this.toggleTurnSignal('left');
    if (rawInput.toggleRightSignal) this.toggleTurnSignal('right');
    if (rawInput.toggleHazards) this.toggleTurnSignal('hazards');
    if (rawInput.toggleHeadlights) this.toggleHeadlights();
    if (rawInput.cycleDriveMode) this.cycleDriveMode();
    if (rawInput.toggleSideStand) this.toggleSideStand();
    if (rawInput.restartEnginePressed) this.restartEngine();
    if (rawInput.scanMirrorLeft || rawInput.scanMirrorRight) {
      this.auditor.recordMirrorScan(this.simTimeS);
    }

    const spec = VEHICLES[this.vehicleId];
    const isMoto = spec.category === 'motorcycle';
    const maxGear = spec.gearRatios.length;
    const minGear = isMoto ? 0 : -1;

    if (rawInput.shiftUpPressed) {
      this.requestedGear = Math.min(maxGear, this.requestedGear + 1);
    }
    if (rawInput.shiftDownPressed) {
      this.requestedGear = Math.max(minGear, this.requestedGear - 1);
    }

    const input = this.controlMode === 'autopilot' ? this.computeAutopilotInput() : rawInput;

    // Registrar cambios a reversa para auditoría de estacionamiento en batería
    if (this.requestedGear === -1 && this.prevGear !== -1) {
      this.reverseEntriesCount += 1;
    }
    this.prevGear = this.requestedGear;

    // Avanzar reloj de simulación (sincroniza semáforos en WorldScene.tsx)
    this.simTimeS += dt;
    this.missionElapsedS += dt;
    liveSimState.simTimeS = this.simTimeS;
    liveSimState.previewTimeS = this.simTimeS;

    // 1. Consultar superficie reconciliada con la escena 3D y avanzar física 240 Hz
    const preEgo = this.getEgoPosePhysics();
    const surfaceProps = queryTrackSurfaceAt(preEgo.x, preEgo.z, this.weather, WORLD_SURFACE_ZONES);

    if (isMoto) {
      this.motoState = stepMotorcycleDynamics(
        spec,
        this.motoState,
        {
          throttle: input.throttle,
          frontBrake: input.brake,
          rearBrake: input.rearBrake,
          clutchPedal: input.clutchPedal,
          steerInput: input.steer,
          gear: this.requestedGear,
          sideStandDown: this.sideStandDown,
          steeringMode: this.motoSteeringMode,
          transmission: this.transmission,
          surface: surfaceProps.type,
          weather: this.weather,
        },
        dt
      );
      this.motoState = {
        ...this.motoState,
        y: queryWorldElevationAt(this.motoState.x, this.motoState.z),
      };
    } else {
      this.fourWheelState = stepFourWheelDynamics(
        spec,
        this.fourWheelState,
        {
          throttle: input.throttle,
          brake: input.brake,
          clutchPedal: input.clutchPedal,
          steerInput: input.steer,
          gear: this.requestedGear,
          handbrake: input.handbrake,
          transmission: this.transmission,
          driveMode: this.driveMode,
          payloadKg: this.payloadKg,
          surface: surfaceProps.type,
          weather: this.weather,
        },
        dt
      );
      this.fourWheelState = {
        ...this.fourWheelState,
        y: queryWorldElevationAt(this.fourWheelState.x, this.fourWheelState.z),
      };
    }

    const ego = this.getEgoPosePhysics();
    const egoSpeedKmh = Math.abs(ego.speedMs) * 3.6;
    if (egoSpeedKmh > this.peakAvoidanceSpeedKmh) {
      this.peakAvoidanceSpeedKmh = egoSpeedKmh;
    }

    // 2. Avanzar semáforos, peatones reactivos y tráfico IA IDM+MOBIL
    this.signals = evaluateTrafficSignals(this.roadGraph.signals, this.simTimeS);

    const hazardVehicles: ApproachingHazardVehicle[] = [
      { x: ego.x, z: ego.z, speedMs: Math.abs(ego.speedMs) },
      ...this.trafficVehicles.map((v) => ({ x: v.x, z: v.z, speedMs: v.speedMs })),
    ];
    let nextPeds = stepPedestrians(
      this.roadGraph,
      this.pedestrians,
      this.signals,
      dt,
      hazardVehicles
    );
    // Respawn automático tras 4.0 s para mantener pasos peatonales activos
    nextPeds = nextPeds.map((p) => {
      if (p.state === 'cleared') {
        const elapsed = (this.pedClearedTimers.get(p.id) ?? 0) + dt;
        if (elapsed >= 4.0) {
          this.pedClearedTimers.delete(p.id);
          return createPedestrian(this.roadGraph, p.id, p.crosswalkId, p.speedMs);
        }
        this.pedClearedTimers.set(p.id, elapsed);
      } else {
        this.pedClearedTimers.delete(p.id);
      }
      return p;
    });
    this.pedestrians = nextPeds;

    this.trafficVehicles = stepTrafficSimulation(
      this.roadGraph,
      this.trafficVehicles,
      this.signals,
      this.pedestrians,
      dt,
      {
        ego: {
          x: ego.x,
          z: ego.z,
          speedMs: Math.max(0, ego.speedMs),
          lengthM: spec.dimensions.lengthM,
        },
        enableMobil: true,
      }
    );

    // 3. Evaluar métricas viales y auditar DGT/MSF/Smith
    const proj = projectPointToRoadGraph(this.roadGraph, ego.x, ego.z);
    const speedLimitKmh = proj?.speedLimitKmh ?? 50;
    const leadMetrics = computeEgoLeadMetrics(this.roadGraph, this.trafficVehicles, {
      x: ego.x,
      z: ego.z,
      speedMs: Math.max(0, ego.speedMs),
      lengthM: spec.dimensions.lengthM,
    });
    const cwConflict = evaluateCrosswalkConflicts(
      this.roadGraph,
      this.pedestrians,
      ego.x,
      ego.z,
      Math.abs(ego.speedMs)
    );

    let ranRedLight = false;
    let skippedStopSign = false;
    if (proj && proj.lane.stopLineSM !== undefined) {
      if (this.prevLaneId === proj.laneId) {
        const lineS = proj.lane.stopLineSM;
        if (Math.abs(proj.s - lineS) < 6 && egoSpeedKmh < 3.0) {
          this.stoppedNearStopLine = true;
        }
        const crossed = this.prevLaneS < lineS && proj.s >= lineS;
        if (crossed) {
          if (proj.lane.trafficLightId) {
            const sig = this.signals.find((s) => s.id === proj.lane.trafficLightId);
            if (sig?.phase === 'red') {
              ranRedLight = true;
            }
          }
          if (proj.lane.stopSign === 'STOP' && !this.stoppedNearStopLine && egoSpeedKmh > 4) {
            skippedStopSign = true;
          }
          this.stoppedNearStopLine = false;
        }
      } else {
        this.stoppedNearStopLine = false;
      }
      this.prevLaneId = proj.laneId;
      this.prevLaneS = proj.s;
    }

    const collisionOccurred = this.trafficVehicles.some((ai) => {
      const dist = Math.hypot(ai.x - ego.x, ai.z - ego.z);
      return dist < (spec.dimensions.lengthM + ai.lengthM) * 0.34 && dist > 0.01;
    });

    const isNight = this.timeOfDay === 'night';
    const hardBrakeEvent =
      isMoto
        ? input.brake > 0.88 && egoSpeedKmh > 25
        : this.fourWheelState.axMs2 < -6.8 && egoSpeedKmh > 25;

    this.auditor.auditFrame({
      timestampS: this.simTimeS,
      dt,
      x: ego.x,
      z: ego.z,
      speedKmh: egoSpeedKmh,
      speedLimitKmh,
      stalled: isMoto ? this.motoState.drivetrain.stalled : this.fourWheelState.drivetrain.stalled,
      inIntersectionDanger: Boolean(proj?.lane.trafficLightId && proj.s > (proj.lane.stopLineSM ?? 999)),
      blockingTraffic: leadMetrics.leaderId !== null && egoSpeedKmh < 2,
      ranRedLight,
      skippedStopSign,
      pedestrianConflict: cwConflict.hasConflict,
      collisionOccurred,
      curbInvasion:
        this.activeMission.examMode === 'circulacion_abierta' &&
        Boolean(proj && proj.distanceToCenterM > proj.lane.laneWidthM * 0.85),
      motoFallOccurred: isMoto ? this.motoState.lowsideFell : false,
      headwaySeconds: leadMetrics.headwaySeconds,
      ttcSeconds: leadMetrics.ttcSeconds,
      isNight,
      headlightsOn: this.headlightsOn,
      isUnlitRoad: this.activeMission.zone === 'highway',
      drivelineBindingActive: isMoto ? false : this.fourWheelState.drivelineBindingActive,
      ltr: isMoto ? 0 : this.fourWheelState.ltr,
      hardBrakeEvent,
    });

    // 4. Evaluar progreso y auditorías específicas de misión
    const prog = computeMissionProgress(
      this.activeMission.spawnX,
      this.activeMission.spawnZ,
      this.activeMission.targetX,
      this.activeMission.targetZ,
      this.activeMission.targetRadiusM,
      ego.x,
      ego.z,
      egoSpeedKmh
    );
    this.missionProgressRatio = prog.progressRatio;
    if (prog.reachedGoal) {
      this.missionCompleted = true;
    }

    if (
      this.activeMission.id === 'm03-moto-fast-a2' &&
      !this.a2Audited &&
      (this.missionCompleted || this.missionElapsedS > 25.0)
    ) {
      this.a2Audited = true;
      this.auditor.auditA2FastCircuitResult({
        timestampS: this.simTimeS,
        x: ego.x,
        z: ego.z,
        elapsedTimeS: this.missionElapsedS,
        avoidanceSpeedKmh: this.peakAvoidanceSpeedKmh,
      });
    }

    if (this.activeMission.id === 'm05-parking-bay' && !this.parkingAudited && this.missionCompleted) {
      this.parkingAudited = true;
      const protrusionM = Math.max(0, prog.distanceToTargetM - 0.8);
      this.auditor.auditParkingResult({
        timestampS: this.simTimeS,
        x: ego.x,
        z: ego.z,
        protrusionM,
        extraReverseCorrections: Math.max(0, this.reverseEntriesCount - 1),
      });
    }

    // Suavizar visual de dirección para el rig 3D
    const targetSteerVisual = isMoto
      ? -(this.motoState.handlebarSteerDeg * Math.PI) / 180
      : -input.steer * ((spec.suspension.maxSteerDeg * Math.PI) / 180);
    this.steerSmoothForVisual +=
      (targetSteerVisual - this.steerSmoothForVisual) * Math.min(1, dt * 12);

    this.writeLiveSimState(
      input.throttle,
      input.brake,
      input.rearBrake,
      input.clutchPedal,
      speedLimitKmh,
      leadMetrics.headwaySeconds,
      leadMetrics.ttcSeconds
    );
    this.replayRecorder.step(
      dt,
      liveSimState,
      this.auditor.getFaults(),
      this.auditor.getSifEvents()
    );
  }

  public syncLiveStateSnapshot(): void {
    this.writeLiveSimState(
      liveSimState.throttle,
      liveSimState.frontBrake,
      liveSimState.rearBrake,
      liveSimState.clutch,
      liveSimState.speedLimitKmh,
      liveSimState.headwaySeconds,
      liveSimState.ttcSeconds
    );
  }

  public exportCurrentReplayPackage(customId?: string): ReplayPackage {
    const verdict = this.auditor.getVerdict(this.activeMission.examMode);
    const id = customId ?? `rep-${Date.now()}-${this.activeMission.id}`;
    return this.replayRecorder.buildPackage({
      id,
      createdAtIso: new Date().toISOString(),
      vehicleId: this.vehicleId,
      transmission: this.transmission,
      payloadKg: this.payloadKg,
      passed: verdict.passed,
      overallScore: verdict.competency.overallScore,
      missionId: this.activeMission.id,
      missionCode: this.activeMission.code,
      missionTitle: this.activeMission.title,
      driveMode: this.driveMode,
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      examMode: this.activeMission.examMode,
      faultCounts: { ...verdict.counts },
    });
  }

  private writeLiveSimState(
    throttle: number,
    frontBrake: number,
    rearBrake: number,
    clutchPedal: number,
    speedLimitKmh = 50,
    headwaySeconds = 99,
    ttcSeconds = 99
  ): void {
    const spec = VEHICLES[this.vehicleId];
    const isMoto = spec.category === 'motorcycle';
    const verdict = this.auditor.getVerdict(this.activeMission.examMode);
    const faults = this.auditor.getFaults();
    const latestFault = faults.length > 0 ? faults[faults.length - 1] : null;

    liveSimState.vehicleId = this.vehicleId;
    liveSimState.payloadKg = this.payloadKg;
    liveSimState.driveMode = this.driveMode;
    liveSimState.motoSteeringMode = this.motoSteeringMode;
    liveSimState.turnSignal = this.turnSignal;
    liveSimState.headlightsOn = this.headlightsOn;
    liveSimState.sideStandDown = this.sideStandDown;
    liveSimState.throttle = throttle;
    liveSimState.frontBrake = frontBrake;
    liveSimState.rearBrake = isMoto ? rearBrake : frontBrake;
    liveSimState.clutch = clutchPedal;
    liveSimState.steeringRad = this.steerSmoothForVisual;
    liveSimState.speedLimitKmh = speedLimitKmh;
    liveSimState.headwaySeconds = Number.isFinite(headwaySeconds) ? headwaySeconds : 99;
    liveSimState.ttcSeconds = Number.isFinite(ttcSeconds) ? ttcSeconds : 99;
    liveSimState.missionElapsedS = this.missionElapsedS;
    liveSimState.missionProgressRatio = this.missionProgressRatio;
    liveSimState.missionCompleted = this.missionCompleted;
    liveSimState.faultCounts = { ...verdict.counts };
    liveSimState.latestFaultMessage = latestFault?.message ?? null;
    liveSimState.latestFaultSeverity = latestFault?.severity ?? null;
    liveSimState.verdictPassed = verdict.passed;
    liveSimState.competencyScore = verdict.competency.overallScore;
    liveSimState.trafficVehicles = this.trafficVehicles;
    liveSimState.pedestrians = this.pedestrians;
    liveSimState.signals = this.signals;

    if (isMoto) {
      const m = this.motoState;
      const surface = queryTrackSurfaceAt(m.x, m.z, this.weather, WORLD_SURFACE_ZONES);
      liveSimState.x = m.x;
      liveSimState.y = m.y;
      liveSimState.z = m.z;
      liveSimState.yawRad = -m.yawRad;
      liveSimState.pitchRad = 0;
      liveSimState.rollRad = (m.effectiveLeanDeg * Math.PI) / 180;
      liveSimState.speedKmh = m.speedMs * 3.6;
      liveSimState.rpm = m.drivetrain.rpm;
      liveSimState.gear = m.drivetrain.gear;
      liveSimState.engineRunning = m.drivetrain.engineRunning;
      liveSimState.stalled = m.drivetrain.stalled;
      liveSimState.surface = surface.type;
      liveSimState.ssf = 0;
      liveSimState.ltr = 0;
      liveSimState.rearSquatM = 0;
      liveSimState.leanDeg = m.effectiveLeanDeg;
      liveSimState.cossalterShiftDeg = m.cossalterShiftDeg;
      liveSimState.kammUsageRatio = Math.max(m.kammUsageFront, m.kammUsageRear);
      liveSimState.inFrictionZone = clutchPedal <= 0.65 && clutchPedal >= 0.28;
      liveSimState.clutchEngagement = clamp((0.65 - clutchPedal) / (0.65 - 0.28), 0, 1);
      liveSimState.drivelineBindingActive = false;
      liveSimState.stoppieActive = m.stoppieActive;
      liveSimState.lowsideFell = m.lowsideFell;
    } else {
      const f = this.fourWheelState;
      const surface = queryTrackSurfaceAt(f.x, f.z, this.weather, WORLD_SURFACE_ZONES);
      liveSimState.x = f.x;
      liveSimState.y = f.y;
      liveSimState.z = f.z;
      liveSimState.yawRad = -f.yawRad;
      liveSimState.pitchRad = f.pitchRad;
      liveSimState.rollRad = -f.rollRad;
      liveSimState.speedKmh = f.vx * 3.6;
      liveSimState.rpm = f.drivetrain.rpm;
      liveSimState.gear = f.drivetrain.gear;
      liveSimState.engineRunning = f.drivetrain.engineRunning;
      liveSimState.stalled = f.drivetrain.stalled;
      liveSimState.surface = surface.type;
      liveSimState.ssf = Number(f.ssf.toFixed(3));
      liveSimState.ltr = f.ltr;
      liveSimState.rearSquatM = Number(f.rearSquatM.toFixed(4));
      liveSimState.leanDeg = 0;
      liveSimState.cossalterShiftDeg = 0;
      liveSimState.kammUsageRatio = f.kammUsageMax;
      liveSimState.inFrictionZone = f.inFrictionZone;
      liveSimState.clutchEngagement = f.clutchEngagement;
      liveSimState.drivelineBindingActive = f.drivelineBindingActive;
      liveSimState.stoppieActive = false;
      liveSimState.lowsideFell = false;
    }
  }
}

export const globalSimController = new LiveSimController(DEFAULT_MISSION_ID);
