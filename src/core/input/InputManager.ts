import {
  createDefaultGamepadProfile,
  evaluateCalibratedGamepad,
  type WheelCalibrationProfile,
} from './WheelCalibrator';

export type InputSource = 'keyboard' | 'gamepad';

export interface GamepadSnapshot {
  readonly axes: readonly number[];
  readonly buttons: readonly number[];
}

export interface DrivingInputFrame {
  readonly source: InputSource;
  readonly steer: number; // [-1, 1] (+1 derecha)
  readonly throttle: number; // [0, 1]
  readonly brake: number; // [0, 1] (servicio / delantero moto)
  readonly rearBrake: number; // [0, 1] (trasero moto independiente)
  readonly clutchPedal: number; // [0, 1] (1 = embrague pisado)
  readonly handbrake: boolean;
  readonly hornActive: boolean;
  readonly shiftUpPressed: boolean;
  readonly shiftDownPressed: boolean;
  readonly toggleLeftSignal: boolean;
  readonly toggleRightSignal: boolean;
  readonly toggleHazards: boolean;
  readonly toggleHeadlights: boolean;
  readonly cycleDriveMode: boolean;
  readonly toggleSideStand: boolean;
  readonly cycleCamera: boolean;
  readonly scanMirrorLeft: boolean;
  readonly scanMirrorRight: boolean;
  readonly restartEnginePressed: boolean;
  readonly resetMissionPressed: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function approach(current: number, target: number, rate: number, dt: number): number {
  const step = rate * dt;
  if (current < target) return Math.min(target, current + step);
  if (current > target) return Math.max(target, current - step);
  return target;
}

/**
 * Gestor híbrido puro (teclado progresivo + Web Gamepad API / volante calibrado).
 * Independiente de React y seguro para pruebas en Node/jsdom.
 */
export class InputManager {
  private pressedKeys = new Set<string>();
  private queuedEdges = new Set<string>();
  private activeSource: InputSource = 'keyboard';
  private profile: WheelCalibrationProfile;

  private kbSteer = 0;
  private kbThrottle = 0;
  private kbBrake = 0;
  private kbRearBrake = 0;
  private kbClutch = 0;

  constructor(profile: WheelCalibrationProfile = createDefaultGamepadProfile()) {
    this.profile = profile;
  }

  public setCalibrationProfile(profile: WheelCalibrationProfile): void {
    this.profile = profile;
  }

  public getCalibrationProfile(): WheelCalibrationProfile {
    return this.profile;
  }

  public getActiveSource(): InputSource {
    return this.activeSource;
  }

  public setKeyDown(code: string): void {
    if (!this.pressedKeys.has(code)) {
      this.queuedEdges.add(code);
    }
    this.pressedKeys.add(code);
    this.activeSource = 'keyboard';
  }

  public setKeyUp(code: string): void {
    this.pressedKeys.delete(code);
  }

  public clearKeys(): void {
    this.pressedKeys.clear();
    this.queuedEdges.clear();
  }

  private consumeEdge(code: string): boolean {
    if (this.queuedEdges.has(code)) {
      this.queuedEdges.delete(code);
      return true;
    }
    return false;
  }

  private isDown(...codes: string[]): boolean {
    return codes.some((c) => this.pressedKeys.has(c));
  }

  private readBrowserGamepad(): GamepadSnapshot | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return null;
    }
    const pads = navigator.getGamepads();
    for (const pad of pads) {
      if (pad && pad.connected) {
        return {
          axes: Array.from(pad.axes),
          buttons: pad.buttons.map((b) => b.value),
        };
      }
    }
    return null;
  }

  public step(dt: number, injectedGamepad?: GamepadSnapshot | null): DrivingInputFrame {
    const safeDt = Math.max(0, Math.min(0.1, dt));

    // Teclado progresivo
    const targetSteer =
      (this.isDown('KeyD', 'ArrowRight') ? 1 : 0) - (this.isDown('KeyA', 'ArrowLeft') ? 1 : 0);
    const steerRate = targetSteer === 0 ? 4.8 : 3.2;
    this.kbSteer = approach(this.kbSteer, targetSteer, steerRate, safeDt);

    const targetThrottle = this.isDown('KeyW', 'ArrowUp') ? 1 : 0;
    this.kbThrottle = approach(this.kbThrottle, targetThrottle, 4.0, safeDt);

    const targetBrake = this.isDown('KeyS', 'ArrowDown') ? 1 : 0;
    this.kbBrake = approach(this.kbBrake, targetBrake, 5.2, safeDt);

    const targetRearBrake = this.isDown('ShiftRight', 'KeyB') ? 1 : 0;
    this.kbRearBrake = approach(this.kbRearBrake, targetRearBrake, 5.0, safeDt);

    const targetClutch = this.isDown('KeyC', 'ShiftLeft') ? 1 : 0;
    this.kbClutch = approach(this.kbClutch, targetClutch, 4.5, safeDt);

    let steer = clamp(this.kbSteer, -1, 1);
    let throttle = clamp(this.kbThrottle, 0, 1);
    let brake = clamp(this.kbBrake, 0, 1);
    const rearBrake = clamp(this.kbRearBrake, 0, 1);
    let clutchPedal = clamp(this.kbClutch, 0, 1);

    // Gamepad / volante calibrado
    const gamepad = injectedGamepad !== undefined ? injectedGamepad : this.readBrowserGamepad();
    if (gamepad) {
      const calibrated = evaluateCalibratedGamepad(gamepad.axes, gamepad.buttons, this.profile);
      if (calibrated.activeMagnitude > 0.02) {
        this.activeSource = 'gamepad';
      }
      if (this.activeSource === 'gamepad') {
        steer = calibrated.steer;
        throttle = calibrated.throttle;
        brake = calibrated.brake;
        if (this.profile.clutchAxis) {
          clutchPedal = calibrated.clutchPedal;
        }
      }
    }

    return {
      source: this.activeSource,
      steer,
      throttle,
      brake,
      rearBrake,
      clutchPedal,
      handbrake: this.isDown('Space'),
      hornActive: this.isDown('KeyK'),
      shiftUpPressed: this.consumeEdge('KeyE'),
      shiftDownPressed: this.consumeEdge('KeyQ'),
      toggleLeftSignal: this.consumeEdge('KeyZ'),
      toggleRightSignal: this.consumeEdge('KeyX'),
      toggleHazards: this.consumeEdge('KeyH'),
      toggleHeadlights: this.consumeEdge('KeyL'),
      cycleDriveMode: this.consumeEdge('KeyM'),
      toggleSideStand: this.consumeEdge('KeyJ'),
      cycleCamera: this.consumeEdge('KeyV'),
      scanMirrorLeft: this.consumeEdge('Digit1'),
      scanMirrorRight: this.consumeEdge('Digit2'),
      restartEnginePressed: this.consumeEdge('KeyI'),
      resetMissionPressed: this.consumeEdge('KeyR'),
    };
  }
}
