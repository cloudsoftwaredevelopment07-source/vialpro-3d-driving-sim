import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  Activity,
  AlertTriangle,
  Award,
  Camera,
  CheckCircle2,
  Compass,
  Database,
  GraduationCap,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type {
  CameraMode,
  ReplayFrameSample,
  ReplayPackage,
  ReplayPinEvent,
  ReplaySessionMeta,
} from '../../types';
import { REPLAY_FLOATS_PER_FRAME } from '../../types/replay';
import {
  REPLAY_CHANNEL,
  createReferenceReplayCatalog,
  generateDiagnosticRecommendations,
  sampleReplayAtTime,
} from '../../core/replay/ReplayRecorder';
import { progressRepository } from '../../core/persistence/ProgressRepository';
import { globalSimController } from '../../core/sim/LiveSimController';
import {
  BOOTSTRAP_VEHICLE_PROFILES,
  liveSimState,
} from '../../core/sim/liveSimState';
import { useVialStore, HUD_SYNC_INTERVAL_MS } from '../../store/useVialStore';
import { detectWebGLSupport } from '../../utils/webglSupport';
import { CameraAndMirrors } from '../simulator/CameraAndMirrors';
import { VehicleRig } from '../simulator/VehicleRig';
import { WeatherLighting } from '../simulator/WeatherLighting';
import { WorldScene } from '../simulator/WorldScene';

const CAMERA_MODES: readonly { id: CameraMode; label: string; motoLabel?: string }[] = [
  { id: 'third_person', label: '3ª Persona' },
  { id: 'hood', label: 'Capó', motoLabel: 'Depósito' },
  { id: 'cockpit', label: 'Cabina', motoLabel: 'Casco' },
  { id: 'top_down', label: 'Cenital' },
  { id: 'orbit', label: 'Órbita' },
];

const SPEED_OPTIONS = [0.5, 1, 2] as const;

const SEVERITY_STYLES: Record<ReplayPinEvent['severity'], string> = {
  E: 'border-rose-500/60 bg-rose-500/20 text-rose-200',
  D: 'border-amber-500/60 bg-amber-500/20 text-amber-200',
  L: 'border-sky-500/60 bg-sky-500/20 text-sky-200',
  SIF: 'border-fuchsia-500/60 bg-fuchsia-500/20 text-fuchsia-200',
};

const PIN_DOT_COLORS: Record<ReplayPinEvent['severity'], string> = {
  E: '#f43f5e',
  D: '#f59e0b',
  L: '#38bdf8',
  SIF: '#e879f9',
};

class ReplayCanvasErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

function applyReplaySampleToLiveState(
  pkg: ReplayPackage,
  sample: ReplayFrameSample
): void {
  const isMoto = pkg.meta.vehicleId === 'moto-cb300r';
  liveSimState.vehicleId = pkg.meta.vehicleId;
  liveSimState.payloadKg = pkg.meta.payloadKg;
  liveSimState.x = sample.x;
  liveSimState.y = sample.y;
  liveSimState.z = sample.z;
  liveSimState.yawRad = sample.yawRad;
  liveSimState.pitchRad = sample.pitchRad;
  liveSimState.rollRad = sample.rollRad;
  liveSimState.steeringRad = sample.steeringRad;
  liveSimState.speedKmh = sample.speedKmh;
  liveSimState.rpm = sample.rpm;
  liveSimState.gear = sample.gear;
  liveSimState.throttle = sample.throttle;
  liveSimState.frontBrake = sample.frontBrake;
  liveSimState.rearBrake = sample.rearBrake;
  liveSimState.clutch = sample.clutch;
  liveSimState.leanDeg = isMoto ? sample.ltrOrLean : 0;
  liveSimState.ltr = isMoto ? 0 : sample.ltrOrLean;
}

