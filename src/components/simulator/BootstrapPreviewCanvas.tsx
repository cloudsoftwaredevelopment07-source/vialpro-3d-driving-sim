import React, { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei';
import { Box, Cpu, Gauge } from 'lucide-react';
import type { TimeOfDay, VehicleId, WeatherCondition } from '../../types';
import {
  BOOTSTRAP_VEHICLE_PROFILES,
  liveSimState,
  stepPreviewIdleTelemetry,
} from '../../core/sim/liveSimState';
import { useVialStore } from '../../store/useVialStore';
import { detectWebGLSupport } from '../../utils/webglSupport';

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
    // Se degrada limpiamente al panel técnico sin propagar errores de render.
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function InstancedPylons() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = 16;

  React.useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const radius = 5.2;
      dummy.position.set(Math.cos(angle) * radius, 0.24, Math.sin(angle) * radius);
      dummy.rotation.set(0, -angle, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} receiveShadow castShadow={false}>
      <cylinderGeometry args={[0.045, 0.08, 0.48, 8]} />
      <meshStandardMaterial color="#f59e0b" roughness={0.55} metalness={0.1} />
    </instancedMesh>
  );
}

function VehicleCalibrationRig({
  vehicleId,
  payloadKg,
}: {
  vehicleId: VehicleId;
  payloadKg: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const syncHudFromLiveState = useVialStore((s) => s.syncHudFromLiveState);
  const profile = BOOTSTRAP_VEHICLE_PROFILES[vehicleId];

  useFrame((state, delta) => {
    stepPreviewIdleTelemetry(delta);
    liveSimState.fps = delta > 0 ? Math.min(120, Math.round(1 / delta)) : 60;
    liveSimState.drawCalls = state.gl.info.render.calls;
    liveSimState.dpr = state.viewport.dpr;

    if (groupRef.current) {
      groupRef.current.rotation.y = liveSimState.yawRad;
    }
    if (bodyRef.current) {
      bodyRef.current.rotation.z = liveSimState.rollRad;
      bodyRef.current.rotation.x = liveSimState.pitchRad;
      bodyRef.current.position.y =
        profile.category === 'motorcycle' ? 0 : -liveSimState.rearSquatM * 0.45;
    }

    syncHudFromLiveState(performance.now());
  });

  if (profile.category === 'motorcycle') {
    return (
      <group ref={groupRef} position={[0, 0.02, 0]}>
        <group ref={bodyRef}>
          {/* Rueda trasera */}
          <mesh position={[-0.68, 0.31, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.31, 0.31, 0.15, 24]} />
            <meshStandardMaterial color="#1e293b" roughness={0.85} />
          </mesh>
          {/* Rueda delantera */}
          <mesh position={[0.68, 0.31, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.31, 0.31, 0.11, 24]} />
            <meshStandardMaterial color="#1e293b" roughness={0.85} />
          </mesh>
          {/* Chasis y motor */}
          <mesh position={[-0.04, 0.62, 0]} castShadow>
            <boxGeometry args={[0.92, 0.38, 0.28]} />
            <meshStandardMaterial color="#334155" metalness={0.45} roughness={0.42} />
          </mesh>
          {/* Depósito y colín */}
          <mesh position={[0.14, 0.9, 0]} castShadow>
            <boxGeometry args={[0.58, 0.24, 0.34]} />
            <meshStandardMaterial color={profile.accentHex} metalness={0.5} roughness={0.28} />
          </mesh>
          {/* Horquilla con rake ~24.7° */}
          <mesh position={[0.52, 0.68, 0]} rotation={[0, 0, 0.43]} castShadow>
            <cylinderGeometry args={[0.045, 0.045, 0.72, 12]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.22} />
          </mesh>
          {/* Manillar */}
          <mesh position={[0.34, 1.0, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.024, 0.024, 0.74, 12]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.6} roughness={0.35} />
          </mesh>
          {/* Faro delantero */}
          <mesh position={[0.52, 0.88, 0]}>
            <cylinderGeometry args={[0.09, 0.09, 0.1, 16]} />
            <meshStandardMaterial color="#f8fafc" emissive="#e0f2fe" emissiveIntensity={1.2} />
          </mesh>
        </group>
      </group>
    );
  }

  const isPickup = profile.category === 'pickup';
  const isSuv = profile.category === 'suv';
  const maxPayload = profile.payloadOptionsKg[profile.payloadOptionsKg.length - 1] ?? 0;
  const loadRatio = maxPayload > 0 ? payloadKg / maxPayload : 0;
  const wheelY = isPickup ? 0.38 : isSuv ? 0.35 : 0.31;
  const halfTrack = profile.trackWidthM / 2;
  const halfWb = profile.wheelbaseM / 2;

  return (
    <group ref={groupRef} position={[0, 0.02, 0]}>
      <group ref={bodyRef}>
        {/* Carrocería inferior */}
        <mesh position={[0, wheelY + profile.heightM * 0.22, 0]} castShadow receiveShadow>
          <boxGeometry args={[profile.lengthM * 0.86, profile.heightM * 0.34, profile.widthM * 0.96]} />
          <meshStandardMaterial color={profile.accentHex} metalness={0.48} roughness={0.32} />
        </mesh>

        {/* Cabina */}
        <mesh
          position={[isPickup ? 0.42 : -0.1, wheelY + profile.heightM * 0.52, 0]}
          castShadow
        >
          <boxGeometry
            args={[
              isPickup ? profile.lengthM * 0.42 : profile.lengthM * 0.54,
              profile.heightM * 0.34,
              profile.widthM * 0.84,
            ]}
          />
          <meshStandardMaterial color="#1e293b" metalness={0.25} roughness={0.2} />
        </mesh>

        {/* Batea y carga variable en Pick-Up */}
        {isPickup && loadRatio > 0 && (
          <mesh position={[-profile.lengthM * 0.26, wheelY + profile.heightM * 0.44 + loadRatio * 0.14, 0]} castShadow>
            <boxGeometry args={[1.25, 0.22 + loadRatio * 0.28, profile.widthM * 0.72]} />
            <meshStandardMaterial color="#78716c" roughness={0.85} metalness={0.12} />
          </mesh>
        )}

        {/* Ópticas delanteras */}
        <mesh position={[profile.lengthM * 0.435, wheelY + profile.heightM * 0.24, profile.widthM * 0.3]}>
          <boxGeometry args={[0.08, 0.14, 0.32]} />
          <meshStandardMaterial color="#f8fafc" emissive="#bae6fd" emissiveIntensity={1.1} />
        </mesh>
        <mesh position={[profile.lengthM * 0.435, wheelY + profile.heightM * 0.24, -profile.widthM * 0.3]}>
          <boxGeometry args={[0.08, 0.14, 0.32]} />
          <meshStandardMaterial color="#f8fafc" emissive="#bae6fd" emissiveIntensity={1.1} />
        </mesh>
      </group>

      {/* 4 ruedas */}
      {[
        [halfWb, wheelY, halfTrack],
        [halfWb, wheelY, -halfTrack],
        [-halfWb, wheelY, halfTrack],
        [-halfWb, wheelY, -halfTrack],
      ].map(([wx, wy, wz], idx) => (
        <mesh key={idx} position={[wx ?? 0, wy ?? 0.32, wz ?? 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[wheelY, wheelY, 0.24, 24]} />
          <meshStandardMaterial color="#0f172a" roughness={0.88} metalness={0.08} />
        </mesh>
      ))}
    </group>
  );
}

function LightingRig({
  timeOfDay,
  weather,
}: {
  timeOfDay: TimeOfDay;
  weather: WeatherCondition;
}) {
  const skyBg =
    timeOfDay === 'night' ? '#020617' : timeOfDay === 'sunset' ? '#1e1b2e' : '#0b1426';
  const dirColor =
    timeOfDay === 'night' ? '#93c5fd' : timeOfDay === 'sunset' ? '#fdba74' : '#f8fafc';
  const dirIntensity =
    weather === 'rain'
      ? timeOfDay === 'night'
        ? 0.55
        : 1.05
      : timeOfDay === 'night'
        ? 0.75
        : 2.1;

  return (
    <>
      <color attach="background" args={[skyBg]} />
      <fog attach="fog" args={[skyBg, 10, 26]} />
      <ambientLight intensity={timeOfDay === 'night' ? 0.35 : 0.55} />
      <directionalLight
        position={[6, 9, 5]}
        intensity={dirIntensity}
        color={dirColor}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={24}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
      />
      {/* Environment 100% procedural con Lightformer (sin HDR externos) */}
      <Environment frames={1} resolution={256}>
        <Lightformer
          form="rect"
          intensity={timeOfDay === 'night' ? 0.7 : 2.2}
          color={timeOfDay === 'sunset' ? '#fb923c' : '#e0f2fe'}
          scale={[14, 14, 1]}
          position={[0, 7, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="ring"
          intensity={1.1}
          color="#38bdf8"
          scale={[10, 10, 1]}
          position={[6, 3, 6]}
          rotation={[0, -Math.PI / 4, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.65}
          color="#334155"
          scale={[16, 16, 1]}
          position={[0, -3, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </Environment>
    </>
  );
}

function CalibrationFallbackPanel({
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
        Banco de Calibración 3D Offline — {profile.oemRef}
      </h2>
      <p className="mt-1 max-w-md text-sm text-slate-400">
        El entorno actual no expone contexto WebGL2/WebGL. El motor de estado mutable,
        Zustand a 15 Hz y la configuración de activos procedurales están operativos.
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

export function BootstrapPreviewCanvas() {
  const selectedVehicleId = useVialStore((s) => s.selectedVehicleId);
  const payloadKg = useVialStore((s) => s.payloadKg);
  const timeOfDay = useVialStore((s) => s.timeOfDay);
  const weather = useVialStore((s) => s.weather);
  const [dpr, setDpr] = useState(1.25);

  const webglAvailable = useMemo(() => detectWebGLSupport(), []);

  const fallback = (
    <CalibrationFallbackPanel vehicleId={selectedVehicleId} payloadKg={payloadKg} />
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
          camera={{ position: [5.4, 2.55, 5.2], fov: 40 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <PerformanceMonitor
            onChange={({ factor }) => {
              const target = 0.85 + factor * 0.65;
              setDpr(Number(Math.min(1.5, Math.max(0.85, target)).toFixed(2)));
            }}
          />
          <LightingRig timeOfDay={timeOfDay} weather={weather} />

          {/* Plataforma circular de calibración procedural */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
            <circleGeometry args={[5.8, 48]} />
            <meshStandardMaterial
              color={weather === 'rain' ? '#1e293b' : '#1f2937'}
              roughness={weather === 'rain' ? 0.25 : 0.82}
              metalness={weather === 'rain' ? 0.18 : 0.04}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]}>
            <ringGeometry args={[4.55, 4.72, 48]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.65} />
          </mesh>
          <gridHelper args={[24, 24, '#334155', '#0f172a']} position={[0, -0.01, 0]} />

          <InstancedPylons />
          <VehicleCalibrationRig vehicleId={selectedVehicleId} payloadKg={payloadKg} />
        </Canvas>
      </div>
    </CanvasErrorBoundary>
  );
}
