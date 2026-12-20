import type {
  MotoSteeringMode,
  SurfaceType,
  TransmissionType,
  VehicleSpec,
  WeatherCondition,
} from '../../types/vehicle';
import {
  AIR_DENSITY_KG_M3,
  GRAVITY,
  PHYSICS_DT,
  getSurfaceProperties,
} from './SurfaceMap';
import {
  createInitialDrivetrainState,
  stepDrivetrain,
  type DrivetrainState,
} from './DrivetrainEngine';

export const COUNTERSTEER_THRESHOLD_KMH = 15.0;
const FORK_DIVE_M_PER_G = 0.032;
/** Compuesto radial deportivo de motocicleta permite >1.0 g en asfalto seco ideal. */
const MOTO_DRY_PEAK_MU = 1.08;

export interface MotorcycleControlInput {
  throttle: number; // [0, 1]
  frontBrake: number; // [0, 1]
  rearBrake: number; // [0, 1]
  clutchPedal: number; // [0, 1] (1 = embrague apretado)
  /** +1 gira manillar a derecha (o orden "deseo ir a derecha" en beginner_assist). */
  steerInput: number;
  gear: number; // 0 = N, 1..6
  sideStandDown?: boolean;
  steeringMode?: MotoSteeringMode;
  transmission?: TransmissionType;
  surface?: SurfaceType;
  weather?: WeatherCondition;
}

