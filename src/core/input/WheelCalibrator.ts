export interface PedalAxisMapping {
  readonly axisIndex: number;
  readonly restValue: number;
  readonly pressedValue: number;
  readonly isButton?: boolean;
}

export interface WheelCalibrationProfile {
  readonly profileName: string;
  readonly steerAxisIndex: number;
  readonly steerCenter: number;
  readonly steerDeadzone: number;
  readonly steerInverted: boolean;
  readonly combinedPedals: boolean;
  readonly combinedAxisIndex: number;
  readonly combinedCenter: number;
  readonly throttleDirection: 1 | -1;
  readonly brakeDirection: 1 | -1;
  readonly throttleAxis: PedalAxisMapping;
  readonly brakeAxis: PedalAxisMapping;
  readonly clutchAxis: PedalAxisMapping | null;
  readonly pedalDeadzone: number;
}

export interface CalibratedAxisOutput {
  readonly steer: number; // [-1, 1] (+1 derecha)
  readonly throttle: number; // [0, 1]
  readonly brake: number; // [0, 1]
  readonly clutchPedal: number; // [0, 1]
  readonly activeMagnitude: number;
}

export type WheelCalibrationStep =
  | 'neutral'
  | 'steering_right'
  | 'pedals_throttle_brake'
  | 'clutch_and_verify'
  | 'completed';

