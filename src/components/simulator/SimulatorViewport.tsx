import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, addAfterEffect, addEffect, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Box, Cpu, Gauge } from 'lucide-react';
import type { VehicleId } from '../../types';
import { VEHICLES } from '../../data/vehicles';
import { SoundEngine } from '../../core/audio/SoundEngine';
import { dprFromPerformanceFactor } from '../../core/graphics/CameraMath';
import { InputManager } from '../../core/input/InputManager';
import { globalSimController } from '../../core/sim/LiveSimController';
import { BOOTSTRAP_VEHICLE_PROFILES, liveSimState } from '../../core/sim/liveSimState';
import { useVialStore } from '../../store/useVialStore';
import { detectWebGLSupport } from '../../utils/webglSupport';
import { CameraAndMirrors } from './CameraAndMirrors';
import { TrafficAgents3D } from './TrafficAgents3D';
import { VehicleRig } from './VehicleRig';
import { WeatherLighting } from './WeatherLighting';
import { WorldScene } from './WorldScene';

interface ErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Degradación limpia al panel técnico sin propagar excepciones de render WebGL.
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/**
 * Ejecuta el lazo de simulación (InputManager -> LiveSimController 240 Hz -> SoundEngine opcional)
 * fuera de React state para sostener 60 FPS sin renders por frame.
 */
function SimulationRunner() {
  const controlMode = useVialStore((s) => s.controlMode);
  const audioEnabled = useVialStore((s) => s.audioEnabled);
  const weather = useVialStore((s) => s.weather);
  const wheelProfile = useVialStore((s) => s.wheelProfile);
  const setControlMode = useVialStore((s) => s.setControlMode);

  const inputRef = useRef<InputManager | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);

  useEffect(() => {
    const manager = new InputManager(useVialStore.getState().wheelProfile);
    inputRef.current = manager;

    const isEditable = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return;
      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
      }
      manager.setKeyDown(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      manager.setKeyUp(e.code);
    };

    const onBlur = () => {
      manager.clearKeys();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    inputRef.current?.setCalibrationProfile(wheelProfile);
  }, [wheelProfile]);

  // Audio Web Audio API se inicializa únicamente tras activación explícita del usuario
  useEffect(() => {
    if (audioEnabled) {
      if (!soundRef.current) {
        const eng = new SoundEngine();
        eng.init();
        soundRef.current = eng;
      }
    } else if (soundRef.current) {
      soundRef.current.dispose();
      soundRef.current = null;
    }
  }, [audioEnabled]);

  useEffect(() => {
    return () => {
      if (soundRef.current) {
        soundRef.current.dispose();
        soundRef.current = null;
      }
    };
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(0.05, Math.max(0, delta));
    const manager = inputRef.current;
    if (!manager) return;

    const inputFrame = manager.step(dt);
    let activeMode = controlMode;
    if (
      activeMode === 'autopilot' &&
      (inputFrame.throttle > 0.2 ||
        inputFrame.brake > 0.2 ||
        Math.abs(inputFrame.steer) > 0.2 ||
        inputFrame.shiftUpPressed ||
        inputFrame.shiftDownPressed)
    ) {
      activeMode = 'manual';
      setControlMode('manual');
    }

    globalSimController.step(dt, inputFrame, activeMode);

    if (audioEnabled && soundRef.current) {
      const spec = VEHICLES[liveSimState.vehicleId];
      soundRef.current.update(
        {
          rpm: liveSimState.rpm,
          idleRpm: spec.idleRpm,
          redlineRpm: spec.redlineRpm,
          cylinders: spec.cylinders,
          soundProfile: spec.soundProfile,
          throttle: liveSimState.throttle,
          engineRunning: liveSimState.engineRunning,
          stalled: liveSimState.stalled,
          speedMs: liveSimState.speedKmh / 3.6,
          kammUsageRatio: liveSimState.kammUsageRatio,
          surfaceType: liveSimState.surface,
          weather,
          turnSignalActive: liveSimState.turnSignal !== 'none',
          hornActive: inputFrame.hornActive,
        },
        dt
      );
    }
  });

  return null;
}

/**
 * Mide los draw calls reales del frame completo (sombras + pase principal + retrovisor FBO)
 * desactivando autoReset y reiniciando/leyendo mediante addEffect y addAfterEffect.
 */
function SceneTelemetry() {
  const syncHudFromLiveState = useVialStore((s) => s.syncHudFromLiveState);
  const { gl } = useThree();

  useEffect(() => {
    const prevAutoReset = gl.info.autoReset;
    gl.info.autoReset = false;
    const unsubBefore = addEffect(() => {
      gl.info.reset();
    });
    const unsubAfter = addAfterEffect(() => {
      liveSimState.drawCalls = gl.info.render.calls;
      liveSimState.dpr = gl.getPixelRatio();
    });
    return () => {
      unsubBefore();
      unsubAfter();
      gl.info.autoReset = prevAutoReset;
    };
  }, [gl]);

  useFrame((_, delta) => {
    liveSimState.fps = delta > 0 ? Math.min(120, Math.round(1 / delta)) : 60;
    syncHudFromLiveState(performance.now());
  });

  return null;
}

function DegradedWebGLFallback({
  vehicleId,
  payloadKg,
}: {
  vehicleId: VehicleId;
  payloadKg: number;
}) {
  const profile = BOOTSTRAP_VEHICLE_PROFILES[vehicleId];
  return (
    <div
      data-testid="webgl-fallback"
      className="flex h-full min-h-[320px] flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-900/90 p-6 text-center"
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-sky-500/30 bg-sky-500/10 text-sky-400">
        <Box className="h-6 w-6" />
      </div>
      <h2 className="text-base font-semibold text-slate-100">
        Simulador 3D — modo degradado sin WebGL — {profile.oemRef}
      </h2>
      <p className="mt-1 max-w-md text-sm text-slate-400">
        El entorno actual no expone contexto WebGL2/WebGL. El motor físico 240 Hz,
        el tráfico IA IDM/MOBIL, el HUD y el minimapa táctico permanecen operativos.
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-3 text-xs text-slate-300 tabular-nums">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1">
          <Gauge className="h-3.5 w-3.5 text-sky-400" />
          Batalla {profile.wheelbaseM.toFixed(3)} m
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1">
          <Cpu className="h-3.5 w-3.5 text-emerald-400" />
          Carga {payloadKg} kg
        </span>
      </div>
    </div>
  );
}

export function SimulatorViewport() {
  const selectedVehicleId = useVialStore((s) => s.selectedVehicleId);
  const payloadKg = useVialStore((s) => s.payloadKg);
  const [dpr, setDpr] = useState(1.25);

  const webglAvailable = useMemo(() => detectWebGLSupport(), []);

  const fallback = (
    <DegradedWebGLFallback vehicleId={selectedVehicleId} payloadKg={payloadKg} />
  );

  if (!webglAvailable) {
    return fallback;
  }

  return (
    <CanvasErrorBoundary fallback={fallback}>
      <div className="relative h-full min-h-[340px] w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
        <Canvas
          shadows
          dpr={[0.85, Math.min(1.5, dpr)]}
          camera={{ position: [-52, 5.2, 120], fov: 50, near: 0.1, far: 600 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <PerformanceMonitor
            onChange={({ factor }) => {
              setDpr(dprFromPerformanceFactor(factor));
            }}
          />
          <SimulationRunner />
          <SceneTelemetry />
          <WeatherLighting />
          <WorldScene />
          <TrafficAgents3D />
          <VehicleRig />
          <CameraAndMirrors />
        </Canvas>
      </div>
    </CanvasErrorBoundary>
  );
}
