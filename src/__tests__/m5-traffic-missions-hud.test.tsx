import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  MISSIONS,
  MISSIONS_BY_ID,
  computeMissionProgress,
} from '../data/missions';
import { estimateSceneDrawCalls } from '../core/graphics/SceneLayout';
import type { DrivingInputFrame } from '../core/input/InputManager';
import {
  WORLD_SURFACE_ZONES,
  queryTrackSurfaceAt,
  queryWorldElevationAt,
} from '../core/physics/SurfaceMap';
import { LiveSimController } from '../core/sim/LiveSimController';
import { liveSimState } from '../core/sim/liveSimState';
import { useVialStore } from '../store/useVialStore';
import { AppShell } from '../components/layout/AppShell';
import { projectWorldToMinimap } from '../components/simulator/TacticalMinimap';
import type { VehicleCategory } from '../types';

function makeInput(overrides: Partial<DrivingInputFrame> = {}): DrivingInputFrame {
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
    ...overrides,
  };
}

describe('M5 — Tráfico IA 3D en Vivo, Misiones Progresivas y HUD Profesional', () => {
  it('1. Catálogo MISSIONS contiene 12 misiones completas, únicas y con progreso acotado', () => {
    expect(MISSIONS).toHaveLength(12);
    const ids = new Set(MISSIONS.map((m) => m.id));
    const numbers = new Set(MISSIONS.map((m) => m.number));
    expect(ids.size).toBe(12);
    expect(numbers.size).toBe(12);

    expect(new Set(MISSIONS.map((m) => m.zone))).toEqual(
      new Set(['closed_track', 'urban', 'highway'])
    );
    expect(new Set(MISSIONS.map((m) => m.examMode))).toEqual(
      new Set(['circuito_cerrado', 'circulacion_abierta'])
    );
    expect(new Set(MISSIONS.map((m) => m.recommendedVehicleId))).toEqual(
      new Set(['sedan-corolla', 'suv-rav4', 'pickup-hilux', 'pickup-chevy', 'moto-cb300r'])
    );

    for (const m of MISSIONS) {
      expect(m.objectives.length).toBeGreaterThanOrEqual(2);
      expect(Number.isFinite(m.spawnX)).toBe(true);
      expect(Number.isFinite(m.spawnZ)).toBe(true);
      expect(Number.isFinite(m.targetX)).toBe(true);
      expect(Number.isFinite(m.targetZ)).toBe(true);
      expect(m.targetRadiusM).toBeGreaterThan(0);
    }

    const m03 = MISSIONS_BY_ID['m03-moto-fast-a2']!;
    expect(m03.timeLimitSeconds).toBe(25);
    expect(m03.minSpeedKmh).toBe(50);
    expect(MISSIONS_BY_ID['m04-hilux-hill-12pct']!.payloadKg).toBe(850);
    expect(MISSIONS_BY_ID['m11-urban-night-rain']!.timeOfDay).toBe('night');
    expect(MISSIONS_BY_ID['m11-urban-night-rain']!.weather).toBe('rain');

    const startProg = computeMissionProgress(-40, 120, 30, 120, 4, -40, 120, 0);
    expect(startProg.progressRatio).toBe(0);
    expect(startProg.reachedGoal).toBe(false);

    const endProg = computeMissionProgress(-40, 120, 30, 120, 4, 29, 120, 5);
    expect(endProg.progressRatio).toBeGreaterThan(0.95);
    expect(endProg.reachedGoal).toBe(true);
  });

  it('2. WORLD_SURFACE_ZONES y queryWorldElevationAt están reconciliados con la escena 3D', () => {
    expect(queryTrackSurfaceAt(5, 152, 'dry', WORLD_SURFACE_ZONES).type).toBe('ramp_12pct');
    expect(queryWorldElevationAt(5, 152)).toBeCloseTo(1.2, 2);
    expect(queryWorldElevationAt(15, 152)).toBeCloseTo(2.4, 2);
    expect(queryWorldElevationAt(0, 120)).toBe(0);

    expect(queryTrackSurfaceAt(40, 160, 'dry', WORLD_SURFACE_ZONES).type).toBe('gravel');
    expect(queryTrackSurfaceAt(-40, 145, 'dry', WORLD_SURFACE_ZONES).type).toBe('asphalt_wet');
    expect(queryTrackSurfaceAt(0, -8.5, 'dry', WORLD_SURFACE_ZONES).type).toBe('road_paint');
    expect(queryTrackSurfaceAt(8.5, 0, 'dry', WORLD_SURFACE_ZONES).type).toBe('road_paint');
    expect(queryTrackSurfaceAt(110, 20, 'dry', WORLD_SURFACE_ZONES).type).toBe('road_paint');
  });

  it('3. LiveSimController genera 12 vehículos IA y 3 peatones sin solapamientos y los avanza 8 s', () => {
    const ctrl = new LiveSimController('m08-urban-signals-pedestrians');
    const initAi = ctrl.getTrafficVehicles();
    const initPeds = ctrl.getPedestrians();
    expect(initAi).toHaveLength(12);
    expect(initPeds).toHaveLength(3);

    // Ningún par de vehículos IA solapado inicialmente
    for (let i = 0; i < initAi.length; i += 1) {
      for (let j = i + 1; j < initAi.length; j += 1) {
        const d = Math.hypot(initAi[i]!.x - initAi[j]!.x, initAi[i]!.z - initAi[j]!.z);
        expect(d).toBeGreaterThan(5.0);
      }
    }

    const startSnap = initAi.map((v) => ({ id: v.id, x: v.x, z: v.z }));
    for (let i = 0; i < 160; i += 1) {
      ctrl.step(0.05, makeInput());
    }

    const endAi = ctrl.getTrafficVehicles();
    const movedCount = endAi.filter((v, idx) => {
      const s = startSnap[idx]!;
      return Math.hypot(v.x - s.x, v.z - s.z) > 1.0;
    }).length;
    expect(movedCount).toBeGreaterThanOrEqual(8);

    // Cero colisiones traseras entre agentes del mismo carril
    for (let i = 0; i < endAi.length; i += 1) {
      for (let j = i + 1; j < endAi.length; j += 1) {
        if (endAi[i]!.laneId !== endAi[j]!.laneId) continue;
        const d = Math.hypot(endAi[i]!.x - endAi[j]!.x, endAi[i]!.z - endAi[j]!.z);
        expect(d).toBeGreaterThan(4.2);
      }
    }
    expect(ctrl.getSignals().length).toBe(2);
  });

  it('4. LiveSimController opera física 240 Hz: calado/rearranque, Hilux +850 kg en rampa y piloto Demo IA', () => {
    // 4a. Calado manual en M01 y recuperación por encendido
    const ctrl = new LiveSimController('m01-clutch-friction');
    ctrl.step(0.02, makeInput({ shiftUpPressed: true })); // N -> 1
    for (let i = 0; i < 60; i += 1) {
      ctrl.step(0.02, makeInput({ clutchPedal: 0, throttle: 0, brake: 0.9 }));
    }
    expect(liveSimState.stalled).toBe(true);
    expect(liveSimState.faultCounts.L + liveSimState.faultCounts.D + liveSimState.faultCounts.E).toBeGreaterThanOrEqual(1);

    ctrl.step(0.02, makeInput({ restartEnginePressed: true }));
    expect(liveSimState.stalled).toBe(false);
    expect(liveSimState.engineRunning).toBe(true);

    // 4b. Hilux cargada +850 kg en rampa del 12%
    ctrl.loadMission(MISSIONS_BY_ID['m04-hilux-hill-12pct']!);
    expect(liveSimState.ssf).toBeCloseTo(0.99, 2);
    expect(liveSimState.y).toBeGreaterThan(0);

    ctrl.step(0.02, makeInput({ shiftUpPressed: true, clutchPedal: 1, throttle: 0.4 }));
    const yStart = liveSimState.y;
    for (let i = 0; i < 150; i += 1) {
      ctrl.step(0.02, makeInput({ clutchPedal: 0.36, throttle: 0.8 }));
    }
    expect(liveSimState.y).toBeGreaterThan(yStart);

    // 4c. Piloto Demo IA avanza limpiamente hacia el objetivo en M01
    ctrl.loadMission(MISSIONS_BY_ID['m01-clutch-friction']!);
    ctrl.setControlMode('autopilot');
    for (let i = 0; i < 220; i += 1) {
      ctrl.step(0.02, makeInput(), 'autopilot');
    }
    expect(liveSimState.speedKmh).toBeGreaterThan(10);
    expect(liveSimState.missionProgressRatio).toBeGreaterThan(0.1);
  });

  it('5. Auditoría normativa en vivo: noche sin faros genera falta y escaneo de espejos se registra', () => {
    const ctrl = new LiveSimController('m11-urban-night-rain');
    // Apagar luces en noche y avanzar
    ctrl.toggleHeadlights();
    for (let i = 0; i < 120; i += 1) {
      ctrl.step(0.05, makeInput({ throttle: 0.45 }));
    }
    const faults = ctrl.auditor.getFaults();
    expect(faults.some((f) => f.category === 'headlights')).toBe(true);

    // Escaneo periódico de espejos
    ctrl.step(0.05, makeInput({ scanMirrorLeft: true }));
    for (let i = 0; i < 120; i += 1) {
      ctrl.step(0.05, makeInput());
    }
    ctrl.step(0.05, makeInput({ scanMirrorRight: true }));
    expect(ctrl.auditor.getAvgMirrorScanIntervalS()).toBeCloseTo(6.0, 0);
  });

  it('6. Minimapa táctico y presupuesto total de draw calls (< 150 DC) incluyendo tráfico IA', () => {
    const center = projectWorldToMinimap(10, 20, 10, 20, 80, 128);
    expect(center).toEqual({ x: 64, y: 64, clamped: false });

    const east = projectWorldToMinimap(50, 20, 10, 20, 80, 128);
    expect(east.x).toBeGreaterThan(center.x);
    expect(east.y).toBe(center.y);

    const south = projectWorldToMinimap(10, 60, 10, 20, 80, 128);
    expect(south.x).toBe(center.x);
    expect(south.y).toBeGreaterThan(center.y);

    const far = projectWorldToMinimap(999, -999, 0, 0, 80, 128);
    expect(far.clamped).toBe(true);
    expect(far.x).toBeLessThanOrEqual(123);
    expect(far.y).toBeGreaterThanOrEqual(5);

    const categories: VehicleCategory[] = ['sedan', 'suv', 'pickup', 'motorcycle'];
    for (const category of categories) {
      expect(
        estimateSceneDrawCalls({
          category,
          rain: true,
          shadows: true,
          mirrors: true,
          traffic: true,
        })
      ).toBeLessThan(150);
    }
  });

  it('7. AppShell renderiza DrivingHUD, TacticalMinimap, 12 misiones y cambia gauges según misión', async () => {
    useVialStore.getState().selectMission('m01-clutch-friction');
    useVialStore.setState({ activeSection: 'simulador', cameraMode: 'third_person' });

    const { container } = render(<AppShell />);
    const headerInner = container.querySelector('header > div');
    expect(headerInner?.className).toContain('flex-nowrap');
    expect(headerInner?.className).not.toContain('flex-wrap');

    expect(screen.getByTestId('driving-hud')).toBeInTheDocument();
    expect(screen.getByTestId('tactical-minimap')).toBeInTheDocument();
    expect(screen.getByTestId('friction-zone-bar')).toBeInTheDocument();
    expect(screen.getByTestId('fourwheel-stability-gauge')).toBeInTheDocument();

    // Seleccionar misión urbana M08
    fireEvent.click(container.querySelector('#mission-m08-urban-signals-pedestrians')!);
    await waitFor(() => {
      expect(useVialStore.getState().activeMissionId).toBe('m08-urban-signals-pedestrians');
    });

    // Seleccionar misión Hilux +850 kg M04
    fireEvent.click(container.querySelector('#mission-m04-hilux-hill-12pct')!);
    await waitFor(() => {
      expect(useVialStore.getState().selectedVehicleId).toBe('pickup-hilux');
      expect(useVialStore.getState().payloadKg).toBe(850);
    });

    // Seleccionar misión moto rápida M03 -> aparece Círculo de Kamm
    fireEvent.click(container.querySelector('#mission-m03-moto-fast-a2')!);
    await waitFor(() => {
      expect(screen.getByTestId('moto-kamm-gauge')).toBeInTheDocument();
    });
  });
});
