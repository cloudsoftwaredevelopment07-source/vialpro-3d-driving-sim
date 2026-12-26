import React, { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  Camera,
  Car,
  CheckCircle2,
  ClipboardCheck,
  CloudRain,
  Compass,
  Database,
  Flag,
  Gamepad2,
  Gauge,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Moon,
  Play,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
  Sun,
  Sunset,
  Truck,
  Users,
  Volume2,
  VolumeX,
  Weight,
  Wrench,
} from 'lucide-react';
import { MISSIONS, MISSIONS_BY_ID } from '../../data/missions';
import { VEHICLES } from '../../data/vehicles';
import {
  BOOTSTRAP_VEHICLE_LIST,
  BOOTSTRAP_VEHICLE_PROFILES,
} from '../../core/sim/liveSimState';
import {
  checkIndexedDbReady,
  type DbHealthResult,
} from '../../core/persistence/dbHealth';
import { HUD_SYNC_INTERVAL_MS, useVialStore, type AppSection } from '../../store/useVialStore';
import { CertificationCenter } from '../certification/CertificationCenter';
import { VirtualClassroom } from '../classroom/VirtualClassroom';
import { DashboardView } from '../dashboard/DashboardView';
import { DebriefView } from '../debrief/DebriefView';
import { DrivingHUD } from '../simulator/DrivingHUD';
import { InspectionLabView } from '../simulator/InspectionLabView';
import { SimulatorViewport } from '../simulator/SimulatorViewport';
import { TacticalMinimap } from '../simulator/TacticalMinimap';
import { WheelCalibratorModal } from '../simulator/WheelCalibratorModal';
import type { CameraMode, RoadZone, TimeOfDay } from '../../types';

const NAV_ITEMS: readonly { id: AppSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Panel', icon: LayoutDashboard },
  { id: 'simulador', label: 'Simulador 3D', icon: Compass },
  { id: 'aula', label: 'Aula Virtual', icon: GraduationCap },
  { id: 'inspeccion', label: 'Inspección', icon: Wrench },
  { id: 'debrief', label: 'Replay 3D', icon: PlayCircle },
  { id: 'certificacion', label: 'Certificación', icon: Award },
];

const TIME_OPTIONS: readonly { id: TimeOfDay; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'day', label: 'Día', icon: Sun },
  { id: 'sunset', label: 'Atardecer', icon: Sunset },
  { id: 'night', label: 'Noche', icon: Moon },
];

const CAMERA_MODES: readonly { id: CameraMode; label: string; motoLabel?: string }[] = [
  { id: 'third_person', label: '3ª Persona' },
  { id: 'hood', label: 'Capó', motoLabel: 'Depósito' },
  { id: 'cockpit', label: 'Cabina', motoLabel: 'Casco' },
  { id: 'top_down', label: 'Cenital' },
  { id: 'orbit', label: 'Órbita' },
];

const ZONE_FILTER_TABS: readonly { id: 'all' | RoadZone; label: string }[] = [
  { id: 'all', label: 'Catálogo (12)' },
  { id: 'closed_track', label: 'Pista Cerrada' },
  { id: 'urban', label: 'Urbana' },
  { id: 'highway', label: 'Autopista' },
];

const ZONE_BADGE_LABELS: Record<RoadZone, string> = {
  closed_track: 'Pista',
  urban: 'Urbana',
  highway: 'Autopista',
};

