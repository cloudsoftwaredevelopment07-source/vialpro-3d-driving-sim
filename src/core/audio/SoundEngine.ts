import type { EngineSoundProfile, SurfaceType, WeatherCondition } from '../../types/vehicle';

export interface AudioParamLike {
  value: number;
  setTargetAtTime: (target: number, startTime: number, timeConstant: number) => void;
  setValueAtTime?: (value: number, startTime: number) => void;
  linearRampToValueAtTime?: (value: number, endTime: number) => void;
}

export interface AudioNodeLike {
  connect: (destination: AudioNodeLike) => void;
  disconnect?: () => void;
}

export interface GainNodeLike extends AudioNodeLike {
  gain: AudioParamLike;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  frequency: AudioParamLike;
  start: (when?: number) => void;
  stop: (when?: number) => void;
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  frequency: AudioParamLike;
  Q: AudioParamLike;
}

export interface AudioBufferLike {
  getChannelData: (channel: number) => Float32Array;
}

export interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  start: (when?: number) => void;
  stop: (when?: number) => void;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: AudioContextState | string;
  readonly destination: AudioNodeLike;
  resume?: () => Promise<void>;
  close?: () => Promise<void>;
  createGain: () => GainNodeLike;
  createOscillator: () => OscillatorNodeLike;
  createBiquadFilter: () => BiquadFilterNodeLike;
  createBuffer: (channels: number, length: number, sampleRate: number) => AudioBufferLike;
  createBufferSource: () => AudioBufferSourceNodeLike;
}

export interface SoundTelemetryFrame {
  readonly rpm: number;
  readonly idleRpm: number;
  readonly redlineRpm: number;
  readonly cylinders: number;
  readonly soundProfile: EngineSoundProfile;
  readonly throttle: number;
  readonly engineRunning: boolean;
  readonly stalled: boolean;
  readonly speedMs: number;
  readonly kammUsageRatio: number;
  readonly surfaceType: SurfaceType;
  readonly weather: WeatherCondition;
  readonly turnSignalActive: boolean;
  readonly hornActive: boolean;
}

export interface TurboWhistleState {
  readonly boost: number;
  readonly frequencyHz: number;
  readonly gain: number;
}

export interface TireScreechParams {
  readonly active: boolean;
  readonly gain: number;
  readonly filterHz: number;
}

export interface SoundDebugSnapshot {
  readonly initialized: boolean;
  readonly muted: boolean;
  readonly firingHz: number;
  readonly engineGain: number;
  readonly turboBoost: number;
  readonly turboHz: number;
  readonly rainGain: number;
  readonly tireGain: number;
  readonly hornActive: boolean;
  readonly turnRelayPhase: 'tick' | 'tock' | 'idle';
  readonly stallEvents: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Frecuencia fundamental de encendido (Hz) para motor de combustión interna:
 * f = (RPM * cilindros) / (60 * tiempos / 2) = RPM * cilindros / 120 (4 tiempos).
 */
export function computeCombustionFiringFrequencyHz(
  rpm: number,
  cylinders: number,
  strokes = 4
): number {
  const safeRpm = Math.max(0, rpm);
  const safeCyl = Math.max(1, cylinders);
  const cyclesPerRev = strokes === 2 ? 1 : 0.5;
  return (safeRpm / 60) * safeCyl * cyclesPerRev;
}

export function computeTurboWhistleState(
  prevBoost: number,
  rpm: number,
  redlineRpm: number,
  throttle: number,
  isTurbo: boolean,
  dt: number
): TurboWhistleState {
  if (!isTurbo || rpm <= 0) {
    return { boost: 0, frequencyHz: 1400, gain: 0 };
  }
  const rpmNorm = clamp(rpm / Math.max(1000, redlineRpm), 0, 1.1);
  const targetBoost = clamp((rpmNorm - 0.22) * 1.45 * (0.25 + clamp(throttle, 0, 1) * 0.85), 0, 1);
  const alpha = Math.min(1, Math.max(0, dt) * (targetBoost > prevBoost ? 3.2 : 5.0));
  const boost = clamp(prevBoost + (targetBoost - prevBoost) * alpha, 0, 1);
  return {
    boost,
    frequencyHz: 1400 + boost * 2500,
    gain: boost * 0.08,
  };
}

export function computeTireScreechParams(
  kammUsageRatio: number,
  speedMs: number,
  surfaceType: SurfaceType
): TireScreechParams {
  const speed = Math.abs(speedMs);
  if (surfaceType === 'gravel' && speed > 1.2) {
    const gravelGain = clamp(speed / 20, 0, 1) * 0.14;
    return { active: true, gain: gravelGain, filterHz: 420 };
  }
  if (kammUsageRatio > 0.78 && speed > 1.5) {
    const slipIntensity = clamp((kammUsageRatio - 0.78) / 0.22, 0, 1);
    const speedScale = clamp(speed / 12, 0.25, 1);
    return {
      active: true,
      gain: slipIntensity * speedScale * 0.16,
      filterHz: surfaceType === 'asphalt_wet' ? 1450 : 1950,
    };
  }
  return { active: false, gain: 0, filterHz: 1600 };
}

function defaultAudioContextFactory(): AudioContextLike | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor() as unknown as AudioContextLike;
  } catch {
    return null;
  }
}

