import type { DriveMode4x4, TransmissionType, VehicleSpec } from '../../types/vehicle';

/** Pedal totalmente pisado = 1.0; totalmente suelto = 0.0. */
export const CLUTCH_FRICTION_ZONE_START = 0.65;
export const CLUTCH_FRICTION_ZONE_FULL = 0.28;

export interface ClutchEngagementResult {
  /** 0 = desacople total, 1 = acople sólido completo. */
  readonly engagement: number;
  readonly inFrictionZone: boolean;
}

export interface DrivetrainState {
  rpm: number;
  gear: number; // -1 = reversa, 0 = neutro, 1..N = marchas adelante
  engineRunning: boolean;
  stalled: boolean;
  shiftCooldownS: number;
  autoCvtRatio: number;
}

export interface DrivetrainInput {
  throttle: number; // [0, 1]
  clutchPedal: number; // [0, 1] (1 = pisado/desacoplado, 0 = suelto/acoplado)
  brake: number; // [0, 1]
  requestedGear: number;
  transmission: TransmissionType;
  driveMode: DriveMode4x4;
  vehicleSpeedMs: number;
  wheelSteerRad: number;
  surfaceMu: number;
  useOptionalV8?: boolean;
  sideStandDown?: boolean;
  dt: number;
}

export interface DrivetrainStepResult {
  nextState: DrivetrainState;
  engineTorqueNm: number;
  frontWheelTorqueNm: number;
  rearWheelTorqueNm: number;
  totalGearRatio: number;
  clutchEngagement: number;
  inFrictionZone: boolean;
  drivelineBindingActive: boolean;
  bindingDragForceN: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function createInitialDrivetrainState(spec: VehicleSpec): DrivetrainState {
  return {
    rpm: spec.idleRpm,
    gear: 0,
    engineRunning: true,
    stalled: false,
    shiftCooldownS: 0,
    autoCvtRatio: spec.gearRatios[0] ?? 3.2,
  };
}

export function computeClutchEngagement(clutchPedal: number): ClutchEngagementResult {
  const p = clamp(clutchPedal, 0, 1);
  if (p >= CLUTCH_FRICTION_ZONE_START) {
    return { engagement: 0, inFrictionZone: false };
  }
  if (p <= CLUTCH_FRICTION_ZONE_FULL) {
    return { engagement: 1, inFrictionZone: false };
  }
  const normalized =
    (CLUTCH_FRICTION_ZONE_START - p) / (CLUTCH_FRICTION_ZONE_START - CLUTCH_FRICTION_ZONE_FULL);
  return {
    engagement: Math.pow(clamp(normalized, 0, 1), 1.2),
    inFrictionZone: true,
  };
}

export function getActiveGearRatios(
  spec: VehicleSpec,
  transmission: TransmissionType
): readonly number[] {
  if (
    transmission === '6MT' &&
    spec.alternateManualRatios &&
    spec.alternateManualRatios.length > 0
  ) {
    return spec.alternateManualRatios;
  }
  return spec.gearRatios;
}

export function sampleEngineTorqueNm(
  spec: VehicleSpec,
  rpm: number,
  throttle: number,
  useOptionalV8 = false
): number {
  const curve =
    useOptionalV8 && spec.optionalV8Profile ? spec.optionalV8Profile.torqueCurve : spec.torqueCurve;
  const redline =
    useOptionalV8 && spec.optionalV8Profile ? spec.optionalV8Profile.redlineRpm : spec.redlineRpm;
  const t = clamp(throttle, 0, 1);
  const clampedRpm = Math.max(0, rpm);

  if (clampedRpm > redline + 150) {
    return -18;
  }

  let baseTorque = curve[0]?.torqueNm ?? spec.torqueNm * 0.5;
  if (clampedRpm >= (curve[curve.length - 1]?.rpm ?? redline)) {
    baseTorque = curve[curve.length - 1]?.torqueNm ?? spec.torqueNm * 0.6;
  } else {
    for (let i = 0; i < curve.length - 1; i += 1) {
      const a = curve[i];
      const b = curve[i + 1];
      if (!a || !b) continue;
      if (clampedRpm >= a.rpm && clampedRpm <= b.rpm) {
        const span = Math.max(1, b.rpm - a.rpm);
        const alpha = (clampedRpm - a.rpm) / span;
        baseTorque = a.torqueNm + (b.torqueNm - a.torqueNm) * alpha;
        break;
      }
    }
  }

  // Freno motor cuando el acelerador está cerrado por encima del ralentí.
  const engineBrakingNm =
    clampedRpm > spec.idleRpm
      ? -Math.min(48, (clampedRpm - spec.idleRpm) * 0.009)
      : 0;

  // Regulador suave de ralentí cuando el motor está girando cerca de idleRpm.
  const idleAssistNm =
    clampedRpm < spec.idleRpm && clampedRpm >= spec.stallRpm * 0.92
      ? (spec.idleRpm - clampedRpm) * 0.14
      : 0;

  // Corte progresivo cerca de la línea roja.
  const limiterScale =
    clampedRpm > redline - 180
      ? clamp((redline + 60 - clampedRpm) / 240, 0, 1)
      : 1;

  const positiveTorque = (baseTorque * t + idleAssistNm) * limiterScale;
  return positiveTorque + engineBrakingNm * (1 - t);
}

function getTorqueSplit(driveMode: DriveMode4x4): { front: number; rear: number } {
  switch (driveMode) {
    case 'FWD':
      return { front: 1.0, rear: 0.0 };
    case 'AWD':
      return { front: 0.55, rear: 0.45 };
    case '4H':
    case '4L':
      return { front: 0.5, rear: 0.5 };
    case '2H':
    case 'RWD':
    default:
      return { front: 0.0, rear: 1.0 };
  }
}

export function isManualTransmission(transmission: TransmissionType): boolean {
  return transmission === '6MT' || transmission === '6MT_SEQ';
}

export function stepDrivetrain(
  spec: VehicleSpec,
  state: DrivetrainState,
  input: DrivetrainInput
): DrivetrainStepResult {
  const dt = Math.max(1 / 1000, Math.min(0.05, input.dt));
  const manual = isManualTransmission(input.transmission);
  const ratios = getActiveGearRatios(spec, input.transmission);
  const primary = spec.primaryReduction ?? 1.0;
  const lowRange =
    input.driveMode === '4L' && spec.lowRangeRatio ? spec.lowRangeRatio : 1.0;

  let gear = state.gear;
  let engineRunning = state.engineRunning;
  let stalled = state.stalled;
  let rpm = state.rpm;
  let shiftCooldownS = Math.max(0, state.shiftCooldownS - dt);
  let autoCvtRatio = state.autoCvtRatio;

  // Corte de seguridad por pata lateral en motocicleta.
  if (spec.hasSideStandCutoff && input.sideStandDown && input.requestedGear !== 0) {
    gear = input.requestedGear;
    engineRunning = false;
    stalled = true;
    rpm = 0;
  } else if (manual) {
    gear = clamp(Math.round(input.requestedGear), -1, ratios.length);
  } else if (input.requestedGear === -1 || input.requestedGear === 0) {
    gear = input.requestedGear;
  } else if (input.transmission === 'CVT' || input.transmission === 'AUTO_SCOOTER') {
    gear = 1;
    const minRatio = ratios[ratios.length - 1] ?? 0.65;
    const maxRatio = ratios[0] ?? 3.5;
    const speedRatio = clamp(Math.abs(input.vehicleSpeedMs) / 28, 0, 1);
    const targetCvt = maxRatio + (minRatio - maxRatio) * speedRatio;
    autoCvtRatio += (targetCvt - autoCvtRatio) * Math.min(1, dt * 6);
  } else {
    // Cambios automáticos 6AT / 8AT.
    if (gear <= 0) gear = 1;
    if (shiftCooldownS <= 0) {
      const redline =
        input.useOptionalV8 && spec.optionalV8Profile
          ? spec.optionalV8Profile.redlineRpm
          : spec.redlineRpm;
      const upshiftRpm = input.throttle > 0.75 ? redline * 0.86 : spec.idleRpm + (redline - spec.idleRpm) * 0.48;
      const downshiftRpm = spec.idleRpm + (redline - spec.idleRpm) * 0.22;
      if (rpm > upshiftRpm && gear < ratios.length) {
        gear += 1;
        shiftCooldownS = 0.35;
      } else if (rpm < downshiftRpm && gear > 1 && Math.abs(input.vehicleSpeedMs) > 2.5) {
        gear -= 1;
        shiftCooldownS = 0.35;
      }
    }
  }

  let selectedGearRatio = 0;
  if (gear === -1) {
    selectedGearRatio = -spec.reverseRatio;
  } else if (gear > 0) {
    if (input.transmission === 'CVT' || input.transmission === 'AUTO_SCOOTER') {
      selectedGearRatio = autoCvtRatio;
    } else {
      selectedGearRatio = ratios[gear - 1] ?? ratios[0] ?? 1.0;
    }
  }

  const totalGearRatio = selectedGearRatio * primary * spec.finalDriveRatio * lowRange;
  const wheelRadius = Math.max(0.1, spec.suspension.wheelRadiusM);
  const wheelOmegaFromSpeed = input.vehicleSpeedMs / wheelRadius;
  const coupledEngineRpm = Math.abs(wheelOmegaFromSpeed * totalGearRatio) * (60 / (2 * Math.PI));

  const clutchInfo = manual
    ? computeClutchEngagement(input.clutchPedal)
    : { engagement: gear === 0 ? 0 : 1, inFrictionZone: false };

  let engineTorqueNm = 0;
  let drivelineTorqueNm = 0;

  if (!engineRunning || stalled) {
    rpm = Math.max(0, rpm - dt * 1800);
    if (rpm < 20) rpm = 0;
  } else if (gear === 0 || clutchInfo.engagement === 0) {
    // Motor libre en punto muerto o embrague pisado.
    const freeTorque = sampleEngineTorqueNm(spec, rpm, input.throttle, input.useOptionalV8);
    const revTarget = spec.idleRpm + (spec.redlineRpm - spec.idleRpm) * clamp(input.throttle, 0, 1);
    const freeRate = freeTorque >= 0 ? 3.8 : 2.8;
    rpm = clamp(rpm + (revTarget - rpm) * Math.min(1, dt * freeRate), spec.idleRpm * 0.95, spec.redlineRpm);
    engineTorqueNm = Math.max(0, freeTorque);
    drivelineTorqueNm = 0;
  } else if (manual) {
    // Acople manual real con modelo de deslizamiento en zona de fricción y calado por baja RPM.
    const loadDragFactor = clutchInfo.engagement * (1 + input.brake * 1.4);
    const slippedTargetRpm =
      spec.idleRpm + input.throttle * (spec.redlineRpm - spec.idleRpm) * 0.55;
    const stallTargetRpm =
      coupledEngineRpm * clutchInfo.engagement +
      slippedTargetRpm * (1 - clutchInfo.engagement);
    const rpmPullRate = 4.2 + clutchInfo.engagement * 14.0;
    rpm += (stallTargetRpm - rpm) * Math.min(1, dt * rpmPullRate);

    // Resistencia de calado si el conductor suelta el embrague bruscamente sin acelerador.
    if (input.throttle < 0.08 && clutchInfo.engagement > 0.72 && coupledEngineRpm < spec.stallRpm) {
      rpm -= (spec.stallRpm - coupledEngineRpm) * loadDragFactor * dt * 8.5;
    }

    if (rpm < spec.stallRpm) {
      stalled = true;
      engineRunning = false;
      rpm = 0;
      engineTorqueNm = 0;
      drivelineTorqueNm = 0;
    } else {
      rpm = clamp(rpm, spec.stallRpm, spec.redlineRpm + 120);
      engineTorqueNm = sampleEngineTorqueNm(spec, rpm, input.throttle, input.useOptionalV8);
      // En zona de fricción la transferencia de par es suave y permite retener en rampa.
      const slipBoost =
        clutchInfo.inFrictionZone && input.throttle > 0.05 ? 1.15 : 1.0;
      drivelineTorqueNm = engineTorqueNm * totalGearRatio * clutchInfo.engagement * slipBoost;
    }
  } else {
    // Automática / CVT con convertidor de par (nunca cala).
    const stallSpeedRpm = Math.max(spec.idleRpm + 200, Math.min(2400, spec.redlineRpm * 0.36));
    const tcTargetRpm = Math.max(
      spec.idleRpm,
      coupledEngineRpm,
      input.throttle > 0.02 ? spec.idleRpm + input.throttle * (stallSpeedRpm - spec.idleRpm) : spec.idleRpm
    );
    rpm += (tcTargetRpm - rpm) * Math.min(1, dt * 8.5);
    rpm = clamp(rpm, spec.idleRpm, spec.redlineRpm + 80);

    const speedRatio = rpm > 1 ? clamp(coupledEngineRpm / rpm, 0, 1) : 1;
    // Multiplicación hidráulica del convertidor en salida desde parado.
    const tcMultiplication =
      input.transmission === '6AT' || input.transmission === '8AT'
        ? 1 + (1 - speedRatio) * 0.95
        : 1.0;

    engineTorqueNm = sampleEngineTorqueNm(spec, rpm, input.throttle, input.useOptionalV8);
    // Creep suave de transmisión automática sin freno.
    const creepTorqueNm =
      input.throttle < 0.02 && Math.abs(input.vehicleSpeedMs) < 1.8 && input.brake < 0.1
        ? 22
        : 0;
    drivelineTorqueNm = (engineTorqueNm + creepTorqueNm) * totalGearRatio * tcMultiplication;
  }

  // Driveline binding en 4H / 4L sobre pavimento seco con dirección cerrada.
  const isLocked4x4 = input.driveMode === '4H' || input.driveMode === '4L';
  const drivelineBindingActive =
    isLocked4x4 && input.surfaceMu >= 0.75 && Math.abs(input.wheelSteerRad) >= 0.18;
  const bindingDragForceN = drivelineBindingActive
    ? spec.curbMassKg *
      2.6 *
      Math.min(1, (Math.abs(input.wheelSteerRad) - 0.12) / 0.35) *
      Math.min(1, Math.abs(input.vehicleSpeedMs) / 1.5 + 0.15) *
      (input.driveMode === '4L' ? 1.25 : 1.0)
    : 0;

  const split = getTorqueSplit(input.driveMode);
  const efficiency = 0.88;
  const usableTorque = drivelineTorqueNm * efficiency;

  return {
    nextState: {
      rpm,
      gear,
      engineRunning,
      stalled,
      shiftCooldownS,
      autoCvtRatio,
    },
    engineTorqueNm,
    frontWheelTorqueNm: usableTorque * split.front,
    rearWheelTorqueNm: usableTorque * split.rear,
    totalGearRatio,
    clutchEngagement: clutchInfo.engagement,
    inFrictionZone: clutchInfo.inFrictionZone,
    drivelineBindingActive,
    bindingDragForceN,
  };
}
