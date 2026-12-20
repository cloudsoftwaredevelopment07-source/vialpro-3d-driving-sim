import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  computeSobelNormalMapOpenGL,
  createProceduralPbrSet,
  decodeNormalRgb,
  type PbrMaterialPreset,
} from '../core/graphics/ProceduralPBR';
import {
  SoundEngine,
  computeCombustionFiringFrequencyHz,
  computeTireScreechParams,
  computeTurboWhistleState,
  type AudioContextLike,
  type AudioParamLike,
} from '../core/audio/SoundEngine';
import {
  InputManager,
  WheelCalibratorWizard,
  applySymmetricDeadzone,
  createLogitechG29Profile,
  evaluateCalibratedGamepad,
  normalizePedalAxis,
} from '../core/input';

function createMockAudioContext(): {
  ctx: AudioContextLike;
  setTargetCalls: Array<{ target: number; startTime: number }>;
  oscStarts: number;
  oscStops: number;
} {
  const setTargetCalls: Array<{ target: number; startTime: number }> = [];
  let oscStarts = 0;
  let oscStops = 0;

  const makeParam = (initial = 0): AudioParamLike => ({
    value: initial,
    setTargetAtTime: (target: number, startTime: number) => {
      setTargetCalls.push({ target, startTime });
    },
  });

  const ctx: AudioContextLike = {
    currentTime: 0,
    sampleRate: 44100,
    state: 'running',
    destination: { connect: vi.fn() },
    resume: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
    createGain: () => ({ gain: makeParam(0), connect: vi.fn() }),
    createOscillator: () => ({
      type: 'sine',
      frequency: makeParam(440),
      connect: vi.fn(),
      start: () => {
        oscStarts += 1;
      },
      stop: () => {
        oscStops += 1;
      },
    }),
    createBiquadFilter: () => ({
      type: 'lowpass',
      frequency: makeParam(1000),
      Q: makeParam(1),
      connect: vi.fn(),
    }),
    createBuffer: (_channels, length) => {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
    createBufferSource: () => ({
      buffer: null,
      loop: false,
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }),
  };

  return {
    ctx,
    setTargetCalls,
    get oscStarts() {
      return oscStarts;
    },
    get oscStops() {
      return oscStops;
    },
  };
}

describe('M3 — Pipeline PBR Sobel +Y, Audio Procedural y Controles Híbridos', () => {
  it('1. Normales Sobel OpenGL +Y: plano neutro, orientación ±Y/±X y módulo unitario', () => {
    // Plano completamente horizontal -> (128, 128, 255)
    const flat = new Float32Array(8 * 8).fill(0.5);
    const flatNormal = computeSobelNormalMapOpenGL(flat, 8, 8, 2.5);
    const centerFlatIdx = (4 * 8 + 4) * 4;
    expect(flatNormal[centerFlatIdx]).toBe(128);
    expect(flatNormal[centerFlatIdx + 1]).toBe(128);
    expect(flatNormal[centerFlatIdx + 2]).toBe(255);

    // Pirámide suave centrada en (4,4) dentro de 9x9
    const w = 9;
    const h = 9;
    const heights = new Float32Array(w * h);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const dist = Math.hypot(x - 4, y - 4);
        heights[y * w + x] = Math.max(0, 1 - dist / 4);
      }
    }

    const normalBytes = computeSobelNormalMapOpenGL(heights, w, h, 3.0);

    // Ladera superior (y=6, x=4): al subir en +Y la altura baja -> normal apunta a +Y (G > 128)
    const topIdx = (6 * w + 4) * 4;
    const topN = decodeNormalRgb(
      normalBytes[topIdx] ?? 0,
      normalBytes[topIdx + 1] ?? 0,
      normalBytes[topIdx + 2] ?? 0
    );
    expect(normalBytes[topIdx + 1]).toBeGreaterThan(128);
    expect(topN.ny).toBeGreaterThan(0.2);
    expect(topN.length).toBeCloseTo(1.0, 1);

    // Ladera inferior (y=2, x=4): al subir en +Y la altura sube -> normal apunta a -Y (G < 128)
    const botIdx = (2 * w + 4) * 4;
    const botN = decodeNormalRgb(
      normalBytes[botIdx] ?? 0,
      normalBytes[botIdx + 1] ?? 0,
      normalBytes[botIdx + 2] ?? 0
    );
    expect(normalBytes[botIdx + 1]).toBeLessThan(128);
    expect(botN.ny).toBeLessThan(-0.2);
    expect(botN.length).toBeCloseTo(1.0, 1);

    // Ladera derecha (y=4, x=6): normal apunta a +X (R > 128)
    const rightIdx = (4 * w + 6) * 4;
    expect(normalBytes[rightIdx]).toBeGreaterThan(128);
    expect(normalBytes[rightIdx + 2]).toBeGreaterThan(128);
  });

  it('2. Presets PBR procedurales: colorSpace exacto, determinismo y rugosidad seco vs mojado', () => {
    const presets: PbrMaterialPreset[] = [
      'asphalt_dry',
      'asphalt_wet',
      'road_markings',
      'gravel',
      'building_facade',
      'foliage',
      'car_paint',
    ];

    const created = presets.map((p) =>
      createProceduralPbrSet(p, { size: 32, seed: 2026, baseColorHex: '#fbbf24' })
    );

    for (const set of created) {
      expect(set.albedoMap.colorSpace).toBe(THREE.SRGBColorSpace);
      expect(set.normalMap.colorSpace).toBe(THREE.NoColorSpace);
      expect(set.roughnessMap.colorSpace).toBe(THREE.NoColorSpace);
      expect(set.albedoMap.flipY).toBe(false);
      expect(set.normalMap.flipY).toBe(false);
      expect(set.averageRoughness).toBeGreaterThan(0);
      expect(set.averageRoughness).toBeLessThan(1);
    }

    const dry = created.find((s) => s.preset === 'asphalt_dry')!;
    const wet = created.find((s) => s.preset === 'asphalt_wet')!;
    expect(wet.averageRoughness).toBeLessThan(dry.averageRoughness);

    // Determinismo exacto para igual semilla
    const dryRepeat = createProceduralPbrSet('asphalt_dry', { size: 32, seed: 2026 });
    expect(dryRepeat.averageRoughness).toBe(dry.averageRoughness);
    expect(Array.from(dryRepeat.albedoMap.image.data.slice(0, 16))).toEqual(
      Array.from(dry.albedoMap.image.data.slice(0, 16))
    );

    dryRepeat.dispose();
    for (const set of created) {
      set.dispose();
    }
  });

  it('3. SoundEngine: frecuencias de combustión por cilindros, turbo, chirrido Pacejka, claxon, relé y calado', () => {
    // 4 tiempos: f = RPM * cilindros / 120
    expect(computeCombustionFiringFrequencyHz(1400, 1, 4)).toBeCloseTo(11.667, 2);
    expect(computeCombustionFiringFrequencyHz(6000, 1, 4)).toBeCloseTo(50.0, 4);
    expect(computeCombustionFiringFrequencyHz(750, 4, 4)).toBeCloseTo(25.0, 4);
    expect(computeCombustionFiringFrequencyHz(3000, 4, 4)).toBeCloseTo(100.0, 4);
    expect(computeCombustionFiringFrequencyHz(3000, 8, 4)).toBeCloseTo(200.0, 4);

    // Turbo diésel acumula boost con inercia
    const turboIdle = computeTurboWhistleState(0, 700, 4400, 0, true, 0.1);
    const turboLoad = computeTurboWhistleState(turboIdle.boost, 2800, 4400, 0.9, true, 0.3);
    expect(turboLoad.boost).toBeGreaterThan(turboIdle.boost);
    expect(turboLoad.frequencyHz).toBeGreaterThan(1800);

    // Chirrido Pacejka cuando Kamm > 0.78 y grava granular
    expect(computeTireScreechParams(0.4, 15, 'asphalt_dry').active).toBe(false);
    expect(computeTireScreechParams(0.92, 15, 'asphalt_dry').active).toBe(true);
    expect(computeTireScreechParams(0.2, 10, 'gravel').active).toBe(true);

    // Integración con mock de AudioContext
    const mock = createMockAudioContext();
    const engine = new SoundEngine(() => mock.ctx);
    expect(engine.init()).toBe(true);
    expect(mock.oscStarts).toBeGreaterThanOrEqual(5);

    const snapRun = engine.update(
      {
        rpm: 2400,
        idleRpm: 700,
        redlineRpm: 4400,
        cylinders: 4,
        soundProfile: 'i4_turbo_diesel',
        throttle: 0.85,
        engineRunning: true,
        stalled: false,
        speedMs: 14,
        kammUsageRatio: 0.9,
        surfaceType: 'asphalt_dry',
        weather: 'rain',
        turnSignalActive: true,
        hornActive: true,
      },
      0.05
    );
    expect(snapRun.firingHz).toBeCloseTo(80, 2);
    expect(snapRun.rainGain).toBeGreaterThan(0);
    expect(snapRun.tireGain).toBeGreaterThan(0);
    expect(snapRun.hornActive).toBe(true);
    expect(snapRun.turnRelayPhase === 'tick' || snapRun.turnRelayPhase === 'tock').toBe(true);

    // Evento de calado corta combustión y registra evento
    const snapStall = engine.update(
      {
        rpm: 0,
        idleRpm: 700,
        redlineRpm: 4400,
        cylinders: 4,
        soundProfile: 'i4_turbo_diesel',
        throttle: 0,
        engineRunning: false,
        stalled: true,
        speedMs: 0,
        kammUsageRatio: 0,
        surfaceType: 'asphalt_dry',
        weather: 'dry',
        turnSignalActive: false,
        hornActive: false,
      },
      0.05
    );
    expect(snapStall.firingHz).toBe(0);
    expect(snapStall.engineGain).toBe(0);
    expect(snapStall.stallEvents).toBe(1);

    engine.dispose();
    expect(mock.oscStops).toBeGreaterThanOrEqual(5);
  });

  it('4. WheelCalibrator: zona muerta continua, polaridad invertida G29 y pedales combinados', () => {
    expect(applySymmetricDeadzone(0.03, 0, 0.05, false)).toBe(0);
    expect(applySymmetricDeadzone(0.05, 0, 0.05, false)).toBe(0);
    expect(applySymmetricDeadzone(0.525, 0, 0.05, false)).toBeCloseTo(0.5, 2);
    expect(applySymmetricDeadzone(0.8, 0, 0.05, true)).toBeLessThan(0);

    // Pedales invertidos Logitech (+1 reposo -> -1 pisado a fondo)
    expect(normalizePedalAxis(1.0, 1.0, -1.0, 0.03)).toBe(0);
    expect(normalizePedalAxis(0.0, 1.0, -1.0, 0.03)).toBeCloseTo(0.4845, 2);
    expect(normalizePedalAxis(-1.0, 1.0, -1.0, 0.03)).toBe(1);

    const g29 = createLogitechG29Profile();
    const g29Out = evaluateCalibratedGamepad([0.5, 1, -1, 0, 0, 0], [], g29);
    expect(g29Out.steer).toBeGreaterThan(0.45);
    expect(g29Out.throttle).toBe(1);
    expect(g29Out.brake).toBeGreaterThan(0.4);
    expect(g29Out.clutchPedal).toBe(0);

    // Asistente 4 pasos con eje de dirección invertido y pedales separados invertidos
    const wizSep = new WheelCalibratorWizard();
    wizSep.captureNeutral([0, 1, 1, 1]);
    wizSep.captureSteeringRight([-0.9, 1, 1, 1]); // eje 0 invertido
    wizSep.captureThrottleAndBrake([0, -1, 1, 1], [0, 1, -1, 1]);
    const profSep = wizSep.captureClutchAndFinish([0, 1, 1, -1], 'Volante G29 Custom');

    expect(profSep.steerInverted).toBe(true);
    expect(profSep.combinedPedals).toBe(false);
    expect(profSep.clutchAxis?.axisIndex).toBe(3);

    const testSep = evaluateCalibratedGamepad([-0.5, -1, 1, -0.5], [], profSep);
    expect(testSep.steer).toBeGreaterThan(0.45);
    expect(testSep.throttle).toBe(1);
    expect(testSep.brake).toBe(0);
    expect(testSep.clutchPedal).toBeGreaterThan(0.7);

    // Asistente 4 pasos con pedales combinados en un único eje
    const wizComb = new WheelCalibratorWizard();
    wizComb.captureNeutral([0, 0]);
    wizComb.captureSteeringRight([0.85, 0]);
    wizComb.captureThrottleAndBrake([0, -1], [0, 1]);
    const profComb = wizComb.captureClutchAndFinish(null, 'Volante Combinado');

    expect(profComb.combinedPedals).toBe(true);
    expect(evaluateCalibratedGamepad([0, -0.8], [], profComb).throttle).toBeGreaterThan(0.7);
    expect(evaluateCalibratedGamepad([0, -0.8], [], profComb).brake).toBe(0);
    expect(evaluateCalibratedGamepad([0, 0.8], [], profComb).brake).toBeGreaterThan(0.7);
    expect(evaluateCalibratedGamepad([0, 0.8], [], profComb).throttle).toBe(0);
  });

  it('5. InputManager híbrido: teclado progresivo, bordes discretos y relevo a gamepad calibrado', () => {
    const manager = new InputManager(createLogitechG29Profile());

    manager.setKeyDown('KeyW');
    manager.setKeyDown('KeyD');
    manager.setKeyDown('KeyE');
    manager.setKeyDown('KeyZ');

    const frame1 = manager.step(0.1, null);
    expect(frame1.source).toBe('keyboard');
    expect(frame1.throttle).toBeCloseTo(0.4, 2);
    expect(frame1.steer).toBeCloseTo(0.32, 2);
    expect(frame1.shiftUpPressed).toBe(true);
    expect(frame1.toggleLeftSignal).toBe(true);

    // Bordes discretos no deben repetirse en el siguiente frame
    const frame2 = manager.step(0.1, null);
    expect(frame2.shiftUpPressed).toBe(false);
    expect(frame2.toggleLeftSignal).toBe(false);
    expect(frame2.throttle).toBeGreaterThan(frame1.throttle);

    // Al soltar dirección, autocentra suavemente
    manager.setKeyUp('KeyD');
    const frameCenter = manager.step(0.1, null);
    expect(frameCenter.steer).toBeLessThan(frame2.steer);

    // Relevo automático a volante calibrado al superar zona muerta
    const padFrame = manager.step(0.05, {
      axes: [-0.6, 1, -0.5, 0, 0, 1],
      buttons: [],
    });
    expect(padFrame.source).toBe('gamepad');
    expect(padFrame.steer).toBeLessThan(-0.5);
    expect(padFrame.throttle).toBeGreaterThan(0.7);
    expect(padFrame.brake).toBe(0);
  });
});
