import React, { useEffect, useMemo, useState } from 'react';
import { Canvas, addAfterEffect, addEffect, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Box, Cpu, Gauge } from 'lucide-react';
import type { VehicleId } from '../../types';
import { dprFromPerformanceFactor } from '../../core/graphics/CameraMath';
import { BOOTSTRAP_VEHICLE_PROFILES, liveSimState } from '../../core/sim/liveSimState';
import { useVialStore } from '../../store/useVialStore';
import { detectWebGLSupport } from '../../utils/webglSupport';
import { CameraAndMirrors } from './CameraAndMirrors';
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
        El entorno actual no expone contexto WebGL2/WebGL. El motor de estado mutable,
        Zustand a 15 Hz y los módulos procedurales permanecen operativos.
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
          camera={{ position: [-60, 6, 100], fov: 55, near: 0.1, far: 600 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <PerformanceMonitor
            onChange={({ factor }) => {
              setDpr(dprFromPerformanceFactor(factor));
            }}
          />
          <SceneTelemetry />
          <WeatherLighting />
          <WorldScene />
          <VehicleRig />
          <CameraAndMirrors />
        </Canvas>
      </div>
    </CanvasErrorBoundary>
  );
}