/**
 * Motor de audio procedural 100 % offline basado en Web Audio API.
 * Soporta inyección de AudioContextLike para verificación unitaria determinística.
 */
export class SoundEngine {
  private readonly contextFactory: () => AudioContextLike | null;
  private ctx: AudioContextLike | null = null;
  private masterGain: GainNodeLike | null = null;

  private engineOscPrimary: OscillatorNodeLike | null = null;
  private engineOscHarmonic: OscillatorNodeLike | null = null;
  private engineFilter: BiquadFilterNodeLike | null = null;
  private engineGain: GainNodeLike | null = null;

  private turboOsc: OscillatorNodeLike | null = null;
  private turboGain: GainNodeLike | null = null;

  private rainSource: AudioBufferSourceNodeLike | null = null;
  private rainFilter: BiquadFilterNodeLike | null = null;
  private rainGain: GainNodeLike | null = null;

  private tireSource: AudioBufferSourceNodeLike | null = null;
  private tireFilter: BiquadFilterNodeLike | null = null;
  private tireGain: GainNodeLike | null = null;

  private hornOscA: OscillatorNodeLike | null = null;
  private hornOscB: OscillatorNodeLike | null = null;
  private hornGain: GainNodeLike | null = null;

  private initialized = false;
  private muted = false;
  private prevStalled = false;
  private turnRelayTimerS = 0;
  private turnRelayToggle = false;
  private lastSnapshot: SoundDebugSnapshot = {
    initialized: false,
    muted: false,
    firingHz: 0,
    engineGain: 0,
    turboBoost: 0,
    turboHz: 1400,
    rainGain: 0,
    tireGain: 0,
    hornActive: false,
    turnRelayPhase: 'idle',
    stallEvents: 0,
  };

  constructor(contextFactory: () => AudioContextLike | null = defaultAudioContextFactory) {
    this.contextFactory = contextFactory;
  }

