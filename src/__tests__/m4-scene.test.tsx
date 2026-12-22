import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  MIRROR_FBO_SIZE,
  computeCameraPose,
  dprFromPerformanceFactor,
  getLightingPreset,
  shouldRenderMirror,
} from '../core/graphics/CameraMath';
import {
  RAIN_DROP_COUNT,
  buildWorldLayout,
  computeBedCargoCrates,
  computeRigBodyOffsets,
  computeShowcasePose,
  estimateSceneDrawCalls,
  generateRainDrops,
} from '../core/graphics/SceneLayout';
import { BOOTSTRAP_VEHICLE_PROFILES, resetLiveSimState } from '../core/sim/liveSimState';
import { useVialStore } from '../store/useVialStore';
import { AppShell } from '../components/layout/AppShell';
import { CameraAndMirrors } from '../components/simulator/CameraAndMirrors';
import { VehicleRig } from '../components/simulator/VehicleRig';
import { WeatherLighting } from '../components/simulator/WeatherLighting';
import { WorldScene } from '../components/simulator/WorldScene';
import type { TimeOfDay, VehicleCategory, WeatherCondition } from '../types';

function assertFiniteTransformList(
  list: readonly { x: number; y: number; z: number; rotY: number; sx: number; sy: number; sz: number }[]
): void {
  for (const it of list) {
    expect(Number.isFinite(it.x)).toBe(true);
    expect(Number.isFinite(it.y)).toBe(true);
    expect(Number.isFinite(it.z)).toBe(true);
    expect(Number.isFinite(it.rotY)).toBe(true);
    expect(Number.isFinite(it.sx)).toBe(true);
    expect(Number.isFinite(it.sy)).toBe(true);
    expect(Number.isFinite(it.sz)).toBe(true);
  }
}

