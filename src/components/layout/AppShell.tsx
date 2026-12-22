import React, { useEffect, useState } from 'react';
import {
  Award,
  Camera,
  Car,
  CheckCircle2,
  ClipboardCheck,
  CloudRain,
  Compass,
  Database,
  Gauge,
  GraduationCap,
  Layers,
  Moon,
  PlayCircle,
  ShieldCheck,
  Sun,
  Sunset,
  Truck,
  Weight,
  Wrench,
} from 'lucide-react';
import {
  BOOTSTRAP_VEHICLE_LIST,
  BOOTSTRAP_VEHICLE_PROFILES,
} from '../../core/sim/liveSimState';
import {
  checkIndexedDbReady,
  type DbHealthResult,
} from '../../core/persistence/dbHealth';
import { HUD_SYNC_INTERVAL_MS, useVialStore, type AppSection } from '../../store/useVialStore';
import { SimulatorViewport } from '../simulator/SimulatorViewport';
import type { CameraMode, TimeOfDay } from '../../types';

const NAV_ITEMS: readonly { id: AppSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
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

export function AppShell() {
  const activeSection = useVialStore((s) => s.activeSection);
  const selectedVehicleId = useVialStore((s) => s.selectedVehicleId);
  const payloadKg = useVialStore((s) => s.payloadKg);
  const driveMode = useVialStore((s) => s.driveMode);
  const timeOfDay = useVialStore((s) => s.timeOfDay);
  const weather = useVialStore((s) => s.weather);
  const cameraMode = useVialStore((s) => s.cameraMode);
  const hud = useVialStore((s) => s.hud);

  const setActiveSection = useVialStore((s) => s.setActiveSection);
  const selectVehicle = useVialStore((s) => s.selectVehicle);
  const setPayloadKg = useVialStore((s) => s.setPayloadKg);
  const setDriveMode = useVialStore((s) => s.setDriveMode);
  const setTimeOfDay = useVialStore((s) => s.setTimeOfDay);
  const setWeather = useVialStore((s) => s.setWeather);
  const setCameraMode = useVialStore((s) => s.setCameraMode);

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
    return () => {
      active = false;
    };
  }, []);

  const profile = BOOTSTRAP_VEHICLE_PROFILES[selectedVehicleId];
  const isMoto = profile.category === 'motorcycle';
  const hasPayloadOptions = profile.payloadOptionsKg.length > 1;
  const hasDriveModes = profile.availableDriveModes.length > 1;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Barra superior compacta en una sola fila en 1280x720 y 1440x900 */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1440px] flex-nowrap items-center justify-between gap-3 px-4">
          <div className="flex shrink-0 items-center gap-2.5">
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
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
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

          <div className="hidden shrink-0 items-center gap-2 whitespace-nowrap text-xs tabular-nums xl:flex">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              M4 Escena 3D
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-300">
              <Gauge className="h-3.5 w-3.5 text-sky-400" />
              HUD {Math.round(1000 / HUD_SYNC_INTERVAL_MS)} Hz
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1440px] grid-cols-1 gap-4 px-4 py-4 lg:grid-cols-12">
        {/* Columna izquierda: Escena 3D de calibración y barra de entorno */}
        <section className="flex flex-col gap-3 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: profile.accentHex }}
              />
              <span className="text-sm font-semibold text-slate-100">
                {profile.oemRef}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                {profile.transmissionLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-0.5">
                {TIME_OPTIONS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    id={`time-${id}`}
                    type="button"
                    onClick={() => setTimeOfDay(id)}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                      timeOfDay === id
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>

              <button
                id="weather-toggle"
                type="button"
                onClick={() => setWeather(weather === 'dry' ? 'rain' : 'dry')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  weather === 'rain'
                    ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                }`}
              >
                <CloudRain className="h-3.5 w-3.5" />
                {weather === 'rain' ? 'Lluvia (mojado)' : 'Seco'}
              </button>
            </div>
          </div>

          <div className="relative h-[390px] w-full xl:h-[440px]">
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
          </div>

          {/* Tira de telemetría sincronizada a 15 Hz desde liveSimState */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-3">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">RPM Motor</p>
              <p className="mt-1 text-lg font-bold text-slate-100 tabular-nums">
                {hud.rpm} <span className="text-xs font-normal text-slate-400">rpm</span>
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-3">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                {isMoto ? 'Inclinación / Cossalter' : 'Estabilidad SSF'}
              </p>
              <p
                className={`mt-1 text-lg font-bold tabular-nums ${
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

            <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-3">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                {isMoto ? 'Rake / Trail' : 'Squat Trasero'}
              </p>
              <p className="mt-1 text-lg font-bold text-sky-300 tabular-nums">
                {isMoto
                  ? `${profile.rakeDeg}° / ${profile.trailMm}mm`
                  : `${(hud.rearSquatM * 100).toFixed(1)} cm`}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-3">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                Presupuesto Render
              </p>
              <p className="mt-1 text-lg font-bold text-slate-100 tabular-nums">
                {hud.fps} <span className="text-xs font-normal text-slate-400">FPS</span>
                <span className="ml-2 text-xs font-normal text-slate-400">
                  {hud.drawCalls} DC
                </span>
              </p>
            </div>
          </div>

          {/* Resumen de estado del módulo seleccionado en barra superior */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-xs text-slate-300">
            <span className="font-semibold text-sky-300">
              Vista activa ({NAV_ITEMS.find((n) => n.id === activeSection)?.label}):
            </span>{' '}
            Escena 3D unificada (M4) con Pista Cerrada, Zona Urbana semaforizada, rotonda y Autopista
            2×2 instanciadas, rigs procedurales para los 5 perfiles, iluminación día/atardecer/noche,
            lluvia instanciada y retrovisores{' '}
            <code className="rounded bg-slate-950 px-1.5 py-0.5 text-slate-200">useFBO</code>{' '}
            (256×128).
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
                    className={`flex flex-col items-start rounded-lg border px-3 py-2.5 text-left transition-colors ${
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
                    <p className="mt-1 text-[11px] leading-snug text-slate-400">
                      {v.name} · {v.curbMassKg.toLocaleString('es-ES')} kg · batalla{' '}
                      {v.wheelbaseM.toFixed(3)} m
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controles de carga en batea y tracción */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Configuración de Chasis
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">{profile.summary}</p>

            {hasPayloadOptions && (
              <div className="mt-3">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs text-slate-300">
                  <Weight className="h-3.5 w-3.5 text-amber-400" />
                  Carga variable ({isMoto ? 'N/A' : profile.category === 'suv' ? 'pasajeros/equipaje' : 'batea'})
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
          </div>

          {/* Estado verificado de subsistemas */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              Subsistemas Verificados (M0–M4)
            </h3>
            <ul className="space-y-2 text-xs">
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
      </main>
    </div>
  );
}