  public init(): boolean {
    if (this.initialized) return true;
    const ctx = this.contextFactory();
    if (!ctx) return false;

    this.ctx = ctx;
    const now = ctx.currentTime;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.75;
    this.masterGain.connect(ctx.destination);

    // Cadena de motor (combustión + 2º armónico)
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 360;
    this.engineFilter.Q.value = 1.8;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOscPrimary = ctx.createOscillator();
    this.engineOscPrimary.type = 'sawtooth';
    this.engineOscPrimary.frequency.value = 25;
    this.engineOscPrimary.connect(this.engineFilter);

    this.engineOscHarmonic = ctx.createOscillator();
    this.engineOscHarmonic.type = 'triangle';
    this.engineOscHarmonic.frequency.value = 50;
    this.engineOscHarmonic.connect(this.engineFilter);

    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOscPrimary.start(now);
    this.engineOscHarmonic.start(now);

    // Silbido de turbo
    this.turboOsc = ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 1400;
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0;
    this.turboOsc.connect(this.turboGain);
    this.turboGain.connect(this.masterGain);
    this.turboOsc.start(now);

    // Buffer de ruido determinístico compartido para lluvia y neumáticos
    const sampleCount = Math.max(1024, Math.floor(ctx.sampleRate * 0.5));
    const noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = noiseBuffer.getChannelData(0);
    let seed = 0x12345678;
    for (let i = 0; i < channel.length; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      channel[i] = (seed / 4294967296) * 2 - 1;
    }

    // Capa lluvia
    this.rainFilter = ctx.createBiquadFilter();
    this.rainFilter.type = 'bandpass';
    this.rainFilter.frequency.value = 920;
    this.rainFilter.Q.value = 0.85;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    this.rainSource = ctx.createBufferSource();
    this.rainSource.buffer = noiseBuffer;
    this.rainSource.loop = true;
    this.rainSource.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    this.rainSource.start(now);

    // Capa chirrido Pacejka / grava
    this.tireFilter = ctx.createBiquadFilter();
    this.tireFilter.type = 'bandpass';
    this.tireFilter.frequency.value = 1800;
    this.tireFilter.Q.value = 4.2;
    this.tireGain = ctx.createGain();
    this.tireGain.gain.value = 0;
    this.tireSource = ctx.createBufferSource();
    this.tireSource.buffer = noiseBuffer;
    this.tireSource.loop = true;
    this.tireSource.connect(this.tireFilter);
    this.tireFilter.connect(this.tireGain);
    this.tireGain.connect(this.masterGain);
    this.tireSource.start(now);

    // Claxon bitono (349.23 Hz + 440 Hz)
    this.hornGain = ctx.createGain();
    this.hornGain.gain.value = 0;
    this.hornOscA = ctx.createOscillator();
    this.hornOscA.type = 'sawtooth';
    this.hornOscA.frequency.value = 349.23;
    this.hornOscB = ctx.createOscillator();
    this.hornOscB.type = 'sawtooth';
    this.hornOscB.frequency.value = 440;
    this.hornOscA.connect(this.hornGain);
    this.hornOscB.connect(this.hornGain);
    this.hornGain.connect(this.masterGain);
    this.hornOscA.start(now);
    this.hornOscB.start(now);

    this.initialized = true;
    this.lastSnapshot = { ...this.lastSnapshot, initialized: true };
    return true;
  }