export interface WheelWizardState {
  readonly step: WheelCalibrationStep;
  readonly neutralAxes: readonly number[];
  readonly steerAxisIndex: number;
  readonly steerInverted: boolean;
  readonly combinedPedals: boolean;
  readonly combinedAxisIndex: number;
  readonly throttleDirection: 1 | -1;
  readonly brakeDirection: 1 | -1;
  readonly throttleAxis: PedalAxisMapping;
  readonly brakeAxis: PedalAxisMapping;
  readonly clutchAxis: PedalAxisMapping | null;
  readonly profile: WheelCalibrationProfile | null;
  readonly message: string;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Zona muerta simétrica con reescalado continuo a [-1, 1] sin salto discontinuo.
 */
export function applySymmetricDeadzone(
  rawValue: number,
  center = 0,
  deadzone = 0.04,
  inverted = false
): number {
  const dz = clamp(deadzone, 0, 0.45);
  const delta = clamp(rawValue - center, -1, 1);
  const absDelta = Math.abs(delta);
  if (absDelta <= dz) return 0;

  const scaled = (absDelta - dz) / Math.max(0.05, 1 - dz);
  const signed = Math.sign(delta) * clamp(scaled, 0, 1);
  return inverted ? -signed : signed;
}

/**
 * Normaliza cualquier pedal (estándar 0->1, -1->+1 o invertido Logitech +1->-1) a [0, 1].
 */
export function normalizePedalAxis(
  rawValue: number,
  restValue: number,
  pressedValue: number,
  deadzone = 0.03
): number {
  const span = pressedValue - restValue;
  if (Math.abs(span) < 0.05) return 0;

  const rawNorm = clamp((rawValue - restValue) / span, 0, 1);
  const dz = clamp(deadzone, 0, 0.35);
  if (rawNorm <= dz) return 0;
  return clamp((rawNorm - dz) / Math.max(0.05, 1 - dz), 0, 1);
}

export function createDefaultGamepadProfile(): WheelCalibrationProfile {
  return {
    profileName: 'Gamepad Estándar (Xbox / PlayStation)',
    steerAxisIndex: 0,
    steerCenter: 0,
    steerDeadzone: 0.08,
    steerInverted: false,
    combinedPedals: false,
    combinedAxisIndex: 1,
    combinedCenter: 0,
    throttleDirection: -1,
    brakeDirection: 1,
    throttleAxis: { axisIndex: 7, restValue: 0, pressedValue: 1, isButton: true },
    brakeAxis: { axisIndex: 6, restValue: 0, pressedValue: 1, isButton: true },
    clutchAxis: null,
    pedalDeadzone: 0.04,
  };
}

export function createLogitechG29Profile(): WheelCalibrationProfile {
  return {
    profileName: 'Logitech G29 / G920 / G923',
    steerAxisIndex: 0,
    steerCenter: 0,
    steerDeadzone: 0.02,
    steerInverted: false,
    combinedPedals: false,
    combinedAxisIndex: 1,
    combinedCenter: 0,
    throttleDirection: -1,
    brakeDirection: 1,
    // Pedales Logitech reportan +1.0 en reposo y -1.0 pisados a fondo.
    throttleAxis: { axisIndex: 2, restValue: 1, pressedValue: -1, isButton: false },
    brakeAxis: { axisIndex: 5, restValue: 1, pressedValue: -1, isButton: false },
    clutchAxis: { axisIndex: 1, restValue: 1, pressedValue: -1, isButton: false },
    pedalDeadzone: 0.03,
  };
}

export function createThrustmasterProfile(): WheelCalibrationProfile {
  return {
    profileName: 'Thrustmaster T150 / T300 / TMX',
    steerAxisIndex: 0,
    steerCenter: 0,
    steerDeadzone: 0.025,
    steerInverted: false,
    combinedPedals: false,
    combinedAxisIndex: 1,
    combinedCenter: 0,
    throttleDirection: -1,
    brakeDirection: 1,
    throttleAxis: { axisIndex: 1, restValue: 1, pressedValue: -1, isButton: false },
    brakeAxis: { axisIndex: 2, restValue: 1, pressedValue: -1, isButton: false },
    clutchAxis: { axisIndex: 3, restValue: 1, pressedValue: -1, isButton: false },
    pedalDeadzone: 0.03,
  };
}

function readPedalValue(
  axes: readonly number[],
  buttonValues: readonly number[],
  mapping: PedalAxisMapping | null,
  deadzone: number
): number {
  if (!mapping) return 0;
  const raw = mapping.isButton
    ? (buttonValues[mapping.axisIndex] ?? mapping.restValue)
    : (axes[mapping.axisIndex] ?? mapping.restValue);
  return normalizePedalAxis(raw, mapping.restValue, mapping.pressedValue, deadzone);
}

export function evaluateCalibratedGamepad(
  axes: readonly number[],
  buttonValues: readonly number[],
  profile: WheelCalibrationProfile
): CalibratedAxisOutput {
  const rawSteer = axes[profile.steerAxisIndex] ?? profile.steerCenter;
  const steer = applySymmetricDeadzone(
    rawSteer,
    profile.steerCenter,
    profile.steerDeadzone,
    profile.steerInverted
  );

  let throttle = 0;
  let brake = 0;

  if (profile.combinedPedals) {
    const rawCombined = axes[profile.combinedAxisIndex] ?? profile.combinedCenter;
    const signed = applySymmetricDeadzone(
      rawCombined,
      profile.combinedCenter,
      profile.pedalDeadzone,
      false
    );
    if (profile.throttleDirection === 1) {
      throttle = signed > 0 ? signed : 0;
      brake = signed < 0 ? -signed : 0;
    } else {
      throttle = signed < 0 ? -signed : 0;
      brake = signed > 0 ? signed : 0;
    }
  } else {
    throttle = readPedalValue(axes, buttonValues, profile.throttleAxis, profile.pedalDeadzone);
    brake = readPedalValue(axes, buttonValues, profile.brakeAxis, profile.pedalDeadzone);
  }

  const clutchPedal = readPedalValue(axes, buttonValues, profile.clutchAxis, profile.pedalDeadzone);

  return {
    steer,
    throttle,
    brake,
    clutchPedal,
    activeMagnitude: Math.max(Math.abs(steer), throttle, brake, clutchPedal),
  };
}

function findDominantAxisDelta(
  neutralAxes: readonly number[],
  sampleAxes: readonly number[],
  minDelta = 0.25
): { index: number; delta: number; value: number; rest: number } | null {
  let best: { index: number; delta: number; value: number; rest: number } | null = null;
  const count = Math.max(neutralAxes.length, sampleAxes.length);
  for (let i = 0; i < count; i += 1) {
    const rest = neutralAxes[i] ?? 0;
    const value = sampleAxes[i] ?? rest;
    const delta = value - rest;
    if (Math.abs(delta) >= minDelta && (!best || Math.abs(delta) > Math.abs(best.delta))) {
      best = { index: i, delta, value, rest };
    }
  }
  return best;
}

/**
 * Asistente guiado de 4 pasos para calibración de volantes (G29/G920/Thrustmaster) y gamepads:
 * 1) neutral -> 2) steering_right -> 3) pedals_throttle_brake -> 4) clutch_and_verify.
 */
export class WheelCalibratorWizard {
  private state: WheelWizardState;

  constructor() {
    this.state = {
      step: 'neutral',
      neutralAxes: [],
      steerAxisIndex: 0,
      steerInverted: false,
      combinedPedals: false,
      combinedAxisIndex: 1,
      throttleDirection: -1,
      brakeDirection: 1,
      throttleAxis: { axisIndex: 1, restValue: 0, pressedValue: 1 },
      brakeAxis: { axisIndex: 2, restValue: 0, pressedValue: 1 },
      clutchAxis: null,
      profile: null,
      message: 'Paso 1/4: Centra el volante y suelta los pedales para capturar la línea base.',
    };
  }