export function AppShell() {
  const activeSection = useVialStore((s) => s.activeSection);
  const activeMissionId = useVialStore((s) => s.activeMissionId);
  const selectedVehicleId = useVialStore((s) => s.selectedVehicleId);
  const payloadKg = useVialStore((s) => s.payloadKg);
  const transmissionMode = useVialStore((s) => s.transmissionMode);
  const driveMode = useVialStore((s) => s.driveMode);
  const motoSteeringMode = useVialStore((s) => s.motoSteeringMode);
  const timeOfDay = useVialStore((s) => s.timeOfDay);
  const weather = useVialStore((s) => s.weather);
  const cameraMode = useVialStore((s) => s.cameraMode);
  const controlMode = useVialStore((s) => s.controlMode);
  const audioEnabled = useVialStore((s) => s.audioEnabled);
  const officialExamMode = useVialStore((s) => s.officialExamMode);
  const officialExamStage = useVialStore((s) => s.officialExamStage);
  const hud = useVialStore((s) => s.hud);

  const setActiveSection = useVialStore((s) => s.setActiveSection);
  const selectMission = useVialStore((s) => s.selectMission);
  const restartMission = useVialStore((s) => s.restartMission);
  const selectVehicle = useVialStore((s) => s.selectVehicle);
  const setPayloadKg = useVialStore((s) => s.setPayloadKg);
  const setTransmissionMode = useVialStore((s) => s.setTransmissionMode);
  const setDriveMode = useVialStore((s) => s.setDriveMode);
  const setMotoSteeringMode = useVialStore((s) => s.setMotoSteeringMode);
  const setTimeOfDay = useVialStore((s) => s.setTimeOfDay);
  const setWeather = useVialStore((s) => s.setWeather);
  const setCameraMode = useVialStore((s) => s.setCameraMode);
  const setControlMode = useVialStore((s) => s.setControlMode);
  const setAudioEnabled = useVialStore((s) => s.setAudioEnabled);
  const setWheelCalibratorOpen = useVialStore((s) => s.setWheelCalibratorOpen);
  const finishOfficialPracticalExam = useVialStore((s) => s.finishOfficialPracticalExam);
  const cancelOfficialPracticalExam = useVialStore((s) => s.cancelOfficialPracticalExam);

  const [missionFilter, setMissionFilter] = useState<'all' | RoadZone>('all');
  const [dbHealth, setDbHealth] = useState<DbHealthResult>({
    ready: false,
    schemaVersion: 1,
    lastCheckedAtIso: null,
  });

  useEffect(() => {
    let active = true;
    void checkIndexedDbReady().then((res) => {
      if (active) setDbHealth(res);
    });
    void useVialStore.getState().hydrateFromPersistence();
    return () => {
      active = false;
    };
  }, []);

  const profile = BOOTSTRAP_VEHICLE_PROFILES[selectedVehicleId];
  const fullSpec = VEHICLES[selectedVehicleId];
  const activeMission = MISSIONS_BY_ID[activeMissionId];
  const isMoto = profile.category === 'motorcycle';
  const hasPayloadOptions = profile.payloadOptionsKg.length > 1;
  const hasDriveModes = profile.availableDriveModes.length > 1;
  const filteredMissions =
    missionFilter === 'all' ? MISSIONS : MISSIONS.filter((m) => m.zone === missionFilter);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Barra superior compacta en una sola fila en 1280x720 y 1440x900 */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1440px] flex-nowrap items-center justify-between gap-2 px-4">
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-400">
              <Car className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="whitespace-nowrap text-base font-bold leading-tight tracking-tight text-slate-100">
                VialPro 3D
              </h1>
              <p className="hidden truncate whitespace-nowrap text-[11px] leading-tight text-slate-400 2xl:block">
                Academia Virtual y Simulador 3D
              </p>
            </div>
          </div>

          <nav aria-label="Navegación principal" className="flex flex-nowrap items-center gap-1 overflow-x-auto">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const isActive = activeSection === id;
              return (
                <button
                  key={id}
                  id={`nav-${id}`}
                  type="button"
                  onClick={() => setActiveSection(id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? 'border border-sky-500/50 bg-sky-500/15 text-sky-300'
                      : 'border border-transparent text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs tabular-nums">
            <button
              id="open-wheel-calibrator-btn"
              type="button"
              onClick={() => setWheelCalibratorOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-sky-500/60 hover:text-sky-200"
            >
              <Gamepad2 className="h-3.5 w-3.5 text-sky-400" />
              Volante / Mando
            </button>
            <span className="hidden items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 font-medium text-emerald-300 xl:inline-flex">
              <CheckCircle2 className="h-3.5 w-3.5" />
              M9 Producción
            </span>
            <span className="hidden items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-slate-300 2xl:inline-flex">
              <Gauge className="h-3.5 w-3.5 text-sky-400" />
              HUD {Math.round(1000 / HUD_SYNC_INTERVAL_MS)} Hz
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1440px] grid-cols-1 gap-4 px-4 py-3.5 lg:grid-cols-12">
        {activeSection === 'dashboard' ? (
          <div className="lg:col-span-12">
            <DashboardView />
          </div>
        ) : activeSection === 'aula' ? (
          <div className="lg:col-span-12">
            <VirtualClassroom />
          </div>
        ) : activeSection === 'inspeccion' ? (
          <div className="lg:col-span-12">
            <InspectionLabView />
          </div>
        ) : activeSection === 'debrief' ? (
          <div className="lg:col-span-12">
            <DebriefView />
          </div>
        ) : activeSection === 'certificacion' ? (
          <div className="lg:col-span-12">
            <CertificationCenter />
          </div>
        ) : (
        <>
        {officialExamMode && (
          <div
            data-testid="official-exam-banner"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/60 bg-amber-500/15 px-4 py-2.5 text-xs text-amber-100 lg:col-span-12"
          >
            <div className="font-semibold">
              MODO EXAMEN PRÁCTICO OFICIAL DGT — SIN AYUDAS VISUALES (
              {officialExamStage === 'circuito_cerrado' ? 'Circuito Cerrado' : 'Circulación Abierta'}
              )
            </div>
            <div className="flex items-center gap-2">
              <button
                id="finish-official-exam-stage-btn"
                type="button"
                onClick={() => void finishOfficialPracticalExam()}
                className="rounded-lg border border-emerald-400/70 bg-emerald-500/25 px-3 py-1 font-semibold text-emerald-100 hover:bg-emerald-500/35"
              >
                Finalizar y Evaluar Etapa
              </button>
              <button
                id="abort-official-exam-btn"
                type="button"
                onClick={cancelOfficialPracticalExam}
                className="rounded-lg border border-rose-400/60 bg-rose-500/20 px-2.5 py-1 font-medium text-rose-100 hover:bg-rose-500/30"
              >
                Cancelar Examen
              </button>
            </div>
          </div>
        )}
        {/* Columna izquierda: Escena 3D, HUD, Minimapa y 12 Misiones Progresivas */}
        <section className="flex flex-col gap-3 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: profile.accentHex }}
              />
              <span className="text-xs font-semibold text-slate-100">
                {profile.oemRef}
              </span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                {transmissionMode}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                id="toggle-autopilot"
                type="button"
                disabled={officialExamMode}
                onClick={() =>
                  setControlMode(controlMode === 'autopilot' ? 'manual' : 'autopilot')
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  officialExamMode
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                    : controlMode === 'autopilot'
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                }`}
              >
                <Play className="h-3 w-3" />
                {officialExamMode
                  ? 'Manual Oficial'
                  : controlMode === 'autopilot'
                    ? 'Demo IA'
                    : 'Manual'}
              </button>

              <button
                id="reset-mission"
                type="button"
                onClick={restartMission}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
                Reiniciar
              </button>

              <button
                id="toggle-audio"
                type="button"
                onClick={() => setAudioEnabled(!audioEnabled)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition-colors ${
                  audioEnabled
                    ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
                aria-label={audioEnabled ? 'Desactivar audio' : 'Activar audio'}
              >
                {audioEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
                Audio
              </button>

              <div className="flex items-center gap-0.5 rounded-lg border border-slate-800 bg-slate-950 p-0.5">
                {TIME_OPTIONS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    id={`time-${id}`}
                    type="button"
                    onClick={() => setTimeOfDay(id)}
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors ${
                      timeOfDay === id
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    {label}
                  </button>
                ))}
              </div>

              <button
                id="weather-toggle"
                type="button"
                onClick={() => setWeather(weather === 'dry' ? 'rain' : 'dry')}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                  weather === 'rain'
                    ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                }`}
              >
                <CloudRain className="h-3 w-3" />
                {weather === 'rain' ? 'Lluvia (mojado)' : 'Seco'}
              </button>
            </div>
          </div>

          <div className="relative h-[450px] w-full xl:h-[500px]">
            <SimulatorViewport />
            <div
              role="group"
              aria-label="Modo de cámara"
              className="absolute left-3 top-3 z-10 flex flex-nowrap items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/80 p-1 backdrop-blur"
            >
              <Camera className="ml-1 mr-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
              {CAMERA_MODES.map(({ id, label, motoLabel }) => {
                const text = isMoto && motoLabel ? motoLabel : label;
                const active = cameraMode === id;
                return (
                  <button
                    key={id}
                    id={`camera-${id}`}
                    type="button"
                    onClick={() => setCameraMode(id)}
                    aria-pressed={active}
                    className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-sky-500/25 text-sky-300'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-slate-100'
                    }`}
                  >
                    {text}
                  </button>
                );
              })}
            </div>
            <TacticalMinimap />
            <DrivingHUD />
          </div>

          {/* Tira de telemetría sincronizada a 15 Hz desde liveSimState */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">RPM Motor</p>
              <p className="mt-0.5 text-lg font-bold text-slate-100 tabular-nums">
                {hud.rpm} <span className="text-xs font-normal text-slate-400">rpm</span>
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                {isMoto ? 'Inclinación / Cossalter' : 'Estabilidad SSF'}
              </p>
              <p
                className={`mt-0.5 text-lg font-bold tabular-nums ${
                  !isMoto && hud.ssf < 1.05 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {isMoto ? `${hud.leanDeg.toFixed(1)}°` : hud.ssf.toFixed(2)}
                {isMoto && (
                  <span className="ml-1.5 text-xs font-normal text-slate-400">
                    ({hud.cossalterShiftDeg >= 0 ? '+' : ''}
                    {hud.cossalterShiftDeg.toFixed(1)}°)
                  </span>
                )}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                {isMoto ? 'Rake / Trail' : 'Squat Trasero'}
              </p>
              <p className="mt-0.5 text-lg font-bold text-sky-300 tabular-nums">
                {isMoto
                  ? `${profile.rakeDeg}° / ${profile.trailMm}mm`
                  : `${(hud.rearSquatM * 100).toFixed(1)} cm`}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Presupuesto Render
              </p>
              <p className="mt-0.5 text-lg font-bold text-slate-100 tabular-nums">
                {hud.fps} <span className="text-xs font-normal text-slate-400">FPS</span>
                <span className="ml-2 text-xs font-normal text-slate-400">
                  {hud.drawCalls} DC
                </span>
              </p>
            </div>
          </div>

          {/* Catálogo de 12 Misiones Progresivas */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-100">
                <Flag className="h-4 w-4 text-emerald-400" />
                Misiones Progresivas (M01–M12)
              </h2>
              <div className="flex flex-wrap items-center gap-1">
                {ZONE_FILTER_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMissionFilter(tab.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      missionFilter === tab.id
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {filteredMissions.map((m) => {
                const selected = m.id === activeMissionId;
                return (
                  <button
                    key={m.id}
                    id={`mission-${m.id}`}
                    type="button"
                    onClick={() => selectMission(m.id)}
                    className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      selected
                        ? 'border-emerald-500/60 bg-emerald-500/10 text-slate-100'
                        : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1.5">
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                        {m.code}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {ZONE_BADGE_LABELS[m.zone]} · {m.shortVehicleTag}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold leading-snug text-slate-100">
                      {m.title}
                    </p>
                  </button>
                );
              })}
            </div>

            {activeMission && (
              <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs text-slate-300">
                <p className="font-semibold text-emerald-300">
                  {activeMission.code} — {activeMission.title}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">{activeMission.description}</p>
                <ul className="mt-1.5 grid grid-cols-1 gap-1 text-[11px] text-slate-300 sm:grid-cols-3">
                  {activeMission.objectives.map((obj, idx) => (
                    <li key={idx} className="truncate">
                      • {obj}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 border-t border-slate-800 pt-1.5 text-[10px] text-slate-400">
                  Controles: <kbd className="rounded bg-slate-900 px-1 text-slate-200">W/A/S/D</kbd> conducción ·{' '}
                  <kbd className="rounded bg-slate-900 px-1 text-slate-200">E/Q</kbd> marchas ·{' '}
                  <kbd className="rounded bg-slate-900 px-1 text-slate-200">C</kbd> embrague ·{' '}
                  <kbd className="rounded bg-slate-900 px-1 text-slate-200">Z/X/H</kbd> intermitentes ·{' '}
                  <kbd className="rounded bg-slate-900 px-1 text-slate-200">L</kbd> luces ·{' '}
                  <kbd className="rounded bg-slate-900 px-1 text-slate-200">J</kbd> pata ·{' '}
                  <kbd className="rounded bg-slate-900 px-1 text-slate-200">1/2</kbd> espejos ·{' '}
                  <kbd className="rounded bg-slate-900 px-1 text-slate-200">I</kbd> arranque ·{' '}
                  <kbd className="rounded bg-slate-900 px-1 text-slate-200">R</kbd> reiniciar
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Columna derecha: Selector de flota calibrada y estado de subsistemas */}
        <aside className="flex flex-col gap-3 lg:col-span-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-100">
                <Truck className="h-4 w-4 text-sky-400" />
                Flota Calibrada (5 Perfiles)
              </h2>
              <span className="text-[11px] text-slate-400">Contrato §1.3</span>
            </div>

            <div className="flex flex-col gap-2">
              {BOOTSTRAP_VEHICLE_LIST.map((v) => {
                const selected = v.id === selectedVehicleId;
                return (
                  <button
                    key={v.id}
                    id={`vehicle-${v.id}`}
                    type="button"
                    onClick={() => selectVehicle(v.id)}
                    className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors ${
                      selected
                        ? 'border-sky-500/60 bg-sky-500/10 text-slate-100'
                        : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{v.oemRef}</span>
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 tabular-nums">
                        {v.powerHp} hp / {v.torqueNm} Nm
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                      {v.name} · {v.curbMassKg.toLocaleString('es-ES')} kg · batalla{' '}
                      {v.wheelbaseM.toFixed(3)} m
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controles de carga en batea, transmisión, tracción y dirección moto */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Configuración de Chasis
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">{profile.summary}</p>

            {fullSpec.availableTransmissions.length > 1 && (
              <div className="mt-3">
                <p className="mb-1.5 text-xs text-slate-300">Transmisión</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {fullSpec.availableTransmissions.map((tx) => (
                    <button
                      key={tx}
                      id={`tx-${tx}`}
                      type="button"
                      onClick={() => setTransmissionMode(tx)}
                      className={`rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                        transmissionMode === tx
                          ? 'border-sky-400/60 bg-sky-400/15 text-sky-300'
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      {tx}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {hasPayloadOptions && (
              <div className="mt-3">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs text-slate-300">
                  <Weight className="h-3.5 w-3.5 text-amber-400" />
                  Carga variable ({profile.category === 'suv' ? 'pasajeros/equipaje' : 'batea'})
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {profile.payloadOptionsKg.map((kg) => (
                    <button
                      key={kg}
                      id={`payload-${kg}`}
                      type="button"
                      onClick={() => setPayloadKg(kg)}
                      className={`rounded-md border px-2 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                        payloadKg === kg
                          ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      +{kg} kg
                    </button>
                  ))}
                </div>
              </div>
            )}

            {hasDriveModes && (
              <div className="mt-3">
                <p className="mb-1.5 text-xs text-slate-300">Selector de tracción</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {profile.availableDriveModes.map((mode) => (
                    <button
                      key={mode}
                      id={`drivemode-${mode}`}
                      type="button"
                      onClick={() => setDriveMode(mode)}
                      className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                        driveMode === mode
                          ? 'border-emerald-400/60 bg-emerald-400/15 text-emerald-300'
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isMoto && (
              <div className="mt-3">
                <p className="mb-1.5 text-xs text-slate-300">Modo de dirección</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    id="moto-steer-real"
                    type="button"
                    onClick={() => setMotoSteeringMode('countersteer_real')}
                    className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                      motoSteeringMode === 'countersteer_real'
                        ? 'border-rose-400/60 bg-rose-400/15 text-rose-300'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    Contramanillar
                  </button>
                  <button
                    id="moto-steer-assist"
                    type="button"
                    onClick={() => setMotoSteeringMode('beginner_assist')}
                    className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                      motoSteeringMode === 'beginner_assist'
                        ? 'border-sky-400/60 bg-sky-400/15 text-sky-300'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    Asistido
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Estado verificado de subsistemas */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              Subsistemas Verificados (M0–M9)
            </h3>
            <ul className="space-y-2 text-xs">
              <li className="flex items-center justify-between text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-emerald-400" />
                  Auditoría 60 FPS + E2E
                </span>
                <span className="text-emerald-400 tabular-nums">&lt;150 DC · Vercel OK</span>
              </li>
              <li className="flex items-center justify-between text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5 text-amber-400" />
                  Certificación + Reporte PDF
                </span>
                <span className="text-emerald-400 tabular-nums">30P · DGT + PDF</span>
              </li>
              <li className="flex items-center justify-between text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <PlayCircle className="h-3.5 w-3.5 text-sky-400" />
                  Replay 3D + Persistencia
                </span>
                <span className="text-emerald-400 tabular-nums">10 Hz · Dexie v2</span>
              </li>
              <li className="flex items-center justify-between text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap className="h-3.5 w-3.5 text-sky-400" />
                  Aula Virtual + 4 Labs
                </span>
                <span className="text-emerald-400 tabular-nums">8 Mód / 48 Lec</span>
              </li>
              <li className="flex items-center justify-between text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-amber-400" />
                  Tráfico IA + Peatones
                </span>
                <span className="text-emerald-400 tabular-nums">12 IA + 3 Peatones</span>
              </li>
              <li className="flex items-center justify-between text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-sky-400" />
                  Escena 3D Instanciada
                </span>
                <span
                  className={`tabular-nums ${
                    hud.drawCalls < 150 ? 'text-emerald-400' : 'text-rose-500'
                  }`}
                >
                  {hud.drawCalls} DC
                </span>
              </li>
              <li className="flex items-center justify-between text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  Activos 100% Offline
                </span>
                <span className="text-emerald-400">Lightformer</span>
              </li>
              <li className="flex items-center justify-between text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5 text-sky-400" />
                  IndexedDB (Dexie v4)
                </span>
                <span className={dbHealth.ready ? 'text-emerald-400' : 'text-amber-400'}>
                  {dbHealth.ready ? `Operativa v${dbHealth.schemaVersion}` : 'Verificando'}
                </span>
              </li>
              <li className="flex items-center justify-between text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <ClipboardCheck className="h-3.5 w-3.5 text-amber-400" />
                  Hardening Vercel
                </span>
                <span className="text-emerald-400">404 .env/.git</span>
              </li>
            </ul>
          </div>
        </aside>
        </>
        )}
      </main>
      <WheelCalibratorModal />
    </div>
  );
}