export interface MotorcycleState {
  x: number;
  y: number;
  z: number;
  yawRad: number;
  speedMs: number;
  yawRate: number;
  idealLeanDeg: number;
  effectiveLeanDeg: number;
  cossalterShiftDeg: number;
  leanRateDegS: number;
  handlebarSteerDeg: number;
  isCountersteerRegime: boolean;
  frontNormalLoadN: number;
  rearNormalLoadN: number;
  frontLoadFraction: number;
  rearLoadFraction: number;
  decelerationG: number;
  stoppieActive: boolean;
  lowsideFell: boolean;
  frontBrakingMarginN: number;
  kammUsageFront: number;
  kammUsageRear: number;
  sideStandCutoffTriggered: boolean;
  drivetrain: DrivetrainState;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Corrección analítica de Cossalter por ancho finito del neumático trasero (150 mm -> r_c = 75 mm):
 * Δφ = arcsin( (r_c / (h_CG - r_c)) * sin(φ_ideal) ).
 */
export function computeCossalterLeanCorrectionDeg(
  idealLeanDeg: number,
  rearTireWidthM: number,
  cgHeightM: number
): { effectiveLeanDeg: number; cossalterShiftDeg: number } {
  const rc = Math.max(0, rearTireWidthM * 0.5);
  const denom = Math.max(0.05, cgHeightM - rc);
  const phiIdealRad = (idealLeanDeg * Math.PI) / 180;
  const sinShift = clamp((rc / denom) * Math.sin(phiIdealRad), -0.98, 0.98);
  const shiftDeg = (Math.asin(sinShift) * 180) / Math.PI;
  return {
    effectiveLeanDeg: idealLeanDeg + shiftDeg,
    cossalterShiftDeg: shiftDeg,
  };
}

/**
 * Calcula transferencia vertical de carga delantera/trasera y activación de stoppie
 * considerando el hundimiento de horquilla bajo frenada.
 */
export function computeMotorcycleBrakingLoadTransfer(
  spec: VehicleSpec,
  decelerationG: number
): {
  frontNormalLoadN: number;
  rearNormalLoadN: number;
  frontLoadFraction: number;
  rearLoadFraction: number;
  stoppieActive: boolean;
  stoppieThresholdG: number;
} {
  const totalMassKg = spec.curbMassKg + spec.riderOrPassengerMassKg;
  const weightN = totalMassKg * GRAVITY;
  const L = spec.dimensions.wheelbaseM;
  const hCg = spec.dimensions.cgHeightEmptyM;
  const a0 = (1 - spec.dimensions.frontWeightFractionEmpty) * L;
  const dG = Math.max(0, decelerationG);

  const stoppieThresholdG = a0 / (hCg + FORK_DIVE_M_PER_G);
  const aEff = a0 - FORK_DIVE_M_PER_G * dG;
  const rearRawN = (weightN * (aEff - dG * hCg)) / L;
  const stoppieActive = rearRawN <= 0 || dG >= stoppieThresholdG;
  const rearNormalLoadN = Math.max(0, rearRawN);
  const frontNormalLoadN = weightN - rearNormalLoadN;

  return {
    frontNormalLoadN,
    rearNormalLoadN,
    frontLoadFraction: frontNormalLoadN / weightN,
    rearLoadFraction: rearNormalLoadN / weightN,
    stoppieActive,
    stoppieThresholdG,
  };
}

export function createInitialMotorcycleState(
  spec: VehicleSpec,
  options?: { initialSpeedMs?: number; initialLeanDeg?: number }
): MotorcycleState {
  const totalMassKg = spec.curbMassKg + spec.riderOrPassengerMassKg;
  const weightN = totalMassKg * GRAVITY;
  const idealLeanDeg = options?.initialLeanDeg ?? 0;
  const cossalter = computeCossalterLeanCorrectionDeg(
    idealLeanDeg,
    spec.dimensions.rearTireWidthM ?? 0.15,
    spec.dimensions.cgHeightEmptyM
  );
  const frontLoadFraction = spec.dimensions.frontWeightFractionEmpty;
  const speedMs = options?.initialSpeedMs ?? 0;

  return {
    x: 0,
    y: 0,
    z: 0,
    yawRad: 0,
    speedMs,
    yawRate: 0,
    idealLeanDeg,
    effectiveLeanDeg: cossalter.effectiveLeanDeg,
    cossalterShiftDeg: cossalter.cossalterShiftDeg,
    leanRateDegS: 0,
    handlebarSteerDeg: 0,
    isCountersteerRegime: speedMs * 3.6 > COUNTERSTEER_THRESHOLD_KMH,
    frontNormalLoadN: weightN * frontLoadFraction,
    rearNormalLoadN: weightN * (1 - frontLoadFraction),
    frontLoadFraction,
    rearLoadFraction: 1 - frontLoadFraction,
    decelerationG: 0,
    stoppieActive: false,
    lowsideFell: false,
    frontBrakingMarginN: weightN * frontLoadFraction * MOTO_DRY_PEAK_MU,
    kammUsageFront: 0,
    kammUsageRear: 0,
    sideStandCutoffTriggered: false,
    drivetrain: createInitialDrivetrainState(spec),
  };
}

function stepMotorcycleSubstep(
  spec: VehicleSpec,
  state: MotorcycleState,
  input: MotorcycleControlInput,
  dt: number
): MotorcycleState {
  const totalMassKg = spec.curbMassKg + spec.riderOrPassengerMassKg;
  const weightN = totalMassKg * GRAVITY;
  const L = spec.dimensions.wheelbaseM;
  const hCg = spec.dimensions.cgHeightEmptyM;
  const R = spec.suspension.wheelRadiusM;
  const rearTireW = spec.dimensions.rearTireWidthM ?? 0.15;

  const surface = getSurfaceProperties(input.surface ?? 'asphalt_dry', input.weather ?? 'dry');
  const peakMu =
    surface.type === 'asphalt_dry' && (input.weather ?? 'dry') === 'dry'
      ? MOTO_DRY_PEAK_MU
      : surface.muPeak;

  const steeringMode = input.steeringMode ?? 'countersteer_real';
  const transmission = input.transmission ?? spec.defaultTransmission;
  const speedKmh = Math.abs(state.speedMs) * 3.6;
  const isCountersteerRegime = speedKmh > COUNTERSTEER_THRESHOLD_KMH;

  // Interruptor de corte por pata lateral (side-stand cut-off).
  const sideStandDown = Boolean(input.sideStandDown);
  const sideStandCutoffTriggered =
    sideStandDown && input.gear !== 0 && Boolean(spec.hasSideStandCutoff);

  const dtRes = stepDrivetrain(spec, state.drivetrain, {
    throttle: clamp(input.throttle, 0, 1),
    clutchPedal: clamp(input.clutchPedal, 0, 1),
    brake: Math.max(clamp(input.frontBrake, 0, 1), clamp(input.rearBrake, 0, 1)),
    requestedGear: input.gear,
    transmission,
    driveMode: 'RWD',
    vehicleSpeedMs: state.speedMs,
    wheelSteerRad: (state.handlebarSteerDeg * Math.PI) / 180,
    surfaceMu: surface.muPeak,
    sideStandDown,
    dt,
  });

  // Dirección directa (<15 km/h) vs contramanillar (>15 km/h).
  const steerCmd = clamp(input.steerInput, -1, 1);
  let targetLeanDeg = state.idealLeanDeg;
  let handlebarSteerDeg = 0;

  if (!isCountersteerRegime) {
    // Régimen de baja velocidad: girar manillar a derecha (+) produce guiñada derecha (+).
    handlebarSteerDeg = steerCmd * 24;
    const directLeanTarget = steerCmd * Math.min(12, speedKmh * 0.65);
    targetLeanDeg = directLeanTarget;
  } else if (steeringMode === 'countersteer_real') {
    // Empujar semimanillar derecho (steerCmd < 0, ángulo negativo) inicia alabeo a la derecha (+).
    handlebarSteerDeg = steerCmd * 4.5;
    targetLeanDeg = clamp(-steerCmd * 38, -44, 44);
  } else {
    // Asistido principiante: orden derecha (+) genera contramanillar interno y alabeo a la derecha (+).
    handlebarSteerDeg = -steerCmd * 2.5;
    targetLeanDeg = clamp(steerCmd * 35, -42, 42);
  }

  const leanStiffness = isCountersteerRegime ? 6.5 : 8.5;
  const nextLeanDeg = clamp(
    state.idealLeanDeg + (targetLeanDeg - state.idealLeanDeg) * Math.min(1, dt * leanStiffness),
    -48,
    48
  );
  const nextLeanRateDegS = (nextLeanDeg - state.idealLeanDeg) / dt;
  const cossalter = computeCossalterLeanCorrectionDeg(nextLeanDeg, rearTireW, hCg);

  // Aceleración lateral necesaria para sostener la inclinación: a_y = g * tan(φ).
  const leanRad = (nextLeanDeg * Math.PI) / 180;
  const lateralAccelMs2 = GRAVITY * Math.tan(leanRad);
  const turnYawRate =
    isCountersteerRegime && Math.abs(state.speedMs) > 0.5
      ? lateralAccelMs2 / state.speedMs
      : (state.speedMs / L) * Math.tan((handlebarSteerDeg * Math.PI) / 180);

  // Transferencia de frenado con iteración única y límite de stoppie (~1.03 g).
  const fBrake = clamp(input.frontBrake, 0, 1);
  const rBrake = clamp(input.rearBrake, 0, 1);
  const prevLoads = computeMotorcycleBrakingLoadTransfer(spec, state.decelerationG);

  const lateralForceFrontN = Math.abs(prevLoads.frontNormalLoadN * Math.tan(leanRad));
  const maxFrontCircleN = prevLoads.frontNormalLoadN * peakMu;
  const frontBrakingMarginN = Math.sqrt(
    Math.max(0, maxFrontCircleN * maxFrontCircleN - lateralForceFrontN * lateralForceFrontN)
  );

  // Fuerza solicitada por frenos independientes delantero (más potente) y trasero.
  const requestedFrontBrakeN = fBrake * weightN * 1.12;
  const requestedRearBrakeN = rBrake * weightN * 0.42;

  const actualFrontBrakeN = Math.min(requestedFrontBrakeN, frontBrakingMarginN);
  const rearLatForceN = Math.abs(prevLoads.rearNormalLoadN * Math.tan(leanRad));
  const maxRearCircleN = prevLoads.rearNormalLoadN * peakMu;
  const rearBrakingMarginN = Math.sqrt(
    Math.max(0, maxRearCircleN * maxRearCircleN - rearLatForceN * rearLatForceN)
  );
  const actualRearBrakeN = Math.min(requestedRearBrakeN, rearBrakingMarginN);

  const kammUsageFront =
    maxFrontCircleN > 1e-3
      ? Math.hypot(requestedFrontBrakeN, lateralForceFrontN) / maxFrontCircleN
      : 0;
  const kammUsageRear =
    maxRearCircleN > 1e-3
      ? Math.hypot(requestedRearBrakeN, rearLatForceN) / maxRearCircleN
      : 0;

  // Caída lowside si supera el círculo de Kamm inclinado al frenar delante.
  const lowsideFell =
    state.lowsideFell ||
    (Math.abs(nextLeanDeg) >= 8 && fBrake > 0.05 && kammUsageFront > 1.02);

  // Tracción y resistencias longitudinales.
  const rawDriveForceN = dtRes.rearWheelTorqueNm / R;
  const maxDriveN = Math.min(rearBrakingMarginN * 1.1, maxRearCircleN);
  const driveForceN = clamp(rawDriveForceN, -maxDriveN, maxDriveN);

  const rollingForceN =
    Math.abs(state.speedMs) > 0.01
      ? -Math.sign(state.speedMs) * spec.suspension.crr * surface.crrMultiplier * weightN
      : 0;
  const aeroForceN =
    -0.5 * AIR_DENSITY_KG_M3 * spec.suspension.dragCdA * state.speedMs * Math.abs(state.speedMs);
  const slopeForceN = -weightN * Math.sin(surface.slopeAngleRad);

  // Límite de stoppie cuando frenada intensa intenta superar 1.03 g.
  const rawBrakeForceN = actualFrontBrakeN + actualRearBrakeN;
  const stoppieCapN =
    weightN *
    computeMotorcycleBrakingLoadTransfer(spec, 0).stoppieThresholdG;
  const appliedBrakeForceN =
    Math.abs(state.speedMs) > 0.02
      ? Math.sign(state.speedMs) * Math.min(rawBrakeForceN, stoppieCapN * 1.04)
      : 0;

  const netLongForceN = driveForceN + rollingForceN + aeroForceN + slopeForceN - appliedBrakeForceN;
  const axMs2 = netLongForceN / totalMassKg;
  const decelG = Math.max(0, -axMs2 / GRAVITY);
  const loads = computeMotorcycleBrakingLoadTransfer(spec, decelG);

  let nextSpeedMs = state.speedMs + axMs2 * dt;
  if (rawBrakeForceN > Math.abs(driveForceN) + 20 && Math.sign(nextSpeedMs) !== Math.sign(state.speedMs) && Math.abs(state.speedMs) < 0.25) {
    nextSpeedMs = 0;
  }

  const nextYawRad = state.yawRad + turnYawRate * dt;
  const nextX = state.x + nextSpeedMs * Math.cos(nextYawRad) * dt;
  const nextZ = state.z + nextSpeedMs * Math.sin(nextYawRad) * dt;
  const nextY = state.y + nextSpeedMs * Math.sin(surface.slopeAngleRad) * dt;

  return {
    x: nextX,
    y: nextY,
    z: nextZ,
    yawRad: nextYawRad,
    speedMs: nextSpeedMs,
    yawRate: turnYawRate,
    idealLeanDeg: nextLeanDeg,
    effectiveLeanDeg: cossalter.effectiveLeanDeg,
    cossalterShiftDeg: cossalter.cossalterShiftDeg,
    leanRateDegS: nextLeanRateDegS,
    handlebarSteerDeg,
    isCountersteerRegime,
    frontNormalLoadN: loads.frontNormalLoadN,
    rearNormalLoadN: loads.rearNormalLoadN,
    frontLoadFraction: loads.frontLoadFraction,
    rearLoadFraction: loads.rearLoadFraction,
    decelerationG: decelG,
    stoppieActive: loads.stoppieActive,
    lowsideFell,
    frontBrakingMarginN,
    kammUsageFront,
    kammUsageRear,
    sideStandCutoffTriggered: state.sideStandCutoffTriggered || sideStandCutoffTriggered,
    drivetrain: dtRes.nextState,
  };
}

/**
 * Avanza la dinámica single-track de motocicleta a 240 Hz determinísticos.
 */
export function stepMotorcycleDynamics(
  spec: VehicleSpec,
  state: MotorcycleState,
  input: MotorcycleControlInput,
  dtSeconds: number = PHYSICS_DT
): MotorcycleState {
  const clampedDt = Math.max(0, Math.min(0.1, dtSeconds));
  if (clampedDt === 0) return state;

  const steps = Math.max(1, Math.ceil(clampedDt / PHYSICS_DT));
  const subDt = clampedDt / steps;
  let current = state;
  for (let i = 0; i < steps; i += 1) {
    current = stepMotorcycleSubstep(spec, current, input, subDt);
  }
  return current;
}