describe('M4 — Escena 3D Unificada, Rigs, Cámaras/Espejos y Clima', () => {
  it('1. buildWorldLayout es determinístico y contiene jalones, conos, cebra, estacionamiento, semáforos, rampa 12% y autopista', () => {
    const layoutA = buildWorldLayout();
    const layoutB = buildWorldLayout();
    expect(layoutA).toEqual(layoutB);

    expect(layoutA.jalones).toHaveLength(5);
    expect(layoutA.cones.length).toBeGreaterThanOrEqual(20);
    expect(layoutA.zebraStripes.length).toBeGreaterThanOrEqual(18);
    expect(layoutA.parkingLines.length).toBeGreaterThanOrEqual(6);

    const signalIds = layoutA.trafficLightHeads.map((h) => h.signalId);
    expect(signalIds).toEqual(['tl-ns', 'tl-ew']);
    expect(layoutA.ramp.riseM / layoutA.ramp.lengthM).toBeCloseTo(0.12, 3);

    // Autopista 2x2 presente (al menos franjas en z=-120 y z=-132)
    expect(layoutA.asphaltStrips.some((s) => s.z === -120 && s.sx >= 200)).toBe(true);
    expect(layoutA.asphaltStrips.some((s) => s.z === -132 && s.sx >= 200)).toBe(true);
    expect(layoutA.laneDashes.some((d) => d.z === -120)).toBe(true);
    expect(layoutA.laneDashes.some((d) => d.z === -132)).toBe(true);

    assertFiniteTransformList(layoutA.asphaltStrips);
    assertFiniteTransformList(layoutA.laneDashes);
    assertFiniteTransformList(layoutA.solidLines);
    assertFiniteTransformList(layoutA.zebraStripes);
    assertFiniteTransformList(layoutA.parkingLines);
    assertFiniteTransformList(layoutA.cones);
    assertFiniteTransformList(layoutA.jalones);
    assertFiniteTransformList(layoutA.trafficLightPoles);
    assertFiniteTransformList(layoutA.trafficLightHeads);
    assertFiniteTransformList(layoutA.streetlights);
    assertFiniteTransformList(layoutA.trees);
    assertFiniteTransformList(layoutA.buildings);
    assertFiniteTransformList(layoutA.guardrails);
  });

  it('2. estimateSceneDrawCalls se mantiene por debajo de 150 DC en cada arquetipo con lluvia, sombras y espejos', () => {
    const categories: VehicleCategory[] = ['sedan', 'suv', 'pickup', 'motorcycle'];
    for (const category of categories) {
      const dc = estimateSceneDrawCalls({
        category,
        rain: true,
        shadows: true,
        mirrors: true,
      });
      expect(dc).toBeGreaterThan(0);
      expect(dc).toBeLessThan(150);
    }
  });

  it('3. generateRainDrops genera lluvia determinística dentro de límites y presupuesto', () => {
    expect(RAIN_DROP_COUNT).toBeLessThanOrEqual(1500);
    const a = generateRainDrops(RAIN_DROP_COUNT, 7, 30, 24);
    const b = generateRainDrops(RAIN_DROP_COUNT, 7, 30, 24);
    expect(a.length).toBe(RAIN_DROP_COUNT * 3);
    expect(Array.from(a)).toEqual(Array.from(b));
    for (let i = 0; i < RAIN_DROP_COUNT; i += 1) {
      expect(a[i * 3]).toBeGreaterThanOrEqual(-30);
      expect(a[i * 3]).toBeLessThanOrEqual(30);
      expect(a[i * 3 + 1]).toBeGreaterThanOrEqual(0);
      expect(a[i * 3 + 1]).toBeLessThanOrEqual(24);
      expect(a[i * 3 + 2]).toBeGreaterThanOrEqual(-30);
      expect(a[i * 3 + 2]).toBeLessThanOrEqual(30);
    }
  });

  it('4. shouldRenderMirror acota el intervalo a [3, 4] y usa FBO 256x128', () => {
    expect(MIRROR_FBO_SIZE).toEqual({ width: 256, height: 128 });
    expect(shouldRenderMirror(0, 3)).toBe(true);
    expect(shouldRenderMirror(1, 3)).toBe(false);
    expect(shouldRenderMirror(2, 3)).toBe(false);
    expect(shouldRenderMirror(3, 3)).toBe(true);
    expect(shouldRenderMirror(4, 3)).toBe(false);
    expect(shouldRenderMirror(5, 3)).toBe(false);
    expect(shouldRenderMirror(6, 3)).toBe(true);

    // Clamp inferior a 3
    expect(shouldRenderMirror(2, 2)).toBe(false);
    expect(shouldRenderMirror(3, 2)).toBe(true);
    // Clamp superior a 4
    expect(shouldRenderMirror(4, 10)).toBe(true);
    expect(shouldRenderMirror(5, 10)).toBe(false);
  });

  it('5. dprFromPerformanceFactor escala y acota DPR estrictamente en [0.85, 1.5]', () => {
    expect(dprFromPerformanceFactor(0)).toBeCloseTo(0.85, 2);
    expect(dprFromPerformanceFactor(1)).toBeCloseTo(1.5, 2);
    expect(dprFromPerformanceFactor(-1)).toBeCloseTo(0.85, 2);
    expect(dprFromPerformanceFactor(2)).toBeCloseTo(1.5, 2);
  });

  it('6. computeCameraPose produce poses finitas y geométricamente coherentes para los 5 modos', () => {
    const hilux = BOOTSTRAP_VEHICLE_PROFILES['pickup-hilux'];
    const veh = { x: 10, y: 0, z: 120, yawRad: 0.7 };
    const dims = { lengthM: hilux.lengthM, heightM: hilux.heightM, category: hilux.category };
    const fx = Math.cos(veh.yawRad);
    const fz = -Math.sin(veh.yawRad);

    const third = computeCameraPose('third_person', veh, dims);
    const hood = computeCameraPose('hood', veh, dims);
    const cockpit = computeCameraPose('cockpit', veh, dims);
    const topDown = computeCameraPose('top_down', veh, dims);
    const orbit = computeCameraPose('orbit', veh, dims);

    for (const pose of [third, hood, cockpit, topDown, orbit]) {
      pose.position.forEach((v) => expect(Number.isFinite(v)).toBe(true));
      pose.target.forEach((v) => expect(Number.isFinite(v)).toBe(true));
      expect(Number.isFinite(pose.fov)).toBe(true);
    }

    const thirdDot = (third.position[0] - veh.x) * fx + (third.position[2] - veh.z) * fz;
    expect(thirdDot).toBeLessThan(0);
    expect(topDown.position[1]).toBeGreaterThanOrEqual(40);

    const cockpitFwd = (cockpit.position[0] - veh.x) * fx + (cockpit.position[2] - veh.z) * fz;
    const hoodFwd = (hood.position[0] - veh.x) * fx + (hood.position[2] - veh.z) * fz;
    expect(Math.abs(cockpitFwd)).toBeLessThan(hilux.lengthM / 2);
    expect(cockpit.position[1]).toBeGreaterThan(0);
    expect(cockpit.position[1]).toBeLessThan(hilux.heightM);
    expect(hoodFwd).toBeGreaterThan(cockpitFwd);
  });

  it('7. getLightingPreset garantiza sombras 1024, Environment frames=1/256 y faros activos en noche o lluvia', () => {
    const times: TimeOfDay[] = ['day', 'sunset', 'night'];
    const weathers: WeatherCondition[] = ['dry', 'rain'];
    for (const t of times) {
      for (const w of weathers) {
        const p = getLightingPreset(t, w);
        expect(p.shadowMapSize).toBe(1024);
        expect(p.envFrames).toBe(1);
        expect(p.envResolution).toBe(256);
        expect(p.asphaltPreset).toBe(w === 'rain' ? 'asphalt_wet' : 'asphalt_dry');
      }
    }
    expect(getLightingPreset('day', 'dry').headlightIntensity).toBe(0);
    expect(getLightingPreset('night', 'dry').headlightIntensity).toBeGreaterThan(0);
    expect(getLightingPreset('day', 'rain').headlightIntensity).toBeGreaterThan(0);
  });

  it('8. computeBedCargoCrates y computeRigBodyOffsets calculan cajas y rear squat correctamente', () => {
    expect(computeBedCargoCrates(0, 850)).toBe(0);
    expect(computeBedCargoCrates(850, 850)).toBe(5);
    expect(computeBedCargoCrates(450, 850)).toBe(3);

    const hilux = BOOTSTRAP_VEHICLE_PROFILES['pickup-hilux'];
    const hiluxOffsets = computeRigBodyOffsets(hilux, hilux.maxSquatM);
    expect(hiluxOffsets.rearDropM).toBeCloseTo(hilux.maxSquatM, 4);
    expect(hiluxOffsets.pitchRad).toBeGreaterThan(0);

    const moto = BOOTSTRAP_VEHICLE_PROFILES['moto-cb300r'];
    const motoOffsets = computeRigBodyOffsets(moto, 0.05);
    expect(motoOffsets).toEqual({ pitchRad: 0, rearDropM: 0, bodyDropM: 0 });
  });

  it('9. computeShowcasePose mantiene continuidad espacial y límites dentro de la pista cerrada', () => {
    let prev = computeShowcasePose(0, true);
    for (let t = 0.05; t <= 60; t += 0.05) {
      const cur = computeShowcasePose(t, true);
      expect(cur.x).toBeGreaterThanOrEqual(-55);
      expect(cur.x).toBeLessThanOrEqual(55);
      expect(cur.z).toBeGreaterThanOrEqual(100);
      expect(cur.z).toBeLessThanOrEqual(140);
      const stepDist = Math.hypot(cur.x - prev.x, cur.z - prev.z);
      expect(stepDist).toBeLessThan(0.6);
      prev = cur;
    }
  });

  it('10. AppShell integra controles de cámara, etiquetas dinámicas de moto, header en una fila y fallback WebGL', async () => {
    resetLiveSimState('sedan-corolla', 0);
    useVialStore.setState({
      activeSection: 'simulador',
      selectedVehicleId: 'sedan-corolla',
      payloadKg: 0,
      timeOfDay: 'day',
      weather: 'dry',
      cameraMode: 'third_person',
    });

    const { container } = render(<AppShell />);
    const headerInner = container.querySelector('header > div');
    expect(headerInner?.className).toContain('flex-nowrap');
    expect(headerInner?.className).not.toContain('flex-wrap');

    expect(screen.getByTestId('webgl-fallback')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '3ª Persona' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Capó' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cabina' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cenital' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Órbita' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cenital' }));
    await waitFor(() => {
      expect(useVialStore.getState().cameraMode).toBe('top_down');
    });

    fireEvent.click(screen.getByRole('button', { name: /Honda CB300R ABS/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Casco' })).toBeInTheDocument();
    });
  });

  it('11. Módulos 3D de M4 se importan correctamente como componentes funcionales', () => {
    expect(typeof WorldScene).toBe('function');
    expect(typeof VehicleRig).toBe('function');
    expect(typeof CameraAndMirrors).toBe('function');
    expect(typeof WeatherLighting).toBe('function');
  });
});
