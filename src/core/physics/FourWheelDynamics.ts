import type {
  DriveMode4x4,
  SurfaceType,
  TransmissionType,
  VehicleSpec,
  WeatherCondition,
} from '../../types/vehicle';
import { computeLoadedVehicleMetrics } from '../../data/vehicles';
import {
  AIR_DENSITY_KG_M3,
  GRAVITY,
  PHYSICS_DT,
  getSurfaceProperties,
} from './SurfaceMap';
import { evaluateTirePacejka } from './TirePacejka';
import {
  createInitialDrivetrainState,
  stepDrivetrain,
  type DrivetrainState,
} from './DrivetrainEngine';

export interface FourWheelControlInput {
  throttle: number; // [0, 1]
  brake: number; // [0, 1]
  clutchPedal: number; // [0, 1] (1 = pisado)
  steerInput: number; // [-1, 1] (+1 derecha)
  gear: number; // -1 = R, 0 = N, 1..N
  handbrake?: boolean;
  transmission?: TransmissionType;
  driveMode?: DriveMode4x4;
  payloadKg?: number;
  surface?: SurfaceType;
  weather?: WeatherCondition;
  useOptionalV8?: boolean;
}

export interface FourWheelState {
  x: number;
  y: number;
  z: number;
  yawRad: number;
  vx: number; // velocidad longitudinal local (m/s)
  vy: number; // velocidad lateral local (m/s)
  yawRate: number; // rad/s
  rollRad: number;
  rollRate: number;
  pitchRad: number;
  /** Orden: [FL, FR, RL, RR] */
  wheelOmega: [number, number, number, number];
  drivetrain: DrivetrainState;
  distanceTravelledM: number;
  axMs2: number;
  ayMs2: number;
  ltr: number;
  ssf: number;
  cgHeightM: number;
  rearSquatM: number;
  frontNormalLoadN: number;
  rearNormalLoadN: number;
  drivelineBindingActive: boolean;
  bindingDragForceN: number;
  kammUsageMax: number;
  rearSlipAngleDeg: number;
  inFrictionZone: boolean;
  clutchEngagement: number;
  totalGearRatio: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function createInitialFourWheelState(
  spec: VehicleSpec,
  options?: { payloadKg?: number; driveMode?: DriveMode4x4; initialSpeedMs?: number }
): FourWheelState {
  const metrics = computeLoadedVehicleMetrics(spec, {
    payloadKg: options?.payloadKg,
    driveMode: options?.driveMode,
  });
  const speed = options?.initialSpeedMs ?? 0;
  const omega = speed / spec.suspension.wheelRadiusM;
  const weightN = metrics.totalMassKg * GRAVITY;

  return {
    x: 0,
    y: 0,
    z: 0,
    yawRad: 0,
    vx: speed,
    vy: 0,
    yawRate: 0,
    rollRad: 0,
    rollRate: 0,
    pitchRad: -metrics.rearSquatM * 0.25,
    wheelOmega: [omega, omega, omega, omega],
    drivetrain: createInitialDrivetrainState(spec),
    distanceTravelledM: 0,
    axMs2: 0,
    ayMs2: 0,
    ltr: 0,
    ssf: metrics.ssf,
    cgHeightM: metrics.cgHeightM,
    rearSquatM: metrics.rearSquatM,
    frontNormalLoadN: weightN * metrics.frontWeightFraction,
    rearNormalLoadN: weightN * metrics.rearWeightFraction,
    drivelineBindingActive: false,
    bindingDragForceN: 0,
    kammUsageMax: 0,
    rearSlipAngleDeg: 0,
    inFrictionZone: false,
    clutchEngagement: 0,
    totalGearRatio: 0,
  };
}

function stepFourWheelSubstep(
  spec: VehicleSpec,
  state: FourWheelState,
  input: FourWheelControlInput,
  dt: number
): FourWheelState {
  const driveMode = input.driveMode ?? spec.defaultDriveMode;
  const transmission = input.transmission ?? spec.defaultTransmission;
  const surface = getSurfaceProperties(input.surface ?? 'asphalt_dry', input.weather ?? 'dry');
  const metrics = computeLoadedVehicleMetrics(spec, {
    payloadKg: input.payloadKg,
    driveMode,
  });

  const m = metrics.totalMassKg;
  const L = spec.dimensions.wheelbaseM;
  const T = spec.dimensions.trackWidthM;
  const hCg = metrics.cgHeightM;
  const a = metrics.cgFromFrontAxleM; // distancia desde eje delantero al CG
  const b = L - a; // distancia desde eje trasero al CG
  const R = spec.suspension.wheelRadiusM;
  const Iw = spec.suspension.wheelInertiaKgM2;
  const izz = m * (L * L + T * T) * 0.26;
  const iRoll = m * (hCg * hCg + T * T * 0.14);

  const maxSteerRad = (spec.suspension.maxSteerDeg * Math.PI) / 180;
  const steerRad = clamp(input.steerInput, -1, 1) * maxSteerRad;
  const throttle = clamp(input.throttle, 0, 1);
  const brake = clamp(input.brake, 0, 1);

  // Paso de tren motriz y embrague.
  const dtRes = stepDrivetrain(spec, state.drivetrain, {
    throttle,
    clutchPedal: input.clutchPedal,
    brake,
    requestedGear: input.gear,
    transmission,
    driveMode,
    vehicleSpeedMs: state.vx,
    wheelSteerRad: steerRad,
    surfaceMu: surface.muPeak,
    useOptionalV8: input.useOptionalV8,
    dt,
  });

  // Transferencia de carga longitudinal y lateral respecto al paso previo.
  const slopeCos = Math.cos(surface.slopeAngleRad);
  const slopeSin = Math.sin(surface.slopeAngleRad);
  const weightN = m * GRAVITY * slopeCos;

  const deltaFzLong = (m * state.axMs2 * hCg) / L;
  const fzFrontAxle = clamp(weightN * metrics.frontWeightFraction - deltaFzLong, 50, weightN - 50);
  const fzRearAxle = clamp(weightN - fzFrontAxle, 50, weightN - 50);

  const deltaFzLatTotal = (m * state.ayMs2 * hCg) / T;
  const deltaFzLatFront = deltaFzLatTotal * 0.54;
  const deltaFzLatRear = deltaFzLatTotal * 0.46;

  // Convención: aceleración lateral positiva hacia la derecha carga las ruedas izquierdas.
  const fzFL = Math.max(20, fzFrontAxle * 0.5 + deltaFzLatFront);
  const fzFR = Math.max(20, fzFrontAxle * 0.5 - deltaFzLatFront);
  const fzRL = Math.max(20, fzRearAxle * 0.5 + deltaFzLatRear);
  const fzRR = Math.max(20, fzRearAxle * 0.5 - deltaFzLatRear);
  const nomFront = (metrics.baseMassKg * GRAVITY * spec.dimensions.frontWeightFractionEmpty) / 2;
  const nomRear = (metrics.baseMassKg * GRAVITY * (1 - spec.dimensions.frontWeightFractionEmpty)) / 2;

  const ltr = clamp((fzFL + fzRL - (fzFR + fzRR)) / Math.max(1, fzFL + fzFR + fzRL + fzRR), -1, 1);

  // Velocidades locales de cada esquina respecto a la carrocería.
  const halfT = T * 0.5;
  const corners: {
    vxBody: number;
    vyBody: number;
    steer: number;
    fz: number;
    fzNom: number;
    driveTorque: number;
    brakeTorque: number;
  }[] = [
    {
      vxBody: state.vx - state.yawRate * halfT,
      vyBody: state.vy + state.yawRate * a,
      steer: steerRad,
      fz: fzFL,
      fzNom: nomFront,
      driveTorque: dtRes.frontWheelTorqueNm * 0.5,
      brakeTorque: brake * spec.suspension.maxBrakeTorquePerAxleNm * spec.suspension.frontBrakeBias * 0.5,
    },
    {
      vxBody: state.vx + state.yawRate * halfT,
      vyBody: state.vy + state.yawRate * a,
      steer: steerRad,
      fz: fzFR,
      fzNom: nomFront,
      driveTorque: dtRes.frontWheelTorqueNm * 0.5,
      brakeTorque: brake * spec.suspension.maxBrakeTorquePerAxleNm * spec.suspension.frontBrakeBias * 0.5,
    },
    {
      vxBody: state.vx - state.yawRate * halfT,
      vyBody: state.vy - state.yawRate * b,
      steer: 0,
      fz: fzRL,
      fzNom: nomRear,
      driveTorque: dtRes.rearWheelTorqueNm * 0.5,
      brakeTorque:
        (brake * (1 - spec.suspension.frontBrakeBias) + (input.handbrake ? 0.9 : 0)) *
        spec.suspension.maxBrakeTorquePerAxleNm *
        0.5,
    },
    {
      vxBody: state.vx + state.yawRate * halfT,
      vyBody: state.vy - state.yawRate * b,
      steer: 0,
      fz: fzRR,
      fzNom: nomRear,
      driveTorque: dtRes.rearWheelTorqueNm * 0.5,
      brakeTorque:
        (brake * (1 - spec.suspension.frontBrakeBias) + (input.handbrake ? 0.9 : 0)) *
        spec.suspension.maxBrakeTorquePerAxleNm *
        0.5,
    },
  ];

  let totalFx = 0;
  let totalFy = 0;
  let yawTorque = 0;
  let kammUsageMax = 0;
  let rearSlipAngleSum = 0;
  const nextOmega: [number, number, number, number] = [0, 0, 0, 0];

  const wheelPositions: readonly [number, number][] = [
    [a, -halfT],
    [a, halfT],
    [-b, -halfT],
    [-b, halfT],
  ];

  for (let i = 0; i < 4; i += 1) {
    const c = corners[i]!;
    const pos = wheelPositions[i]!;
    const cosS = Math.cos(c.steer);
    const sinS = Math.sin(c.steer);

    // Transformar velocidad al marco local del neumático.
    const vxWheel = c.vxBody * cosS + c.vyBody * sinS;
    const vyWheel = -c.vxBody * sinS + c.vyBody * cosS;

    // Para arranque en rampa o maniobra muy lenta con par motor, estimar omega sin inestabilidad.
    const omegaPrev = state.wheelOmega[i]!;
    const tire = evaluateTirePacejka({
      vx: vxWheel,
      vy: vyWheel,
      wheelOmega: omegaPrev,
      wheelRadiusM: R,
      normalLoadN: c.fz,
      nominalLoadN: c.fzNom,
      surfaceMu: surface.muPeak,
    });

    if (tire.kammUsageRatio > kammUsageMax) {
      kammUsageMax = tire.kammUsageRatio;
    }
    if (i >= 2) {
      rearSlipAngleSum += Math.abs((tire.slipAngleRad * 180) / Math.PI);
    }

    // Ecuación rotacional de la rueda: Iw * dω/dt = T_drive - T_brake*sgn(ω) - Fx*R
    const brakeSign =
      Math.abs(omegaPrev) > 0.05 ? Math.sign(omegaPrev) : Math.sign(c.driveTorque || vxWheel);
    const netWheelTorque = c.driveTorque - c.brakeTorque * brakeSign - tire.fx * R;
    let omegaNext = omegaPrev + (netWheelTorque / Iw) * dt;
    // Evitar reversa artificial inducida únicamente por freno de servicio.
    if (c.brakeTorque > Math.abs(c.driveTorque) * 1.1 && Math.sign(omegaNext) !== Math.sign(omegaPrev) && Math.abs(omegaPrev) < 1.2) {
      omegaNext = 0;
    }
    nextOmega[i] = clamp(omegaNext, -180, 260);

    // Proyectar fuerzas del neumático al marco de la carrocería.
    const fxBody = tire.fx * cosS - tire.fy * sinS;
    const fyBody = tire.fx * sinS + tire.fy * cosS;

    totalFx += fxBody;
    totalFy += fyBody;
    // Momento de guiñada: Mz = x * Fy - y * Fx (con +y hacia derecha).
    yawTorque += pos[0] * fyBody - pos[1] * fxBody;
  }

  // Fuerzas longitudinales externas: gravedad en pendiente, rodadura, aerodinámica y driveline binding.
  const gravityLongForce = -m * GRAVITY * slopeSin;
  const rollingMag = spec.suspension.crr * surface.crrMultiplier * m * GRAVITY * slopeCos;
  const aeroForce = -0.5 * AIR_DENSITY_KG_M3 * spec.suspension.dragCdA * state.vx * Math.abs(state.vx);
  const bindingForce =
    Math.abs(state.vx) > 0.02
      ? -Math.sign(state.vx) * dtRes.bindingDragForceN
      : 0;

  // Dirección suave de rodadura para evitar pegajosidad artificial al iniciar rollback en rampa.
  const netPreRoll = totalFx + gravityLongForce + aeroForce + bindingForce;
  let rollingForce = 0;
  if (Math.abs(state.vx) > 0.005) {
    rollingForce = -Math.sign(state.vx) * rollingMag;
  } else if (Math.abs(netPreRoll) > rollingMag) {
    rollingForce = -Math.sign(netPreRoll) * rollingMag;
  } else {
    rollingForce = -netPreRoll;
  }

  const longitudinalForce = netPreRoll + rollingForce;

  // Inercia rotacional equivalente ligera (~3%) calibrada para rollback exacto en rampa 12%.
  const gammaRot = 1.03;
  const axBody = longitudinalForce / (m * gammaRot);
  const ayBody = totalFy / m;

  // Integración semi-implícita de cuerpo rígido 2D.
  let nextVx = state.vx + (axBody + state.vy * state.yawRate) * dt;
  let nextVy = state.vy + (ayBody - state.vx * state.yawRate) * dt;
  let nextYawRate = state.yawRate + (yawTorque / izz) * dt;

  // Retención limpia con freno cuando velocidad es casi nula.
  if (
    brake > 0.25 &&
    Math.abs(nextVx) < 0.08 &&
    Math.abs(dtRes.frontWheelTorqueNm + dtRes.rearWheelTorqueNm) < 200
  ) {
    nextVx = 0;
    nextVy = 0;
    nextYawRate = 0;
  }

  // Dinámica de balanceo de carrocería (spring-damper).
  const rollTorque = m * ayBody * hCg;
  const rollAccel =
    (rollTorque -
      spec.suspension.rollStiffnessNmPerRad * state.rollRad -
      spec.suspension.rollDampingNmsPerRad * state.rollRate) /
    iRoll;
  const nextRollRate = state.rollRate + rollAccel * dt;
  const nextRollRad = clamp(state.rollRad + nextRollRate * dt, -0.35, 0.35);

  const pitchSquatTarget = -metrics.rearSquatM * 0.25 - clamp(axBody / GRAVITY, -1.2, 1.0) * 0.04;
  const nextPitchRad = state.pitchRad + (pitchSquatTarget - state.pitchRad) * Math.min(1, dt * 8);

  const nextYawRad = state.yawRad + nextYawRate * dt;
  const cosY = Math.cos(nextYawRad);
  const sinY = Math.sin(nextYawRad);
  const nextX = state.x + (nextVx * cosY - nextVy * sinY) * dt;
  const nextZ = state.z + (nextVx * sinY + nextVy * cosY) * dt;
  const ds = Math.hypot(nextX - state.x, nextZ - state.z);
  const nextY = state.y + nextVx * slopeSin * dt;

  return {
    x: nextX,
    y: nextY,
    z: nextZ,
    yawRad: nextYawRad,
    vx: nextVx,
    vy: nextVy,
    yawRate: nextYawRate,
    rollRad: nextRollRad,
    rollRate: nextRollRate,
    pitchRad: nextPitchRad,
    wheelOmega: nextOmega,
    drivetrain: dtRes.nextState,
    distanceTravelledM: state.distanceTravelledM + ds,
    axMs2: axBody,
    ayMs2: ayBody,
    ltr,
    ssf: metrics.ssf,
    cgHeightM: hCg,
    rearSquatM: metrics.rearSquatM,
    frontNormalLoadN: fzFrontAxle,
    rearNormalLoadN: fzRearAxle,
    drivelineBindingActive: dtRes.drivelineBindingActive,
    bindingDragForceN: dtRes.bindingDragForceN,
    kammUsageMax,
    rearSlipAngleDeg: rearSlipAngleSum * 0.5,
    inFrictionZone: dtRes.inFrictionZone,
    clutchEngagement: dtRes.clutchEngagement,
    totalGearRatio: dtRes.totalGearRatio,
  };
}

/**
 * Avanza la física vehicular de 4 ruedas con sub-stepping determinístico a 240 Hz.
 */
export function stepFourWheelDynamics(
  spec: VehicleSpec,
  state: FourWheelState,
  input: FourWheelControlInput,
  dtSeconds: number = PHYSICS_DT
): FourWheelState {
  const clampedDt = Math.max(0, Math.min(0.1, dtSeconds));
  if (clampedDt === 0) return state;

  const steps = Math.max(1, Math.ceil(clampedDt / PHYSICS_DT));
  const subDt = clampedDt / steps;
  let current = state;
  for (let i = 0; i < steps; i += 1) {
    current = stepFourWheelSubstep(spec, current, input, subDt);
  }
  return current;
}
