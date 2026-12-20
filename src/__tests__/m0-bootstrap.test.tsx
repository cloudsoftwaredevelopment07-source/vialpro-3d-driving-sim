import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import * as THREE from 'three';
import * as R3FRapier from '@react-three/rapier';
import { App } from '../App';
import { checkIndexedDbReady } from '../core/persistence/dbHealth';
import {
  liveSimState,
  resetLiveSimState,
} from '../core/sim/liveSimState';
import { HUD_SYNC_INTERVAL_MS, useVialStore } from '../store/useVialStore';

const REPO_ROOT = process.cwd();

describe('M0 — Bootstrap, Harness Persistente y Config Vercel', () => {
  beforeEach(() => {
    resetLiveSimState('sedan-corolla', 0);
    useVialStore.setState({
      activeSection: 'simulador',
      selectedVehicleId: 'sedan-corolla',
      payloadKg: 0,
      driveMode: 'FWD',
      timeOfDay: 'day',
      weather: 'dry',
      lastHudSyncMs: 0,
    });
  });

  it('1. Verifica harness persistente, CONTRACT.md, AGENTS.md y grafo de 10 hitos M0–M9', () => {
    const agentsText = fs.readFileSync(path.join(REPO_ROOT, 'AGENTS.md'), 'utf8');
    const contractText = fs.readFileSync(
      path.join(REPO_ROOT, '.project-state/CONTRACT.md'),
      'utf8'
    );
    const featureListRaw = fs.readFileSync(
      path.join(REPO_ROOT, '.project-state/FEATURE_LIST.json'),
      'utf8'
    );
    const featureList = JSON.parse(featureListRaw) as {
      milestones: { id: string; status: string; dependencies: string[] }[];
    };

    expect(agentsText).toContain('VialPro 3D');
    expect(contractText).toContain('1.14');
    expect(contractText).toContain('0.99');
    expect(contractText).toContain('circuito_cerrado');
    expect(contractText).toContain('circulacion_abierta');

    const ids = featureList.milestones.map((m) => m.id);
    expect(ids).toEqual(['M0', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9']);

    const knownIds = new Set(ids);
    for (const m of featureList.milestones) {
      for (const dep of m.dependencies) {
        expect(knownIds.has(dep)).toBe(true);
      }
    }
  });

  it('2. Verifica hardening de vercel.json (bloqueo 404 a .env y .git antes del SPA rewrite)', () => {
    const vercelRaw = fs.readFileSync(path.join(REPO_ROOT, 'vercel.json'), 'utf8');
    const vercel = JSON.parse(vercelRaw) as {
      rewrites: { source: string; destination: string; statusCode?: number }[];
    };

    const spaIdx = vercel.rewrites.findIndex(
      (r) => r.source === '/(.*)' && r.destination === '/index.html'
    );
    const envIdx = vercel.rewrites.findIndex(
      (r) => r.statusCode === 404 && r.source.includes('.env')
    );
    const gitIdx = vercel.rewrites.findIndex(
      (r) => r.statusCode === 404 && r.source.includes('.git')
    );

    expect(spaIdx).toBeGreaterThan(-1);
    expect(envIdx).toBeGreaterThan(-1);
    expect(gitIdx).toBeGreaterThan(-1);
    expect(envIdx).toBeLessThan(spaIdx);
    expect(gitIdx).toBeLessThan(spaIdx);
  });

  it('3. Garantiza desacoplamiento liveSimState (60/240 Hz) vs throttle Zustand (~15 Hz)', () => {
    expect(HUD_SYNC_INTERVAL_MS).toBeGreaterThanOrEqual(65);
    expect(HUD_SYNC_INTERVAL_MS).toBeLessThanOrEqual(80);

    let notifications = 0;
    const unsubscribe = useVialStore.subscribe(() => {
      notifications += 1;
    });

    try {
      liveSimState.rpm = 1850;
      const sync1 = useVialStore.getState().syncHudFromLiveState(100);
      expect(sync1).toBe(true);
      expect(notifications).toBe(1);
      expect(useVialStore.getState().hud.rpm).toBe(1850);

      // Frames intermedios a 60 Hz (16 ms) deben ignorarse por throttle
      liveSimState.rpm = 2100;
      expect(useVialStore.getState().syncHudFromLiveState(116)).toBe(false);
      liveSimState.rpm = 2250;
      expect(useVialStore.getState().syncHudFromLiveState(132)).toBe(false);
      liveSimState.rpm = 2400;
      expect(useVialStore.getState().syncHudFromLiveState(148)).toBe(false);
      expect(notifications).toBe(1);
      expect(useVialStore.getState().hud.rpm).toBe(1850);

      // Al superar >= 66 ms, Zustand actualiza exactamente una vez
      const sync2 = useVialStore.getState().syncHudFromLiveState(170);
      expect(sync2).toBe(true);
      expect(notifications).toBe(2);
      expect(useVialStore.getState().hud.rpm).toBe(2400);
    } finally {
      unsubscribe();
    }
  });

  it('4. Verifica Three.js InstancedMesh, exportaciones @react-three/rapier y Dexie IndexedDB', async () => {
    const geom = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial();
    const instanced = new THREE.InstancedMesh(geom, mat, 10);
    expect(instanced.count).toBe(10);
    geom.dispose();
    mat.dispose();

    expect(R3FRapier.Physics).toBeDefined();
    expect(R3FRapier.RigidBody).toBeDefined();

    const health = await checkIndexedDbReady();
    expect(health.ready).toBe(true);
    expect(health.schemaVersion).toBe(1);
    expect(health.lastCheckedAtIso).not.toBeNull();
  });

  it('5. Renderiza AppShell con los 5 arquetipos calibrados y actualiza SSF al cargar Hilux +850 kg', async () => {
    render(React.createElement(App));

    expect(screen.getByRole('heading', { name: 'VialPro 3D' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Toyota Corolla 2\.0L/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Toyota RAV4 2\.5L AWD/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Toyota Hilux Doble Cabina 2\.8D/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chevrolet Colorado Crew Cab 2\.7T/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Honda CB300R ABS/i })).toBeInTheDocument();
    expect(screen.getByTestId('webgl-fallback')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Toyota Hilux Doble Cabina 2.8D/i }));
    await waitFor(() => {
      expect(useVialStore.getState().selectedVehicleId).toBe('pickup-hilux');
      expect(useVialStore.getState().hud.ssf).toBeCloseTo(1.14, 2);
    });

    fireEvent.click(screen.getByRole('button', { name: '+850 kg' }));
    await waitFor(() => {
      expect(useVialStore.getState().payloadKg).toBe(850);
      expect(useVialStore.getState().hud.ssf).toBeCloseTo(0.99, 2);
    });
  });
});