  public getState(): WheelWizardState {
    return this.state;
  }

  public reset(): void {
    this.state = new WheelCalibratorWizard().getState();
  }

  /** Paso 1: Captura posición neutral de reposo. */
  public captureNeutral(axes: readonly number[]): WheelWizardState {
    this.state = {
      ...this.state,
      step: 'steering_right',
      neutralAxes: [...axes],
      message: 'Paso 2/4: Gira el volante hacia la derecha para detectar eje y polaridad.',
    };
    return this.state;
  }

  /** Paso 2: Detecta eje de dirección y si requiere inversión. */
  public captureSteeringRight(axes: readonly number[]): WheelWizardState {
    const dom = findDominantAxisDelta(this.state.neutralAxes, axes, 0.25);
    const steerAxisIndex = dom?.index ?? 0;
    const steerInverted = dom ? dom.delta < 0 : false;
    this.state = {
      ...this.state,
      step: 'pedals_throttle_brake',
      steerAxisIndex,
      steerInverted,
      message:
        'Paso 3/4: Pisa acelerador a fondo y luego freno a fondo (detecta ejes invertidos o combinados).',
    };
    return this.state;
  }

  /** Paso 3: Detecta mapeo de acelerador/freno (separados, invertidos o combinados). */
  public captureThrottleAndBrake(
    throttleSampleAxes: readonly number[],
    brakeSampleAxes: readonly number[]
  ): WheelWizardState {
    const tDom = findDominantAxisDelta(this.state.neutralAxes, throttleSampleAxes, 0.25);
    const bDom = findDominantAxisDelta(this.state.neutralAxes, brakeSampleAxes, 0.25);

    if (tDom && bDom && tDom.index === bDom.index && Math.sign(tDom.delta) !== Math.sign(bDom.delta)) {
      // Pedales combinados en un solo eje.
      const tDir: 1 | -1 = tDom.delta >= 0 ? 1 : -1;
      const bDir: 1 | -1 = tDir === 1 ? -1 : 1;
      this.state = {
        ...this.state,
        step: 'clutch_and_verify',
        combinedPedals: true,
        combinedAxisIndex: tDom.index,
        throttleDirection: tDir,
        brakeDirection: bDir,
        message: 'Paso 4/4: Pedales combinados detectados. Pisa embrague o finaliza sin embrague.',
      };
      return this.state;
    }

    const throttleAxis: PedalAxisMapping = tDom
      ? { axisIndex: tDom.index, restValue: tDom.rest, pressedValue: tDom.value }
      : this.state.throttleAxis;
    const brakeAxis: PedalAxisMapping = bDom
      ? { axisIndex: bDom.index, restValue: bDom.rest, pressedValue: bDom.value }
      : this.state.brakeAxis;

    this.state = {
      ...this.state,
      step: 'clutch_and_verify',
      combinedPedals: false,
      throttleAxis,
      brakeAxis,
      message: 'Paso 4/4: Pedales independientes detectados. Pisa embrague o finaliza para guardar.',
    };
    return this.state;
  }

  /** Paso 4: Captura embrague opcional y sella el perfil calibrado. */
  public captureClutchAndFinish(
    clutchSampleAxes: readonly number[] | null,
    profileName = 'Volante / Gamepad Calibrado'
  ): WheelCalibrationProfile {
    let clutchAxis: PedalAxisMapping | null = null;
    if (clutchSampleAxes) {
      const cDom = findDominantAxisDelta(this.state.neutralAxes, clutchSampleAxes, 0.25);
      if (cDom) {
        clutchAxis = {
          axisIndex: cDom.index,
          restValue: cDom.rest,
          pressedValue: cDom.value,
        };
      }
    }

    const steerCenter = this.state.neutralAxes[this.state.steerAxisIndex] ?? 0;
    const combinedCenter = this.state.neutralAxes[this.state.combinedAxisIndex] ?? 0;

    const profile: WheelCalibrationProfile = {
      profileName,
      steerAxisIndex: this.state.steerAxisIndex,
      steerCenter,
      steerDeadzone: 0.03,
      steerInverted: this.state.steerInverted,
      combinedPedals: this.state.combinedPedals,
      combinedAxisIndex: this.state.combinedAxisIndex,
      combinedCenter,
      throttleDirection: this.state.throttleDirection,
      brakeDirection: this.state.brakeDirection,
      throttleAxis: this.state.throttleAxis,
      brakeAxis: this.state.brakeAxis,
      clutchAxis,
      pedalDeadzone: 0.03,
    };

    this.state = {
      ...this.state,
      step: 'completed',
      clutchAxis,
      profile,
      message: 'Calibración completada y verificada.',
    };

    return profile;
  }
}
