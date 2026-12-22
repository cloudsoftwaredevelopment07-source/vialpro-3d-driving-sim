import React from 'react';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  REPLAY_BYTES_PER_MINUTE,
  REPLAY_FLOATS_PER_FRAME,
  REPLAY_KIB_PER_MINUTE,
  REPLAY_SAMPLE_RATE_HZ,
  type ReplayFrameSample,
} from '../types/replay';
import {
  REPLAY_CHANNEL,
  ReplayRecorder,
  createReferenceReplayCatalog,
  decodeReplayFrame,
  deserializeReplayBinary,
  generateDiagnosticRecommendations,
  sampleReplayAtTime,
  serializeReplayBinary,
} from '../core/replay/ReplayRecorder';
import { DrivingAuditor } from '../core/evaluation/DrivingAuditor';
import {
  VialProDatabase,
  checkIndexedDbReady,
} from '../core/persistence/dbHealth';
import {
  ProgressRepository,
  progressRepository,
} from '../core/persistence/ProgressRepository';
import { globalSimController } from '../core/sim/LiveSimController';
import { liveSimState, resetLiveSimState } from '../core/sim/liveSimState';
import { DebriefView } from '../components/debrief/DebriefView';
import { AppShell } from '../components/layout/AppShell';
import { useVialStore } from '../store/useVialStore';

function makeSample(overrides: Partial<ReplayFrameSample> = {}): ReplayFrameSample {
  return {
    timeS: 0,
    x: 0,
    y: 0,
    z: 0,
    yawRad: 0,
    pitchRad: 0,
    rollRad: 0,
    steeringRad: 0,
    speedKmh: 0,
    rpm: 750,
    gear: 1,
    throttle: 0,
    frontBrake: 0,
    rearBrake: 0,
    clutch: 0,
    ltrOrLean: 0,
    ...overrides,
  };
}

