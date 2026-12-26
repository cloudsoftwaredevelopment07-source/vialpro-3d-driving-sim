// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { estimateSceneDrawCalls } from '../core/graphics/SceneLayout';
import { HUD_SYNC_INTERVAL_MS, useVialStore } from '../store/useVialStore';
import { AppShell } from '../components/layout/AppShell';
import type { VehicleCategory } from '../types';

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('M9 — Auditoría de Rendimiento (60 FPS), dispose() WebGL, Hardening Vercel y Flujo E2E', () => {
  beforeEach(() => {
    useVialStore.setState({
      activeSection: 'simulador',
      selectedVehicleId: 'sedan-corolla',
      payloadKg: 0,
      timeOfDay: 'day',
      weather: 'dry',
      cameraMode: 'third_person',
      controlMode: 'manual',
      wheelCalibratorOpen: false,
      officialExamMode: false,
      officialExamStage: null,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('1. Presupuesto 60 FPS (< 150 DC) en peor escenario para los 4 arquetipos y throttle HUD >= 65 ms', () => {
    const categories: VehicleCategory[] = ['sedan', 'suv', 'pickup', 'motorcycle'];
    for (const category of categories) {
      const dc = estimateSceneDrawCalls({
        category,
        rain: true,
        shadows: true,
        mirrors: true,
        traffic: true,
      });
      expect(dc).toBeGreaterThan(20);
      expect(dc).toBeLessThan(150);
    }
    expect(HUD_SYNC_INTERVAL_MS).toBeGreaterThanOrEqual(65);
  });

  it('2. Auditoría estática de dispose() WebGL, Lightformer procedural y cero activos externos en runtime', () => {
    const filesToAudit = [
      'src/components/simulator/WorldScene.tsx',
      'src/components/simulator/VehicleRig.tsx',
      'src/components/simulator/TrafficAgents3D.tsx',
      'src/components/simulator/WeatherLighting.tsx',
      'src/components/simulator/CameraAndMirrors.tsx',
      'src/components/simulator/SimulatorViewport.tsx',
      'src/components/simulator/InspectionLabView.tsx',
      'src/components/debrief/DebriefView.tsx',
      'src/core/graphics/ProceduralPBR.ts',
    ];

    const imperativeAllocRegex =
      /new THREE\.(Box|Cylinder|Plane|Sphere|Cone|Dodecahedron|Ring|Buffer)Geometry|new THREE\.(MeshBasic|MeshStandard|LineBasic)Material|createProceduralPbrSet\(/;
    const externalUrlRegex =
      /https?:\/\/[^\s'"`)]+\.(glb|gltf|hdr|exr|mp3|wav|ogg)|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com/i;

    for (const rel of filesToAudit) {
      const code = readProjectFile(rel);
      if (imperativeAllocRegex.test(code)) {
        expect(code, `${rel} crea recursos Three.js imperativos y debe liberar con .dispose()`).toMatch(
          /\.dispose\(/
        );
      }
      expect(code, `${rel} no debe referenciar activos externos en runtime`).not.toMatch(
        externalUrlRegex
      );
      expect(code, `${rel} no debe usar <Environment preset=...> remoto`).not.toMatch(
        /<Environment[^>]*\bpreset\s*=/
      );
    }

    const indexHtml = readProjectFile('index.html');
    expect(indexHtml).not.toMatch(externalUrlRegex);

    const viewportCode = readProjectFile('src/components/simulator/SimulatorViewport.tsx');
    expect(viewportCode).toContain('<PerformanceMonitor');

    const weatherCode = readProjectFile('src/components/simulator/WeatherLighting.tsx');
    expect(weatherCode).toMatch(/<Environment[\s\S]*frames=\{preset\.envFrames\}[\s\S]*resolution=\{preset\.envResolution\}/);
  });

  it('3. Auditoría de hardening Vercel y presencia en disco de entregables clave M0–M9', () => {
    const vj = JSON.parse(readProjectFile('vercel.json')) as {
      headers: { source: string; headers: { key: string; value: string }[] }[];
      rewrites: { source: string; destination: string; statusCode?: number }[];
    };

    const spaIdx = vj.rewrites.findIndex(
      (r) => r.source === '/(.*)' && r.destination === '/index.html'
    );
    const envIdx = vj.rewrites.findIndex(
      (r) => r.statusCode === 404 && r.source.includes('.env')
    );
    const gitIdx = vj.rewrites.findIndex(
      (r) => r.statusCode === 404 && r.source.includes('.git')
    );
    const stateIdx = vj.rewrites.findIndex(
      (r) => r.statusCode === 404 && r.source.includes('.project-state')
    );

    expect(spaIdx).toBeGreaterThan(-1);
    expect(envIdx).toBeGreaterThanOrEqual(0);
    expect(gitIdx).toBeGreaterThanOrEqual(0);
    expect(stateIdx).toBeGreaterThanOrEqual(0);
    expect(envIdx).toBeLessThan(spaIdx);
    expect(gitIdx).toBeLessThan(spaIdx);
    expect(stateIdx).toBeLessThan(spaIdx);

    const headerMap = new Map(
      (vj.headers[0]?.headers ?? []).map((h) => [h.key.toLowerCase(), h.value])
    );
    expect(headerMap.get('x-content-type-options')).toBe('nosniff');
    expect(headerMap.get('x-frame-options')).toBe('DENY');
    expect(headerMap.get('referrer-policy')).toBe('strict-origin-when-cross-origin');

    const keyDeliverables = [
      'public/404.html',
      'src/data/vehicles.ts',
      'src/data/missions.ts',
      'src/data/curriculum.ts',
      'src/data/inspections.ts',
      'src/core/physics/FourWheelDynamics.ts',
      'src/core/physics/MotorcycleDynamics.ts',
      'src/core/traffic/IdmMobilSolver.ts',
      'src/core/evaluation/DrivingAuditor.ts',
      'src/core/graphics/ProceduralPBR.ts',
      'src/core/audio/SoundEngine.ts',
      'src/core/input/WheelCalibrator.ts',
      'src/core/replay/ReplayRecorder.ts',
      'src/core/persistence/ProgressRepository.ts',
      'src/core/reports/CertificateGenerator.ts',
      'src/components/dashboard/DashboardView.tsx',
      'src/components/classroom/VirtualClassroom.tsx',
      'src/components/simulator/InspectionLabView.tsx',
      'src/components/debrief/DebriefView.tsx',
      'src/components/certification/CertificationCenter.tsx',
      'src/components/simulator/WheelCalibratorModal.tsx',
    ];
    for (const rel of keyDeliverables) {
      expect(fs.existsSync(path.join(ROOT, rel)), `Falta entregable: ${rel}`).toBe(true);
    }
  });

  it('4. Recorrido E2E completo: Panel -> Aula -> Inspección -> Simulador (5 perfiles + noche/lluvia) -> Replay 3D -> Certificación/PDF + Calibrador', async () => {
    const { container } = render(React.createElement(AppShell));

    // Header de una sola fila (flex-nowrap, sin flex-wrap)
    const headerRow = container.querySelector('header > div');
    expect(headerRow).not.toBeNull();
    expect(headerRow?.className).toContain('flex-nowrap');
    expect(headerRow?.className).not.toContain('flex-wrap');

    // 1. Panel (DashboardView)
    fireEvent.click(container.querySelector('#nav-dashboard')!);
    expect(screen.getByTestId('dashboard-view')).toBeTruthy();
    expect(screen.getByTestId('production-audit-card')).toBeTruthy();

    // 2. Dashboard -> Aula Virtual
    fireEvent.click(container.querySelector('#dash-open-aula')!);
    expect(screen.getByTestId('virtual-classroom')).toBeTruthy();

    // 3. Inspección Pre-Operacional 3D
    fireEvent.click(container.querySelector('#nav-inspeccion')!);
    expect(screen.getByTestId('inspection-lab-view')).toBeTruthy();

    // 4. Simulador 3D con los 5 perfiles OEM + noche + lluvia
    fireEvent.click(container.querySelector('#nav-simulador')!);
    expect(screen.getByTestId('driving-hud')).toBeTruthy();
    expect(screen.getByTestId('tactical-minimap')).toBeTruthy();

    fireEvent.click(container.querySelector('#vehicle-sedan-corolla')!);
    fireEvent.click(container.querySelector('#vehicle-suv-rav4')!);
    fireEvent.click(container.querySelector('#vehicle-pickup-hilux')!);
    fireEvent.click(container.querySelector('#payload-850')!);
    expect(useVialStore.getState().hud.ssf).toBeCloseTo(0.99, 2);

    fireEvent.click(container.querySelector('#vehicle-pickup-chevy')!);
    fireEvent.click(container.querySelector('#vehicle-moto-cb300r')!);
    fireEvent.click(container.querySelector('#time-night')!);
    fireEvent.click(container.querySelector('#weather-toggle')!);
    expect(useVialStore.getState().timeOfDay).toBe('night');
    expect(useVialStore.getState().weather).toBe('rain');
    expect(screen.getByTestId('moto-kamm-gauge')).toBeTruthy();

    // 5. Replay 3D y Debriefing
    fireEvent.click(container.querySelector('#nav-debrief')!);
    expect(screen.getByTestId('debrief-view')).toBeTruthy();

    // 6. Centro de Certificación -> Constancia / PDF
    fireEvent.click(container.querySelector('#nav-certificacion')!);
    expect(screen.getByTestId('certification-center')).toBeTruthy();
    fireEvent.click(container.querySelector('#cert-tab-report')!);
    expect(screen.getByTestId('certificate-preview-sheet')).toBeTruthy();

    // 7. Modal Calibrador de Volante / Mando desde header
    fireEvent.click(container.querySelector('#open-wheel-calibrator-btn')!);
    expect(screen.getByTestId('wheel-calibrator-modal')).toBeTruthy();
    fireEvent.click(container.querySelector('#close-wheel-calibrator-btn')!);
    await waitFor(() => {
      expect(screen.queryByTestId('wheel-calibrator-modal')).toBeNull();
    });
  });
});