  public async resume(): Promise<void> {
    if (!this.ctx?.resume) return;
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.75, this.ctx.currentTime, 0.03);
    }
    this.lastSnapshot = { ...this.lastSnapshot, muted };
  }

  public triggerTurnPulse(isTick: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = isTick ? 1350 : 980;
    g.gain.value = 0.05;
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    g.gain.setTargetAtTime(0, now + 0.018, 0.008);
    osc.stop(now + 0.045);
  }

  public triggerStall(): void {
    if (this.ctx && this.masterGain && !this.muted) {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = 95;
      osc.frequency.setTargetAtTime(28, now, 0.09);
      g.gain.value = 0.24;
      g.gain.setTargetAtTime(0, now + 0.14, 0.05);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.34);
    }
    this.lastSnapshot = {
      ...this.lastSnapshot,
      stallEvents: this.lastSnapshot.stallEvents + 1,
    };
  }

  public setHornActive(active: boolean, isMotorcycle = false): void {
    if (this.ctx && this.hornGain && this.hornOscA && this.hornOscB) {
      const now = this.ctx.currentTime;
      if (isMotorcycle) {
        this.hornOscA.frequency.setTargetAtTime(420, now, 0.01);
        this.hornOscB.frequency.setTargetAtTime(420, now, 0.01);
      } else {
        this.hornOscA.frequency.setTargetAtTime(349.23, now, 0.01);
        this.hornOscB.frequency.setTargetAtTime(440, now, 0.01);
      }
      this.hornGain.gain.setTargetAtTime(active ? 0.12 : 0, now, 0.015);
    }
    this.lastSnapshot = { ...this.lastSnapshot, hornActive: active };
  }

  public update(frame: SoundTelemetryFrame, dt: number): SoundDebugSnapshot {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    const firingHz =
      frame.engineRunning && !frame.stalled
        ? computeCombustionFiringFrequencyHz(frame.rpm, frame.cylinders, 4)
        : 0;

    const isTurbo =
      frame.soundProfile === 'i4_turbo_diesel' || frame.soundProfile === 'i4_turbo_gas';
    const turbo = computeTurboWhistleState(
      this.lastSnapshot.turboBoost,
      frame.engineRunning && !frame.stalled ? frame.rpm : 0,
      frame.redlineRpm,
      frame.throttle,
      isTurbo,
      safeDt
    );

    const tire = computeTireScreechParams(
      frame.kammUsageRatio,
      frame.speedMs,
      frame.surfaceType
    );

    const engineGainTarget =
      frame.engineRunning && !frame.stalled
        ? 0.08 + clamp(frame.throttle, 0, 1) * 0.14 + (frame.rpm / Math.max(1000, frame.redlineRpm)) * 0.08
        : 0;

    const rainGainTarget = frame.weather === 'rain' ? 0.1 : 0;

    if (frame.stalled && !this.prevStalled) {
      this.triggerStall();
    }
    this.prevStalled = frame.stalled;

    let turnRelayPhase: SoundDebugSnapshot['turnRelayPhase'] = 'idle';
    if (frame.turnSignalActive) {
      this.turnRelayTimerS += safeDt;
      if (this.turnRelayTimerS >= 0.333) {
        this.turnRelayTimerS %= 0.333;
        this.turnRelayToggle = !this.turnRelayToggle;
        this.triggerTurnPulse(this.turnRelayToggle);
      }
      turnRelayPhase = this.turnRelayToggle ? 'tick' : 'tock';
    } else {
      this.turnRelayTimerS = 0.333;
    }

    if (this.ctx && this.initialized) {
      const now = this.ctx.currentTime;
      const harmonicMult = frame.soundProfile === 'i4_turbo_diesel' ? 1.5 : 2.0;
      const filterCutoff =
        frame.soundProfile === 'single_moto'
          ? 520 + frame.throttle * 780
          : frame.soundProfile === 'i4_turbo_diesel'
            ? 240 + frame.throttle * 420
            : 320 + frame.throttle * 650;

      this.engineOscPrimary?.frequency.setTargetAtTime(Math.max(8, firingHz), now, 0.03);
      this.engineOscHarmonic?.frequency.setTargetAtTime(Math.max(16, firingHz * harmonicMult), now, 0.03);
      this.engineFilter?.frequency.setTargetAtTime(filterCutoff, now, 0.04);
      this.engineGain?.gain.setTargetAtTime(engineGainTarget, now, 0.04);

      this.turboOsc?.frequency.setTargetAtTime(turbo.frequencyHz, now, 0.05);
      this.turboGain?.gain.setTargetAtTime(turbo.gain, now, 0.05);

      this.rainGain?.gain.setTargetAtTime(rainGainTarget, now, 0.12);
      this.tireFilter?.frequency.setTargetAtTime(tire.filterHz, now, 0.04);
      this.tireGain?.gain.setTargetAtTime(tire.gain, now, 0.04);

      this.setHornActive(frame.hornActive, frame.soundProfile === 'single_moto');
    }

    this.lastSnapshot = {
      initialized: this.initialized,
      muted: this.muted,
      firingHz,
      engineGain: engineGainTarget,
      turboBoost: turbo.boost,
      turboHz: turbo.frequencyHz,
      rainGain: rainGainTarget,
      tireGain: tire.gain,
      hornActive: frame.hornActive,
      turnRelayPhase,
      stallEvents: this.lastSnapshot.stallEvents,
    };

    return this.lastSnapshot;
  }

  public getDebugSnapshot(): SoundDebugSnapshot {
    return this.lastSnapshot;
  }

  public dispose(): void {
    try {
      this.engineOscPrimary?.stop();
      this.engineOscHarmonic?.stop();
      this.turboOsc?.stop();
      this.rainSource?.stop();
      this.tireSource?.stop();
      this.hornOscA?.stop();
      this.hornOscB?.stop();
      void this.ctx?.close?.();
    } catch {
      // Ignorar si algún nodo ya fue detenido por el navegador.
    }
    this.initialized = false;
    this.ctx = null;
  }
}
