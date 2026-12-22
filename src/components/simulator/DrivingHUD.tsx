import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Power,
  ShieldAlert,
  Timer,
} from 'lucide-react';
import { MISSIONS_BY_ID } from '../../data/missions';
import { BOOTSTRAP_VEHICLE_PROFILES } from '../../core/sim/liveSimState';
import { useVialStore } from '../../store/useVialStore';

function formatGearLabel(gear: number): string {
  if (gear < 0) return 'R';
  if (gear === 0) return 'N';
  return String(gear);
}

export function DrivingHUD() {
  const activeMissionId = useVialStore((s) => s.activeMissionId);
  const selectedVehicleId = useVialStore((s) => s.selectedVehicleId);
  const timeOfDay = useVialStore((s) => s.timeOfDay);
  const officialExamMode = useVialStore((s) => s.officialExamMode);
  const hud = useVialStore((s) => s.hud);

  const triggerTurnSignal = useVialStore((s) => s.triggerTurnSignal);
  const triggerHeadlightsToggle = useVialStore((s) => s.triggerHeadlightsToggle);
  const triggerSideStandToggle = useVialStore((s) => s.triggerSideStandToggle);
  const triggerEngineRestart = useVialStore((s) => s.triggerEngineRestart);

  const mission = MISSIONS_BY_ID[activeMissionId];
  const profile = BOOTSTRAP_VEHICLE_PROFILES[selectedVehicleId];
  const isMoto = profile.category === 'motorcycle';

  const redline = isMoto ? 10500 : profile.id === 'pickup-hilux' ? 4400 : 6500;
  const rpmPct = Math.max(0, Math.min(100, (hud.rpm / redline) * 100));
  const clutchPct = Math.max(0, Math.min(100, hud.clutch * 100));
  const kammPct = Math.max(0, Math.min(100, hud.kammUsageRatio * 100));
  const kammColor =
    hud.kammUsageRatio >= 0.85
      ? '#f43f5e'
      : hud.kammUsageRatio >= 0.65
        ? '#f59e0b'
        : '#34d399';

  const ltrClamped = Math.max(-1, Math.min(1, hud.ltr));
  const ltrPosPct = (ltrClamped * 0.5 + 0.5) * 100;

  const leftActive =
    (hud.turnSignal === 'left' || hud.turnSignal === 'hazards') && hud.turnBlinkOn;
  const rightActive =
    (hud.turnSignal === 'right' || hud.turnSignal === 'hazards') && hud.turnBlinkOn;
  const hazardsActive = hud.turnSignal === 'hazards' && hud.turnBlinkOn;

  const lightsWarn = timeOfDay === 'night' && !hud.headlightsOn;
  const timeLeftS =
    mission?.timeLimitSeconds !== undefined
      ? Math.max(0, mission.timeLimitSeconds - hud.missionElapsedS)
      : null;

  const coachingHint = hud.stalled
    ? 'Motor calado · pulsa I o "Arrancar"'
    : isMoto && hud.sideStandDown
      ? 'Pata lateral abajo · pulsa J para replegar'
      : lightsWarn
        ? 'Noche sin faros · pulsa L para encender'
        : hud.drivelineBindingActive
          ? 'Binding 4H en curva seca · cambia a 2H'
          : hud.missionCompleted
            ? 'Objetivo completado · puedes reiniciar o avanzar'
            : null;
  const activeHint = officialExamMode ? null : coachingHint;

  return (
    <div data-testid="driving-hud" className="pointer-events-none absolute inset-0 z-10">
      {/* Zona superior izquierda (debajo de la barra de cámaras top-3) */}
      <div className="pointer-events-auto absolute left-3 top-14 max-w-[295px] rounded-lg border border-slate-700/80 bg-slate-950/88 px-2.5 py-2 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold text-slate-100">
              <span className="mr-1 rounded bg-sky-500/20 px-1 py-0.5 text-[10px] text-sky-300">
                {mission?.code ?? 'M01'}
              </span>
              {mission?.title ?? 'Práctica libre'}
            </p>
          </div>
          {officialExamMode && (
            <span className="shrink-0 rounded border border-rose-500/50 bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-200">
              SIN AYUDAS
            </span>
          )}
          {timeLeftS !== null && (
            <span
              className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                timeLeftS <= 5
                  ? 'bg-rose-500/20 text-rose-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              <Timer className="h-3 w-3" />
              {timeLeftS.toFixed(1)}s
            </span>
          )}
        </div>

        {/* Progreso de misión */}
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all duration-150"
            style={{ width: `${Math.round(hud.missionProgressRatio * 100)}%` }}
          />
        </div>

        {/* Contadores normativos DGT L/D/E y veredicto */}
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] tabular-nums">
          <div className="flex items-center gap-1">
            <span className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-amber-300">
              L:{hud.faultCounts.L}
            </span>
            <span className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-orange-300">
              D:{hud.faultCounts.D}
            </span>
            <span className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 text-rose-400">
              E:{hud.faultCounts.E}
            </span>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold ${
              hud.verdictPassed
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-rose-500/20 text-rose-300'
            }`}
          >
            {hud.verdictPassed ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : (
              <ShieldAlert className="h-3 w-3" />
            )}
            {hud.verdictPassed ? 'APTO' : 'NO APTO'} · {hud.competencyScore}
          </span>
        </div>

        {/* Alerta de falta reciente o guía contextual */}
        {(hud.latestFaultMessage || activeHint) && (
          <p
            className={`mt-1.5 flex items-center gap-1 truncate rounded border px-1.5 py-0.5 text-[10px] ${
              hud.latestFaultSeverity === 'E' || (!officialExamMode && lightsWarn)
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
            }`}
          >
            <AlertTriangle className="h-3 w-3 shrink-0" />
            <span className="truncate">{activeHint ?? hud.latestFaultMessage}</span>
          </p>
        )}
      </div>

      {/* Clúster periférico inferior */}
      <div className="pointer-events-auto absolute inset-x-3 bottom-2.5 grid grid-cols-12 items-stretch gap-2 rounded-xl border border-slate-700/80 bg-slate-950/90 px-2.5 py-2 backdrop-blur">
        {/* Cols 1-4: Velocímetro, límite DGT, marcha, RPM y Zona de Fricción */}
        <div className="col-span-4 flex flex-col justify-between gap-1 border-r border-slate-800 pr-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-1 tabular-nums">
              <span className="text-xl font-bold leading-none text-slate-100">
                {Math.abs(Math.round(hud.speedKmh))}
              </span>
              <span className="text-[10px] text-slate-400">km/h</span>
            </div>

            <div
              className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-rose-500 bg-slate-100 text-[10px] font-bold text-slate-950 tabular-nums"
              title="Límite de velocidad"
            >
              {hud.speedLimitKmh}
            </div>

            <div className="flex h-7 w-7 items-center justify-center rounded-md border border-sky-500/50 bg-sky-500/15 text-sm font-bold text-sky-300 tabular-nums">
              {formatGearLabel(hud.gear)}
            </div>
          </div>

          {/* Barra RPM */}
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full ${
                rpmPct > 85 ? 'bg-rose-500' : rpmPct > 65 ? 'bg-amber-400' : 'bg-sky-400'
              }`}
              style={{ width: `${rpmPct}%` }}
            />
          </div>

          {/* Barra de Zona de Fricción (0.65 -> 0.28) */}
          <div data-testid="friction-zone-bar" className="flex items-center gap-1.5">
            <span className="shrink-0 text-[9px] uppercase tracking-wide text-slate-400">
              Embr.
            </span>
            <div className="relative h-2 flex-1 overflow-hidden rounded bg-slate-800">
              {/* Banda de mordida 28%..65% (oculta en examen oficial sin ayudas) */}
              {!officialExamMode && (
                <div
                  className="absolute inset-y-0 bg-amber-400/30"
                  style={{ left: '28%', width: '37%' }}
                />
              )}
              <div
                className={`absolute top-0 h-full w-1.5 -translate-x-1/2 rounded-sm ${
                  !officialExamMode && hud.inFrictionZone ? 'bg-emerald-400' : 'bg-sky-300'
                }`}
                style={{ left: `${clutchPct}%` }}
              />
            </div>
            <span
              className={`w-10 text-right text-[9px] tabular-nums ${
                !officialExamMode && hud.inFrictionZone
                  ? 'font-semibold text-emerald-300'
                  : 'text-slate-400'
              }`}
            >
              {!officialExamMode && hud.inFrictionZone ? 'BITE' : `${Math.round(clutchPct)}%`}
            </span>
          </div>
        </div>

        {/* Cols 5-8: Intermitentes, luces, 4x4/pata lateral, encendido y brecha */}
        <div className="col-span-4 flex flex-col justify-between gap-1 border-r border-slate-800 px-1">
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              <button
                type="button"
                id="hud-turn-left"
                onClick={() => triggerTurnSignal('left')}
                aria-label="Intermitente izquierdo"
                className={`flex h-6 w-6 items-center justify-center rounded border text-xs ${
                  leftActive
                    ? 'border-emerald-400 bg-emerald-500/25 text-emerald-300'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                id="hud-hazards"
                onClick={() => triggerTurnSignal('hazards')}
                aria-label="Luces de emergencia"
                className={`flex h-6 w-6 items-center justify-center rounded border text-[10px] font-bold ${
                  hazardsActive
                    ? 'border-rose-400 bg-rose-500/25 text-rose-300'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                ▲
              </button>
              <button
                type="button"
                id="hud-turn-right"
                onClick={() => triggerTurnSignal('right')}
                aria-label="Intermitente derecho"
                className={`flex h-6 w-6 items-center justify-center rounded border text-xs ${
                  rightActive
                    ? 'border-emerald-400 bg-emerald-500/25 text-emerald-300'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              id="hud-headlights"
              onClick={triggerHeadlightsToggle}
              className={`inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] font-medium ${
                hud.headlightsOn
                  ? 'border-sky-400/60 bg-sky-500/20 text-sky-300'
                  : lightsWarn
                    ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Lightbulb className="h-3 w-3" />
              Luces
            </button>
          </div>

          <div className="flex items-center justify-between gap-1 text-[10px]">
            {isMoto ? (
              <button
                type="button"
                id="hud-sidestand"
                onClick={triggerSideStandToggle}
                className={`rounded border px-1.5 py-0.5 font-medium ${
                  hud.sideStandDown
                    ? 'border-rose-400/70 bg-rose-500/20 text-rose-300'
                    : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                }`}
              >
                {hud.sideStandDown ? 'Pata ↓' : 'Pata ↑'}
              </button>
            ) : (
              <span
                className={`rounded border px-1.5 py-0.5 font-semibold ${
                  hud.drivelineBindingActive
                    ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                    : 'border-slate-700 bg-slate-900 text-emerald-300'
                }`}
              >
                {hud.driveMode}
                {hud.drivelineBindingActive ? ' BIND' : ''}
              </span>
            )}

            <button
              type="button"
              id="hud-restart-engine"
              onClick={triggerEngineRestart}
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-medium ${
                hud.stalled
                  ? 'border-rose-400 bg-rose-500/25 text-rose-200'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }`}
            >
              <Power className="h-2.5 w-2.5" />
              {hud.stalled ? 'Arrancar' : 'Motor OK'}
            </button>
          </div>

          <div className="flex items-center justify-between text-[10px] tabular-nums text-slate-300">
            <span>
              Brecha:{' '}
              <strong
                className={
                  hud.headwaySeconds >= 3
                    ? 'text-emerald-300'
                    : hud.headwaySeconds < 1.5
                      ? 'text-rose-400'
                      : 'text-amber-300'
                }
              >
                {hud.headwaySeconds >= 50 ? 'Libre' : `${hud.headwaySeconds.toFixed(1)}s`}
              </strong>
            </span>
            <span>
              TTC:{' '}
              <strong
                className={hud.ttcSeconds < 1.8 ? 'text-rose-400' : 'text-slate-300'}
              >
                {hud.ttcSeconds >= 50 ? '—' : `${hud.ttcSeconds.toFixed(1)}s`}
              </strong>
            </span>
          </div>
        </div>

        {/* Cols 9-12: Dinámica específica (Kamm Moto vs SSF/LTR 4 ruedas) */}
        <div className="col-span-4 flex items-center justify-between gap-2 pl-1">
          {isMoto ? (
            <div
              data-testid="moto-kamm-gauge"
              className="flex w-full items-center justify-between gap-2"
            >
              <svg viewBox="0 0 44 44" className="h-12 w-12 shrink-0" aria-label="Círculo de Kamm">
                <circle cx="22" cy="22" r="19" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
                <circle cx="22" cy="22" r="12" fill="none" stroke="#1e293b" strokeWidth="1" strokeDasharray="2 2" />
                <circle
                  cx="22"
                  cy="22"
                  r={Math.max(2, (kammPct / 100) * 18)}
                  fill="none"
                  stroke={kammColor}
                  strokeWidth="2.5"
                />
                <circle cx="22" cy="22" r="2.2" fill={kammColor} />
              </svg>
              <div className="flex min-w-0 flex-1 flex-col gap-1 text-[10px] tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Inclin.</span>
                  <span className="font-semibold text-slate-100">
                    {hud.leanDeg.toFixed(1)}° ({hud.cossalterShiftDeg.toFixed(1)}°)
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-6 text-[9px] text-slate-400">Del</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded bg-slate-800">
                    <div
                      className="h-full bg-sky-400"
                      style={{ width: `${Math.round(hud.frontBrake * 100)}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-6 text-[9px] text-slate-400">Tras</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded bg-slate-800">
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${Math.round(hud.rearBrake * 100)}%` }}
                    />
                  </div>
                </div>
                {(hud.stoppieActive || hud.lowsideFell) && (
                  <span className="rounded bg-rose-500/25 px-1 text-center text-[9px] font-bold text-rose-300">
                    {hud.lowsideFell ? 'CAÍDA LOWSIDE' : 'LÍMITE STOPPIE'}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div
              data-testid="fourwheel-stability-gauge"
              className="flex w-full flex-col justify-between gap-1 text-[10px] tabular-nums"
            >
              <div className="flex items-center justify-between">
                <span className="text-slate-400">SSF / Squat</span>
                <span
                  className={`font-semibold ${
                    hud.ssf < 1.05 ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {hud.ssf.toFixed(2)} · {(hud.rearSquatM * 100).toFixed(1)}cm
                </span>
              </div>
              <div className="relative h-2.5 w-full overflow-hidden rounded bg-slate-800">
                <div className="absolute inset-y-0 left-1/2 w-px bg-slate-500" />
                <div className="absolute inset-y-0 left-[10%] w-px bg-rose-500/70" />
                <div className="absolute inset-y-0 left-[90%] w-px bg-rose-500/70" />
                <div
                  className={`absolute top-0 h-full w-2 -translate-x-1/2 rounded-sm ${
                    Math.abs(hud.ltr) >= 0.8 ? 'bg-rose-500' : 'bg-sky-400'
                  }`}
                  style={{ left: `${ltrPosPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[9px] text-slate-400">
                <span>LTR {hud.ltr.toFixed(2)}</span>
                <span style={{ color: kammColor }}>Kamm {Math.round(kammPct)}%</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
