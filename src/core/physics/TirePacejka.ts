export const LOW_SPEED_THRESHOLD_MS = 3.0;

export interface TirePacejkaInput {
  /** Velocidad longitudinal en el marco de la rueda (m/s). */
  vx: number;
  /** Velocidad lateral en el marco de la rueda (m/s). */
  vy: number;
  /** Velocidad angular de la rueda (rad/s). */
  wheelOmega: number;
  /** Radio efectivo del neumático (m). */
  wheelRadiusM: number;
  /** Carga vertical normal actual (N). */
  normalLoadN: number;
  /** Carga vertical nominal de referencia del neumático (N). */
  nominalLoadN: number;
  /** Coeficiente de fricción pico de la superficie (μ). */
  surfaceMu: number;
  /** Factor de rigidez longitudinal/lateral (opcional). */
  stiffnessScale?: number;
}

export interface TirePacejkaOutput {
  fx: number;
  fy: number;
  slipRatio: number;
  slipAngleRad: number;
  effectiveMu: number;
  maxForceN: number;
  kammUsageRatio: number;
  isSaturated: boolean;
}

const PEAK_SLIP_RATIO = 0.11;
const PEAK_SLIP_ANGLE_RAD = 0.14;
const PACEJKA_B = 1.15;
const PACEJKA_C = 1.55;
const PACEJKA_E = -0.35;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Regularización C1 de baja velocidad para evitar singularidades 1/vx
 * cuando |vx| < v_th (3.0 m/s).
 */
export function regularizeLowSpeed(
  vx: number,
  thresholdMs: number = LOW_SPEED_THRESHOLD_MS
): number {
  const absVx = Math.abs(vx);
  if (absVx >= thresholdMs) return absVx;
  return (vx * vx + thresholdMs * thresholdMs) / (2 * thresholdMs);
}

function magicFormulaNormalized(s: number, B: number, C: number, E: number): number {
  const bs = B * s;
  const raw = Math.sin(C * Math.atan(bs - E * (bs - Math.atan(bs))));
  // Normalizamos contra el pico aproximado (~1.0) y acotamos a [0, 1] para respetar Kamm.
  return clamp(Math.abs(raw), 0, 1);
}

/**
 * Evalúa fuerzas longitudinal y lateral con modelo Pacejka simplificado,
 * sensibilidad a carga vertical, regularización de baja velocidad y círculo de Kamm.
 */
export function evaluateTirePacejka(input: TirePacejkaInput): TirePacejkaOutput {
  const fz = Math.max(0, input.normalLoadN);
  if (fz <= 1e-4 || input.surfaceMu <= 0 || input.wheelRadiusM <= 0) {
    return {
      fx: 0,
      fy: 0,
      slipRatio: 0,
      slipAngleRad: 0,
      effectiveMu: 0,
      maxForceN: 0,
      kammUsageRatio: 0,
      isSaturated: false,
    };
  }

  const fzNom = Math.max(100, input.nominalLoadN);
  const loadRatio = (fz - fzNom) / fzNom;
  // Sensibilidad a carga: neumáticos más cargados pierden ligeramente μ efectivo.
  const loadSensitivity = clamp(1 - 0.08 * loadRatio, 0.78, 1.12);
  const effectiveMu = input.surfaceMu * loadSensitivity;
  const maxForceN = effectiveMu * fz;

  const vEff = regularizeLowSpeed(input.vx, LOW_SPEED_THRESHOLD_MS);
  const wheelSpeed = input.wheelOmega * input.wheelRadiusM;
  const slipRatio = clamp((wheelSpeed - input.vx) / vEff, -1.5, 1.5);

  // Atenuación suave de deriva lateral cerca del reposo total para evitar oscilaciones espurias.
  const speedBlend = clamp(Math.hypot(input.vx, input.vy) / 0.25, 0, 1);
  const slipAngleRad = Math.atan2(input.vy, vEff) * speedBlend;

  const stiffness = input.stiffnessScale ?? 1.0;
  const kappaNorm = slipRatio / PEAK_SLIP_RATIO;
  const alphaNorm = slipAngleRad / PEAK_SLIP_ANGLE_RAD;
  const combinedSlip = Math.hypot(kappaNorm, alphaNorm);

  if (combinedSlip <= 1e-6) {
    return {
      fx: 0,
      fy: 0,
      slipRatio,
      slipAngleRad,
      effectiveMu,
      maxForceN,
      kammUsageRatio: 0,
      isSaturated: false,
    };
  }

  const shapeMag = magicFormulaNormalized(
    combinedSlip * stiffness,
    PACEJKA_B,
    PACEJKA_C,
    PACEJKA_E
  );
  const totalForce = maxForceN * shapeMag;

  const fx = totalForce * (kappaNorm / combinedSlip);
  const fy = -totalForce * (alphaNorm / combinedSlip);

  // Protección numérica estricta del círculo de Kamm.
  const magCheck = Math.hypot(fx, fy);
  const scale = magCheck > maxForceN && magCheck > 0 ? maxForceN / magCheck : 1;
  const finalFx = fx * scale;
  const finalFy = fy * scale;
  const kammUsageRatio = maxForceN > 0 ? Math.min(1, Math.hypot(finalFx, finalFy) / maxForceN) : 0;

  return {
    fx: finalFx,
    fy: finalFy,
    slipRatio,
    slipAngleRad,
    effectiveMu,
    maxForceN,
    kammUsageRatio,
    isSaturated: combinedSlip > 1.0,
  };
}