function ReplayTrajectoryLine({ pkg }: { pkg: ReplayPackage }) {
  const lineObject = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < pkg.meta.frameCount; i += 1) {
      const base = i * REPLAY_FLOATS_PER_FRAME;
      pts.push(
        new THREE.Vector3(
          pkg.frames[base + REPLAY_CHANNEL.X]!,
          pkg.frames[base + REPLAY_CHANNEL.Y]! + 0.08,
          pkg.frames[base + REPLAY_CHANNEL.Z]!
        )
      );
    }
    if (pts.length < 2) {
      pts.push(new THREE.Vector3(0, 0.08, 0), new THREE.Vector3(0.5, 0.08, 0));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: '#38bdf8' });
    return new THREE.Line(geo, mat);
  }, [pkg]);

  const pinGeo = useMemo(() => new THREE.SphereGeometry(0.42, 12, 12), []);
  const pinMats = useMemo(
    () => ({
      E: new THREE.MeshBasicMaterial({ color: '#f43f5e' }),
      D: new THREE.MeshBasicMaterial({ color: '#f59e0b' }),
      L: new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
      SIF: new THREE.MeshBasicMaterial({ color: '#e879f9' }),
    }),
    []
  );

  useEffect(() => {
    return () => {
      lineObject.geometry.dispose();
      (lineObject.material as THREE.Material).dispose();
    };
  }, [lineObject]);

  useEffect(() => {
    return () => {
      pinGeo.dispose();
      Object.values(pinMats).forEach((m) => m.dispose());
    };
  }, [pinGeo, pinMats]);

  return (
    <group>
      <primitive object={lineObject} />
      {pkg.meta.pins.map((pin) => {
        const base = pin.frameIndex * REPLAY_FLOATS_PER_FRAME;
        const px = pin.positionX ?? pkg.frames[base + REPLAY_CHANNEL.X] ?? 0;
        const py = (pkg.frames[base + REPLAY_CHANNEL.Y] ?? 0) + 1.05;
        const pz = pin.positionZ ?? pkg.frames[base + REPLAY_CHANNEL.Z] ?? 0;
        return (
          <mesh
            key={pin.id}
            position={[px, py, pz]}
            geometry={pinGeo}
            material={pinMats[pin.severity]}
          />
        );
      })}
    </group>
  );
}

function ReplayPlaybackRunner({
  pkg,
  isPlaying,
  playbackRate,
  timeRef,
  onSyncUiTime,
  onEnded,
}: {
  pkg: ReplayPackage;
  isPlaying: boolean;
  playbackRate: number;
  timeRef: React.MutableRefObject<number>;
  onSyncUiTime: (t: number) => void;
  onEnded: () => void;
}) {
  const lastSyncRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(0.05, Math.max(0, delta));
    const duration = Math.max(0.1, pkg.meta.durationS);
    if (isPlaying) {
      timeRef.current += dt * playbackRate;
      if (timeRef.current >= duration) {
        timeRef.current = duration;
        const endSample = sampleReplayAtTime(pkg.frames, pkg.meta.frameCount, duration);
        applyReplaySampleToLiveState(pkg, endSample);
        onSyncUiTime(duration);
        onEnded();
        return;
      }
    }
    const sample = sampleReplayAtTime(pkg.frames, pkg.meta.frameCount, timeRef.current);
    applyReplaySampleToLiveState(pkg, sample);

    const now = performance.now();
    if (now - lastSyncRef.current >= HUD_SYNC_INTERVAL_MS) {
      lastSyncRef.current = now;
      onSyncUiTime(timeRef.current);
    }
  });

  return null;
}

interface ChartSeries {
  label: string;
  color: string;
  points: { t: number; v: number }[];
}