describe('M7 — Persistencia Dexie.js, Replay 3D Interactivo y Debriefing Diagnóstico', () => {
  beforeEach(async () => {
    resetLiveSimState('sedan-corolla', 0);
    await progressRepository.clearAllProgress();
    useVialStore.setState({
      activeSection: 'simulador',
      activeReplayId: null,
      completedLessonIds: [],
      moduleQuizScores: {},
      completedInspectionVehicles: [],
    });
  });

  it('1. Respeta presupuesto 10 Hz / 16 floats = 37.5 KiB/min en 60 s de muestreo', () => {
    expect(REPLAY_SAMPLE_RATE_HZ).toBe(10);
    expect(REPLAY_FLOATS_PER_FRAME).toBe(16);
    expect(REPLAY_BYTES_PER_MINUTE).toBe(38400);
    expect(REPLAY_KIB_PER_MINUTE).toBe(37.5);

    const recorder = new ReplayRecorder(1000);
    const dt = 1 / 60;
    for (let i = 0; i < 60 * 60; i += 1) {
      liveSimState.x = i * 0.1;
      liveSimState.speedKmh = 36;
      recorder.step(dt, liveSimState);
    }

    const frameCount = recorder.getFrameCount();
    expect(frameCount).toBeGreaterThanOrEqual(600);
    expect(frameCount).toBeLessThanOrEqual(601);
    expect(recorder.getBufferByteLength()).toBe(frameCount * 16 * 4);
    expect(recorder.getBufferByteLength() / 1024).toBeCloseTo(37.5, 0);
  });

  it('2. Rota el buffer circular conservando los últimos N frames en orden y remapeando pines', () => {
    const recorder = new ReplayRecorder(5);
    for (let i = 0; i < 8; i += 1) {
      recorder.recordSample(makeSample({ timeS: i * 0.1, x: i * 10, speedKmh: i * 5 }));
      if (i === 1) {
        recorder.addPin({
          id: 'expired-pin',
          timeS: 0.1,
          severity: 'L',
          label: 'Antiguo',
          detail: 'Debe descartarse al rotar el anillo',
        });
      }
      if (i === 3) {
        recorder.addPin({
          id: 'edge-pin',
          timeS: 0.3,
          severity: 'D',
          label: 'Borde',
          detail: 'Debe quedar en frameIndex 0',
        });
      }
      if (i === 7) {
        recorder.addPin({
          id: 'latest-pin',
          timeS: 0.7,
          severity: 'E',
          label: 'Reciente',
          detail: 'Debe quedar en frameIndex 4',
        });
      }
    }

    expect(recorder.getFrameCount()).toBe(5);
    expect(recorder.getTotalFramesWritten()).toBe(8);

    const ordered = recorder.exportOrderedFrames();
    expect(ordered.length).toBe(5 * 16);
    for (let i = 0; i < 5; i += 1) {
      const f = decodeReplayFrame(ordered, i);
      expect(f.x).toBe((i + 3) * 10);
      expect(f.timeS).toBeCloseTo((i + 3) * 0.1, 5);
    }

    const pins = recorder.exportPins();
    expect(pins.map((p) => p.id)).toEqual(['edge-pin', 'latest-pin']);
    expect(pins[0]!.frameIndex).toBe(0);
    expect(pins[1]!.frameIndex).toBe(4);
  });

  it('3. Serializa/deserializa binario VP3R alineado a 4 bytes, interpola ±π y escala pines L->D->E', () => {
    const recorder = new ReplayRecorder(20);
    const auditor = new DrivingAuditor();

    // Cruce angular -3.0 rad -> +3.0 rad (camino corto ~0.283 rad)
    recorder.recordSample(makeSample({ timeS: 0, x: 0, yawRad: -3.0, gear: 1, speedKmh: 20 }));
    recorder.recordSample(makeSample({ timeS: 1, x: 10, yawRad: 3.0, gear: 2, speedKmh: 40 }));

    // Escalado de episodio de velocidad L -> D -> E
    auditor.auditFrame({ timestampS: 0.2, dt: 0.1, x: 2, z: 0, speedKmh: 65, speedLimitKmh: 50, stalled: false });
    recorder.ingestAuditorEvents(auditor.getFaults(), auditor.getSifEvents());
    auditor.auditFrame({ timestampS: 0.6, dt: 0.1, x: 6, z: 0, speedKmh: 76, speedLimitKmh: 50, stalled: false });
    recorder.ingestAuditorEvents(auditor.getFaults(), auditor.getSifEvents());
    auditor.auditFrame({ timestampS: 0.9, dt: 0.1, x: 9, z: 0, speedKmh: 90, speedLimitKmh: 50, stalled: false });
    recorder.ingestAuditorEvents(auditor.getFaults(), auditor.getSifEvents());

    // Título con longitud UTF-8 impar para ejercitar padding a múltiplo de 4 bytes
    const pkg = recorder.buildPackage({
      id: 'rep-test-odd',
      createdAtIso: '2026-12-22T15:00:00Z',
      vehicleId: 'pickup-hilux',
      transmission: '6MT',
      payloadKg: 850,
      passed: false,
      overallScore: 55.5,
      missionTitle: 'Prueba impar ñ',
    });

    expect(pkg.meta.pins).toHaveLength(1);
    expect(pkg.meta.pins[0]!.severity).toBe('E');

    const binary = serializeReplayBinary(pkg);
    expect(binary.byteLength % 4).toBe(0);

    const restored = deserializeReplayBinary(binary);
    expect(restored.meta.id).toBe('rep-test-odd');
    expect(restored.meta.missionTitle).toBe('Prueba impar ñ');
    expect(restored.meta.pins[0]!.severity).toBe('E');
    expect(restored.frames.length).toBe(pkg.frames.length);
    for (let i = 0; i < pkg.frames.length; i += 1) {
      expect(restored.frames[i]).toBeCloseTo(pkg.frames[i]!, 5);
    }

    // Buffer corrupto debe lanzar error descriptivo
    const bad = new ArrayBuffer(16);
    expect(() => deserializeReplayBinary(bad)).toThrow(/mágica/i);
    expect(() => deserializeReplayBinary(binary.slice(0, binary.byteLength - 4))).toThrow(/Tamaño/i);

    // Interpolación angular por camino más corto y marcha discreta
    const mid = sampleReplayAtTime(restored.frames, restored.meta.frameCount, 0.5);
    expect(mid.x).toBeCloseTo(5, 4);
    expect(Math.abs(mid.yawRad)).toBeGreaterThan(2.9);
    expect(mid.gear).toBe(1);
    expect(mid.speedKmh).toBeCloseTo(30, 4);
  });

  it('4. Persiste en Dexie v2 con migración real v1->v2 y mantiene compatibilidad dbHealth v1', async () => {
    // Verifica compatibilidad estricta con M0
    const health = await checkIndexedDbReady();
    expect(health.ready).toBe(true);
    expect(health.schemaVersion).toBe(1);

    // Migración aislada v1 -> v2
    const migName = `vialpro_mig_${Date.now()}`;
    const v1Db = new Dexie(migName);
    v1Db.version(1).stores({ healthChecks: 'id, checkedAtIso' });
    await v1Db.table('healthChecks').put({
      id: 'legacy_v1',
      checkedAtIso: '2026-12-20T00:00:00Z',
      schemaVersion: 1,
    });
    v1Db.close();

    const v2Db = new VialProDatabase(migName);
    const repo = new ProgressRepository(v2Db);
    expect(repo.getSchemaVersion()).toBe(2);

    const migratedRow = await v2Db.healthChecks.get('legacy_v1');
    expect(migratedRow?.id).toBe('legacy_v1');

    // CRUD completo en las 6 tablas v2
    await repo.saveLessonCompleted('les-01');
    await repo.saveQuizScore('mod-1', 80);
    await repo.saveQuizScore('mod-1', 60); // conserva mejor nota
    await repo.saveInspectionResult({
      vehicleId: 'pickup-hilux',
      scorePct: 100,
      hiddenFaultsFound: 4,
      passed: true,
    });
    await repo.saveMissionAttempt({
      id: 'att-1',
      missionId: 'm04-pickup-ramp',
      vehicleId: 'pickup-hilux',
      transmission: '6MT',
      payloadKg: 850,
      passed: true,
      overallScore: 91,
      faultCounts: { L: 1, D: 0, E: 0 },
      durationS: 18,
    });
    await repo.saveFaultBatch('att-1', [
      {
        id: 'f-1',
        timestampS: 4.5,
        severity: 'L',
        category: 'turn_signal',
        message: 'Omitió intermitente',
        positionX: 0,
        positionZ: 0,
        speedKmh: 20,
      },
    ]);

    const refs = createReferenceReplayCatalog();
    await repo.saveReplayPackage(refs[0]!, 2);
    await repo.saveReplayPackage(refs[1]!, 2);
    const third = {
      meta: { ...refs[0]!.meta, id: 'rep-newest', createdAtIso: '2026-12-22T20:00:00Z' },
      frames: new Float32Array(refs[0]!.frames),
    };
    await repo.saveReplayPackage(third, 2); // poda el más antiguo (refs[0])

    const metas = await repo.listReplayMetas();
    expect(metas).toHaveLength(2);
    expect(metas[0]!.id).toBe('rep-newest');
    expect(await repo.getReplayPackage(refs[0]!.meta.id)).toBeNull();

    const loaded = await repo.getReplayPackage('rep-newest');
    expect(loaded?.meta.frameCount).toBe(refs[0]!.meta.frameCount);
    expect(loaded?.frames[REPLAY_CHANNEL.X]).toBeCloseTo(refs[0]!.frames[REPLAY_CHANNEL.X]!, 5);

    const snap = await repo.loadProgressSnapshot();
    expect(snap.completedLessonIds).toContain('les-01');
    expect(snap.moduleQuizScores['mod-1']).toBe(80);
    expect(snap.completedInspectionVehicles).toContain('pickup-hilux');
    expect(snap.missionAttempts).toHaveLength(1);
    expect(snap.recentFaults).toHaveLength(1);

    await v2Db.delete();
  });

  it('5. DebriefView muestra fallback 2D, 4 gráficas SVG, salto a pines y captura en IndexedDB', async () => {
    // Generar grabación real breve en globalSimController
    globalSimController.step(0.35, undefined, 'autopilot');
    const recs = generateDiagnosticRecommendations(createReferenceReplayCatalog()[0]!);
    expect(recs.length).toBeGreaterThanOrEqual(2);

    const { container } = render(React.createElement(DebriefView));
    expect(screen.getByTestId('debrief-view')).toBeTruthy();
    expect(screen.getByTestId('replay-2d-fallback')).toBeTruthy();
    expect(screen.getByTestId('telemetry-charts-panel').querySelectorAll('svg')).toHaveLength(4);
    expect(screen.getByTestId('diagnostic-recommendations')).toBeTruthy();

    fireEvent.click(container.querySelector('#replay-cam-top_down')!);
    expect(container.querySelector('#replay-cam-top_down')?.getAttribute('aria-pressed')).toBe('true');

    // Saltar al primer pin (2.4 s en caso de referencia Hilux)
    fireEvent.click(container.querySelector('#jump-pin-0')!);
    const slider = container.querySelector('#replay-timeline-slider') as HTMLInputElement;
    expect(Number(slider.value)).toBeCloseTo(2.4, 1);

    // Capturar sesión viva y verificar persistencia real en IndexedDB
    fireEvent.click(container.querySelector('#capture-live-replay-btn')!);
    await waitFor(async () => {
      const saved = await progressRepository.listReplayMetas();
      expect(saved.length).toBeGreaterThanOrEqual(1);
    });
  });

  it('6. AppShell navega a Replay 3D (#nav-debrief) manteniendo header flex-nowrap', () => {
    const { container } = render(React.createElement(AppShell));
    const headerInner = container.querySelector('header > div');
    expect(headerInner?.className).toContain('flex-nowrap');
    expect(headerInner?.className).not.toContain('flex-wrap');

    fireEvent.click(container.querySelector('#nav-debrief')!);
    expect(screen.getByTestId('debrief-view')).toBeTruthy();
  });
});