function TelemetrySvgChart({
  title,
  unit,
  durationS,
  currentTimeS,
  minY,
  maxY,
  series,
  bandRange,
  onScrub,
}: {
  title: string;
  unit: string;
  durationS: number;
  currentTimeS: number;
  minY: number;
  maxY: number;
  series: readonly ChartSeries[];
  bandRange?: { low: number; high: number; label: string };
  onScrub: (timeS: number) => void;
}) {
  const width = 320;
  const height = 96;
  const padX = 8;
  const padY = 10;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const dur = Math.max(0.1, durationS);
  const spanY = Math.max(1e-3, maxY - minY);

  const mapX = (t: number) => padX + Math.min(1, Math.max(0, t / dur)) * innerW;
  const mapY = (v: number) =>
    padY + (1 - Math.min(1, Math.max(0, (v - minY) / spanY))) * innerH;

  const cursorX = mapX(currentTimeS);

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onScrub(ratio * dur);
  };

  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950/90 p-2.5">
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-slate-200">{title}</span>
        <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
          {series.map((s) => (
            <span key={s.label} className="inline-flex items-center gap-1">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              {s.label}
            </span>
          ))}
          <span className="text-slate-500">({unit})</span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[88px] w-full cursor-pointer select-none"
        role="img"
        aria-label={title}
        onClick={handleClick}
      >
        <line x1={padX} y1={padY} x2={width - padX} y2={padY} stroke="#1e293b" strokeWidth="1" />
        <line
          x1={padX}
          y1={padY + innerH / 2}
          x2={width - padX}
          y2={padY + innerH / 2}
          stroke="#1e293b"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={padY + innerH}
          x2={width - padX}
          y2={padY + innerH}
          stroke="#334155"
          strokeWidth="1"
        />

        {bandRange && (
          <rect
            x={padX}
            y={mapY(bandRange.high)}
            width={innerW}
            height={Math.max(2, mapY(bandRange.low) - mapY(bandRange.high))}
            fill="#f59e0b"
            fillOpacity={0.14}
          />
        )}

        {series.map((s) => {
          const d = s.points
            .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${mapX(p.t).toFixed(1)},${mapY(p.v).toFixed(1)}`)
            .join(' ');
          return (
            <path
              key={s.label}
              d={d}
              fill="none"
              stroke={s.color}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          );
        })}

        <line
          x1={cursorX}
          y1={padY - 2}
          x2={cursorX}
          y2={padY + innerH + 2}
          stroke="#f8fafc"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}

export function DebriefView() {
  const activeReplayId = useVialStore((s) => s.activeReplayId);
  const setActiveReplayId = useVialStore((s) => s.setActiveReplayId);
  const captureAndSaveActiveReplay = useVialStore((s) => s.captureAndSaveActiveReplay);
  const setActiveSection = useVialStore((s) => s.setActiveSection);
  const selectMission = useVialStore((s) => s.selectMission);

  const referenceCatalog = useMemo(() => createReferenceReplayCatalog(), []);
  const [savedMetas, setSavedMetas] = useState<ReplaySessionMeta[]>([]);
  const [selectedPkg, setSelectedPkg] = useState<ReplayPackage>(referenceCatalog[0]!);
  const [replayCamera, setReplayCamera] = useState<CameraMode>('third_person');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [uiTimeS, setUiTimeS] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const timeRef = useRef(0);
  const webglAvailable = useMemo(() => detectWebGLSupport(), []);

  const refreshSavedList = useCallback(async (): Promise<ReplaySessionMeta[]> => {
    try {
      const list = await progressRepository.listReplayMetas();
      setSavedMetas(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  const selectSessionById = useCallback(
    async (id: string) => {
      const refMatch = referenceCatalog.find((r) => r.meta.id === id);
      if (refMatch) {
        setSelectedPkg(refMatch);
        timeRef.current = 0;
        setUiTimeS(0);
        setIsPlaying(false);
        return;
      }
      const loaded = await progressRepository.getReplayPackage(id);
      if (loaded) {
        setSelectedPkg(loaded);
        timeRef.current = 0;
        setUiTimeS(0);
        setIsPlaying(false);
        setActiveReplayId(id);
      }
    },
    [referenceCatalog, setActiveReplayId]
  );

  useEffect(() => {
    let mounted = true;
    void refreshSavedList().then(async (list) => {
      if (!mounted) return;
      const targetId =
        activeReplayId && list.some((m) => m.id === activeReplayId)
          ? activeReplayId
          : list[0]?.id;
      if (targetId) {
        const loaded = await progressRepository.getReplayPackage(targetId);
        if (mounted && loaded) {
          setSelectedPkg(loaded);
          timeRef.current = 0;
          setUiTimeS(0);
        }
      }
    });
    return () => {
      mounted = false;
      globalSimController.syncLiveStateSnapshot();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reproducción de respaldo en jsdom / sin WebGL
  useEffect(() => {
    if (webglAvailable || !isPlaying) return;
    const handle = window.setInterval(() => {
      const next = timeRef.current + 0.075 * playbackRate;
      if (next >= selectedPkg.meta.durationS) {
        timeRef.current = selectedPkg.meta.durationS;
        setUiTimeS(selectedPkg.meta.durationS);
        setIsPlaying(false);
      } else {
        timeRef.current = next;
        setUiTimeS(next);
      }
    }, 75);
    return () => window.clearInterval(handle);
  }, [webglAvailable, isPlaying, playbackRate, selectedPkg.meta.durationS]);

  const handleCaptureLive = async () => {
    const captured = await captureAndSaveActiveReplay();
    await refreshSavedList();
    setSelectedPkg(captured);
    timeRef.current = 0;
    setUiTimeS(0);
    setIsPlaying(false);
    setStatusMessage(
      `Sesión guardada en IndexedDB (${captured.meta.frameCount} frames · ${(
        (captured.frames.byteLength) /
        1024
      ).toFixed(1)} KiB).`
    );
  };

  const handleDeleteSelected = async () => {
    const isRef = referenceCatalog.some((r) => r.meta.id === selectedPkg.meta.id);
    if (isRef) return;
    await progressRepository.deleteReplay(selectedPkg.meta.id);
    const list = await refreshSavedList();
    setStatusMessage('Sesión eliminada de IndexedDB.');
    if (list[0]) {
      await selectSessionById(list[0].id);
    } else {
      setSelectedPkg(referenceCatalog[0]!);
      timeRef.current = 0;
      setUiTimeS(0);
      setIsPlaying(false);
      setActiveReplayId(null);
    }
  };

  const seekTo = useCallback(
    (timeS: number, pausePlayback = false) => {
      const clamped = Math.min(Math.max(0, timeS), Math.max(0, selectedPkg.meta.durationS));
      timeRef.current = clamped;
      setUiTimeS(clamped);
      const sample = sampleReplayAtTime(
        selectedPkg.frames,
        selectedPkg.meta.frameCount,
        clamped
      );
      applyReplaySampleToLiveState(selectedPkg, sample);
      if (pausePlayback) {
        setIsPlaying(false);
      }
    },
    [selectedPkg]
  );

  const profile = BOOTSTRAP_VEHICLE_PROFILES[selectedPkg.meta.vehicleId];
  const isMoto = profile.category === 'motorcycle';
  const isReferenceSelected = referenceCatalog.some(
    (r) => r.meta.id === selectedPkg.meta.id
  );
  const currentSample = sampleReplayAtTime(
    selectedPkg.frames,
    selectedPkg.meta.frameCount,
    uiTimeS
  );
  const recommendations = useMemo(
    () => generateDiagnosticRecommendations(selectedPkg),
    [selectedPkg]
  );

  const chartData = useMemo(() => {
    const count = selectedPkg.meta.frameCount;
    const speedPts: { t: number; v: number }[] = [];
    const rpmPts: { t: number; v: number }[] = [];
    const frontBrakePts: { t: number; v: number }[] = [];
    const rearBrakePts: { t: number; v: number }[] = [];
    const clutchPts: { t: number; v: number }[] = [];
    const stabilityPts: { t: number; v: number }[] = [];
    let maxSpeed = 60;
    let maxRpm = isMoto ? 9500 : 4500;
    let maxStab = isMoto ? 40 : 1.0;

    for (let i = 0; i < count; i += 1) {
      const b = i * REPLAY_FLOATS_PER_FRAME;
      const t = selectedPkg.frames[b + REPLAY_CHANNEL.TIME_S]!;
      const spd = selectedPkg.frames[b + REPLAY_CHANNEL.SPEED_KMH]!;
      const rpm = selectedPkg.frames[b + REPLAY_CHANNEL.RPM]!;
      const fb = selectedPkg.frames[b + REPLAY_CHANNEL.FRONT_BRAKE]! * 100;
      const rb = selectedPkg.frames[b + REPLAY_CHANNEL.REAR_BRAKE]! * 100;
      const cl = selectedPkg.frames[b + REPLAY_CHANNEL.CLUTCH]! * 100;
      const stab = selectedPkg.frames[b + REPLAY_CHANNEL.LTR_OR_LEAN]!;

      speedPts.push({ t, v: spd });
      rpmPts.push({ t, v: rpm });
      frontBrakePts.push({ t, v: fb });
      rearBrakePts.push({ t, v: rb });
      clutchPts.push({ t, v: cl });
      stabilityPts.push({ t, v: stab });
      if (spd > maxSpeed) maxSpeed = Math.ceil(spd / 10) * 10;
      if (rpm > maxRpm) maxRpm = Math.ceil(rpm / 500) * 500;
      if (Math.abs(stab) > maxStab) maxStab = Math.ceil(Math.abs(stab) * 1.1);
    }

    return {
      speedPts,
      rpmPts,
      frontBrakePts,
      rearBrakePts,
      clutchPts,
      stabilityPts,
      maxSpeed,
      maxRpm,
      maxStab,
    };
  }, [selectedPkg, isMoto]);

  const fallback2D = useMemo(() => {
    const count = selectedPkg.meta.frameCount;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < count; i += 1) {
      const b = i * REPLAY_FLOATS_PER_FRAME;
      const x = selectedPkg.frames[b + REPLAY_CHANNEL.X]!;
      const z = selectedPkg.frames[b + REPLAY_CHANNEL.Z]!;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    if (!Number.isFinite(minX)) {
      minX = -10;
      maxX = 10;
      minZ = -10;
      maxZ = 10;
    }
    const spanX = Math.max(8, maxX - minX);
    const spanZ = Math.max(8, maxZ - minZ);
    const mapX = (x: number) => 24 + ((x - minX) / spanX) * 432;
    const mapZ = (z: number) => 24 + ((z - minZ) / spanZ) * 172;
    const pts: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const b = i * REPLAY_FLOATS_PER_FRAME;
      pts.push(
        `${mapX(selectedPkg.frames[b + REPLAY_CHANNEL.X]!).toFixed(1)},${mapZ(
          selectedPkg.frames[b + REPLAY_CHANNEL.Z]!
        ).toFixed(1)}`
      );
    }

    return (
      <div
        data-testid="replay-2d-fallback"
        className="flex h-full min-h-[300px] flex-col items-center justify-center bg-slate-950 p-4"
      >
        <p className="mb-2 text-xs text-slate-400">
          Reproductor Táctico 2D (entorno sin WebGL) — {profile.oemRef} · Cámara:{' '}
          <span className="text-sky-300">{replayCamera}</span>
        </p>
        <svg viewBox="0 0 480 220" className="h-[220px] w-full max-w-[680px]">
          <rect x="4" y="4" width="472" height="212" rx="10" fill="#0f172a" stroke="#1e293b" />
          <polyline
            points={pts.join(' ')}
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {selectedPkg.meta.pins.map((pin) => {
            const b = pin.frameIndex * REPLAY_FLOATS_PER_FRAME;
            const px = pin.positionX ?? selectedPkg.frames[b + REPLAY_CHANNEL.X] ?? 0;
            const pz = pin.positionZ ?? selectedPkg.frames[b + REPLAY_CHANNEL.Z] ?? 0;
            return (
              <circle
                key={pin.id}
                cx={mapX(px)}
                cy={mapZ(pz)}
                r={6}
                fill={PIN_DOT_COLORS[pin.severity]}
                stroke="#020617"
                strokeWidth="1.5"
                className="cursor-pointer"
                onClick={() => seekTo(pin.timeS, true)}
              />
            );
          })}
          <circle
            cx={mapX(currentSample.x)}
            cy={mapZ(currentSample.z)}
            r={7}
            fill="#34d399"
            stroke="#f8fafc"
            strokeWidth="2"
          />
        </svg>
      </div>
    );
  }, [selectedPkg, profile.oemRef, replayCamera, currentSample, seekTo]);

  const counts = selectedPkg.meta.faultCounts ?? {
    L: selectedPkg.meta.pins.filter((p) => p.severity === 'L').length,
    D: selectedPkg.meta.pins.filter((p) => p.severity === 'D').length,
    E: selectedPkg.meta.pins.filter((p) => p.severity === 'E').length,
  };
  const sifCount = selectedPkg.meta.pins.filter((p) => p.severity === 'SIF').length;

  return (
    <div data-testid="debrief-view" className="flex flex-col gap-3">
      {/* Cabecera de Replay 3D y Selector de Sesiones */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-400">
            <PlayCircle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Replay 3D Interactivo y Debriefing Diagnóstico
            </h2>
            <p className="text-xs text-slate-400">
              Buffer circular <span className="tabular-nums">Float32Array</span> 10 Hz (16 floats/frame ={' '}
              <span className="tabular-nums">37.5 KiB/min</span>) persistido en IndexedDB (Dexie v2)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            id="replay-session-select"
            aria-label="Seleccionar sesión de replay"
            value={selectedPkg.meta.id}
            onChange={(e) => void selectSessionById(e.target.value)}
            className="max-w-[270px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
          >
            {savedMetas.length > 0 && (
              <optgroup label="Guardadas en IndexedDB">
                {savedMetas.map((m) => (
                  <option key={m.id} value={m.id}>
                    [DB] {m.missionCode ?? 'SIM'} · {BOOTSTRAP_VEHICLE_PROFILES[m.vehicleId].name} (
                    {m.durationS.toFixed(1)} s)
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Casos Diagnósticos de Referencia">
              {referenceCatalog.map((r) => (
                <option key={r.meta.id} value={r.meta.id}>
                  {r.meta.missionTitle ?? r.meta.id}
                </option>
              ))}
            </optgroup>
          </select>

          <button
            id="capture-live-replay-btn"
            type="button"
            onClick={() => void handleCaptureLive()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
          >
            <Database className="h-3.5 w-3.5" />
            Capturar Sesión del Simulador
          </button>

          {!isReferenceSelected && (
            <button
              id="delete-replay-btn"
              type="button"
              onClick={() => void handleDeleteSelected()}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
              aria-label="Eliminar replay guardado"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-200">
          {statusMessage}
        </div>
      )}

      {/* Fila principal: Visor 3D multi-ángulo + Pines de salto directo */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-3 lg:col-span-8">
          <div className="relative h-[350px] w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
            {webglAvailable ? (
              <ReplayCanvasErrorBoundary fallback={fallback2D}>
                <Canvas
                  dpr={[0.85, 1.35]}
                  shadows
                  camera={{ fov: 55, near: 0.2, far: 450, position: [-50, 5, 128] }}
                  gl={{ antialias: true, powerPreference: 'high-performance' }}
                >
                  <WeatherLighting />
                  <WorldScene />
                  <ReplayTrajectoryLine pkg={selectedPkg} />
                  <VehicleRig
                    vehicleIdOverride={selectedPkg.meta.vehicleId}
                    payloadKgOverride={selectedPkg.meta.payloadKg}
                  />
                  <CameraAndMirrors
                    cameraModeOverride={replayCamera}
                    vehicleIdOverride={selectedPkg.meta.vehicleId}
                  />
                  <ReplayPlaybackRunner
                    pkg={selectedPkg}
                    isPlaying={isPlaying}
                    playbackRate={playbackRate}
                    timeRef={timeRef}
                    onSyncUiTime={setUiTimeS}
                    onEnded={() => setIsPlaying(false)}
                  />
                </Canvas>
              </ReplayCanvasErrorBoundary>
            ) : (
              fallback2D
            )}

            {/* Barra de cámaras multi-ángulo */}
            <div
              role="group"
              aria-label="Ángulo de cámara de replay"
              className="absolute left-3 top-3 z-10 flex flex-nowrap items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/85 p-1 backdrop-blur"
            >
              <Camera className="ml-1 mr-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
              {CAMERA_MODES.map(({ id, label, motoLabel }) => {
                const text = isMoto && motoLabel ? motoLabel : label;
                const active = replayCamera === id;
                return (
                  <button
                    key={id}
                    id={`replay-cam-${id}`}
                    type="button"
                    onClick={() => setReplayCamera(id)}
                    aria-pressed={active}
                    className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-sky-500/25 text-sky-300'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                    }`}
                  >
                    {text}
                  </button>
                );
              })}
            </div>

            {/* Píldora instantánea de telemetría */}
            <div className="absolute right-3 top-3 z-10 flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-950/85 px-2.5 py-1 text-[11px] tabular-nums text-slate-200 backdrop-blur">
              <span className="font-semibold text-sky-300">
                {currentSample.speedKmh.toFixed(1)} km/h
              </span>
              <span className="text-slate-500">|</span>
              <span>{Math.round(currentSample.rpm)} rpm</span>
              <span className="text-slate-500">|</span>
              <span>{currentSample.gear === 0 ? 'N' : currentSample.gear < 0 ? 'R' : `${currentSample.gear}ª`}</span>
              <span className="text-slate-500">|</span>
              <span className="text-emerald-300">
                {uiTimeS.toFixed(1)} / {selectedPkg.meta.durationS.toFixed(1)} s
              </span>
            </div>
          </div>

          {/* Controles de timeline y pines sobre la barra */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  id="replay-play-toggle"
                  type="button"
                  onClick={() => {
                    if (timeRef.current >= selectedPkg.meta.durationS) {
                      seekTo(0, false);
                    }
                    setIsPlaying((p) => !p);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/60 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {isPlaying ? 'Pausar' : 'Reproducir'}
                </button>
                <button
                  id="replay-restart-btn"
                  type="button"
                  onClick={() => seekTo(0, true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-300 hover:text-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Inicio
                </button>
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-0.5">
                {SPEED_OPTIONS.map((spd) => (
                  <button
                    key={spd}
                    id={`replay-speed-${spd}`}
                    type="button"
                    onClick={() => setPlaybackRate(spd)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium tabular-nums ${
                      playbackRate === spd
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {spd}×
                  </button>
                ))}
              </div>
            </div>

            <div className="relative mt-3">
              <input
                id="replay-timeline-slider"
                aria-label="Línea de tiempo de replay"
                type="range"
                min={0}
                max={Math.max(0.1, selectedPkg.meta.durationS)}
                step={0.1}
                value={uiTimeS}
                onChange={(e) => seekTo(Number(e.target.value), true)}
                className="w-full accent-sky-400"
              />
              {/* Marcadores visuales de pines sobre la barra de tiempo */}
              <div className="relative mt-1 h-2.5 w-full rounded bg-slate-950">
                {selectedPkg.meta.pins.map((pin) => {
                  const pct =
                    selectedPkg.meta.durationS > 0
                      ? Math.min(100, Math.max(0, (pin.timeS / selectedPkg.meta.durationS) * 100))
                      : 0;
                  return (
                    <button
                      key={pin.id}
                      type="button"
                      title={`${pin.severity} · ${pin.label} (${pin.timeS.toFixed(1)} s)`}
                      onClick={() => seekTo(pin.timeS, true)}
                      className="absolute top-0 h-2.5 w-2 -translate-x-1/2 rounded-sm transition-transform hover:scale-125"
                      style={{ left: `${pct}%`, backgroundColor: PIN_DOT_COLORS[pin.severity] }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Columna derecha: Veredicto DGT + Pines de Salto Directo */}
        <aside className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-4">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Dictamen DGT / Telemetría
              </span>
              <h3 className="mt-0.5 text-sm font-bold text-slate-100">
                {profile.oemRef}
              </h3>
              <p className="text-[11px] text-slate-400">
                {selectedPkg.meta.transmission} · Carga {selectedPkg.meta.payloadKg} kg ·{' '}
                {(selectedPkg.frames.byteLength / 1024).toFixed(1)} KiB
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold ${
                selectedPkg.meta.passed
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-rose-500/50 bg-rose-500/15 text-rose-300'
              }`}
            >
              {selectedPkg.meta.passed ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              {selectedPkg.meta.passed ? 'APTO' : 'NO APTO'}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1.5 text-center text-[11px] tabular-nums">
            <div className="rounded border border-slate-800 bg-slate-950 p-1.5">
              <p className="text-[10px] text-slate-400">Índice</p>
              <p className="font-bold text-emerald-300">{Math.round(selectedPkg.meta.overallScore)}</p>
            </div>
            <div className="rounded border border-sky-500/30 bg-sky-500/10 p-1.5">
              <p className="text-[10px] text-sky-300">L</p>
              <p className="font-bold text-sky-200">{counts.L}</p>
            </div>
            <div className="rounded border border-amber-500/30 bg-amber-500/10 p-1.5">
              <p className="text-[10px] text-amber-300">D</p>
              <p className="font-bold text-amber-200">{counts.D}</p>
            </div>
            <div className="rounded border border-rose-500/30 bg-rose-500/10 p-1.5">
              <p className="text-[10px] text-rose-300">E</p>
              <p className="font-bold text-rose-200">{counts.E}</p>
            </div>
            <div className="rounded border border-fuchsia-500/30 bg-fuchsia-500/10 p-1.5">
              <p className="text-[10px] text-fuchsia-300">SIF</p>
              <p className="font-bold text-fuchsia-200">{sifCount}</p>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">Pines de infracción y eventos</span>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {selectedPkg.meta.pins.length} pines
            </span>
          </div>

          <div className="max-h-[260px] space-y-2 overflow-y-auto pr-1">
            {selectedPkg.meta.pins.length === 0 ? (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                Sin faltas L/D/E ni eventos SIF en esta grabación.
              </div>
            ) : (
              selectedPkg.meta.pins.map((pin, idx) => (
                <button
                  key={pin.id}
                  id={`jump-pin-${idx}`}
                  data-testid={`replay-pin-${pin.id}`}
                  type="button"
                  onClick={() => seekTo(pin.timeS, true)}
                  className="flex w-full flex-col items-start rounded-lg border border-slate-800 bg-slate-950/80 p-2.5 text-left transition-colors hover:border-sky-500/50"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${SEVERITY_STYLES[pin.severity]}`}
                    >
                      {pin.severity}
                    </span>
                    <span className="text-[11px] font-semibold text-sky-300 tabular-nums">
                      Ir a {pin.timeS.toFixed(1)} s
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-100">{pin.label}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-400">{pin.detail}</p>
                </button>
              ))
            )}
          </div>
        </aside>
      </div>

      {/* 4 Gráficas sincronizadas de telemetría SVG */}
      <section
        data-testid="telemetry-charts-panel"
        className="grid grid-cols-1 gap-3 md:grid-cols-2"
      >
        <TelemetrySvgChart
          title="Velocidad"
          unit="km/h"
          durationS={selectedPkg.meta.durationS}
          currentTimeS={uiTimeS}
          minY={0}
          maxY={chartData.maxSpeed}
          series={[{ label: 'Velocidad', color: '#38bdf8', points: chartData.speedPts }]}
          onScrub={(t) => seekTo(t, true)}
        />
        <TelemetrySvgChart
          title="Régimen Motor"
          unit="RPM"
          durationS={selectedPkg.meta.durationS}
          currentTimeS={uiTimeS}
          minY={0}
          maxY={chartData.maxRpm}
          series={[{ label: 'RPM', color: '#34d399', points: chartData.rpmPts }]}
          onScrub={(t) => seekTo(t, true)}
        />
        <TelemetrySvgChart
          title={isMoto ? 'Frenos Independientes 70/30 y Embrague' : 'Freno y Embrague (Zona Fricción 28–65 %)'}
          unit="%"
          durationS={selectedPkg.meta.durationS}
          currentTimeS={uiTimeS}
          minY={0}
          maxY={100}
          bandRange={!isMoto ? { low: 28, high: 65, label: 'Zona de fricción' } : undefined}
          series={
            isMoto
              ? [
                  { label: 'Freno Del.', color: '#f43f5e', points: chartData.frontBrakePts },
                  { label: 'Freno Tras.', color: '#fbbf24', points: chartData.rearBrakePts },
                  { label: 'Embrague', color: '#38bdf8', points: chartData.clutchPts },
                ]
              : [
                  { label: 'Freno', color: '#f43f5e', points: chartData.frontBrakePts },
                  { label: 'Embrague', color: '#fbbf24', points: chartData.clutchPts },
                ]
          }
          onScrub={(t) => seekTo(t, true)}
        />
        <TelemetrySvgChart
          title={isMoto ? 'Inclinación Efectiva (Cossalter)' : 'Transferencia Lateral (LTR)'}
          unit={isMoto ? '°' : 'LTR'}
          durationS={selectedPkg.meta.durationS}
          currentTimeS={uiTimeS}
          minY={-chartData.maxStab}
          maxY={chartData.maxStab}
          bandRange={isMoto ? undefined : { low: -0.8, high: 0.8, label: 'Margen seguro' }}
          series={[
            {
              label: isMoto ? 'Inclinación' : 'LTR',
              color: isMoto ? '#f43f5e' : '#fbbf24',
              points: chartData.stabilityPts,
            },
          ]}
          onScrub={(t) => seekTo(t, true)}
        />
      </section>

      {/* Recomendaciones correctivas personalizadas */}
      <section
        data-testid="diagnostic-recommendations"
        className="rounded-xl border border-slate-800 bg-slate-900/90 p-4"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-100">
            <Activity className="h-4 w-4 text-amber-400" />
            Plan de Recomendaciones Correctivas
          </h3>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
            <Award className="h-3.5 w-3.5 text-emerald-400" />
            Basado en pines normativos y picos de telemetría
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          {recommendations.map((rec) => (
            <div
              key={rec.id}
              className="flex flex-col justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/80 p-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                      rec.severity === 'INFO'
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : SEVERITY_STYLES[rec.severity]
                    }`}
                  >
                    <AlertTriangle className="h-3 w-3" />
                    {rec.severity}
                  </span>
                  <span className="text-[10px] text-slate-400">{rec.normativeRef}</span>
                </div>
                <p className="mt-1.5 text-xs font-semibold text-slate-100">{rec.title}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{rec.detail}</p>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveSection('aula')}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-medium text-sky-300 hover:border-sky-500/50"
                >
                  <GraduationCap className="h-3 w-3" />
                  Repasar {rec.relatedModuleId.toUpperCase()}
                </button>
                {rec.relatedMissionId && (
                  <button
                    type="button"
                    onClick={() => {
                      selectMission(rec.relatedMissionId!);
                      setActiveSection('simulador');
                    }}
                    className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-medium text-emerald-300 hover:border-emerald-500/50"
                  >
                    <Compass className="h-3 w-3" />
                    Repetir misión
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
