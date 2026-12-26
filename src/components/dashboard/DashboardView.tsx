import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Cpu,
  Database,
  Flag,
  Gamepad2,
  GraduationCap,
  Layers,
  PlayCircle,
  ShieldCheck,
  Truck,
  Wrench,
} from 'lucide-react';
import { CURRICULUM_MODULES, LESSONS } from '../../data/curriculum';
import { MISSIONS } from '../../data/missions';
import { estimateSceneDrawCalls } from '../../core/graphics/SceneLayout';
import { progressRepository } from '../../core/persistence/ProgressRepository';
import { buildCertificateReport } from '../../core/reports/CertificateGenerator';
import {
  BOOTSTRAP_VEHICLE_LIST,
  computeBootstrapDynamicMetrics,
} from '../../core/sim/liveSimState';
import { HUD_SYNC_INTERVAL_MS, useVialStore } from '../../store/useVialStore';
import type { VehicleCategory, VehicleId } from '../../types';

const TRACK_LABELS = {
  integral: 'Ruta Integral (Moto + 4 Ruedas)',
  moto: 'Ruta Motocicleta (MSF / A2)',
  four_wheel: 'Ruta Automóvil / SUV / Pick-Up',
} as const;

const AUDIT_CATEGORIES: readonly { id: VehicleCategory; label: string }[] = [
  { id: 'sedan', label: 'Sedán Compacto' },
  { id: 'suv', label: 'SUV AWD' },
  { id: 'pickup', label: 'Pick-Up 4x4/4x2' },
  { id: 'motorcycle', label: 'Motocicleta ABS' },
];

export function DashboardView() {
  const candidateName = useVialStore((s) => s.candidateName);
  const learningTrack = useVialStore((s) => s.learningTrack);
  const selectedVehicleId = useVialStore((s) => s.selectedVehicleId);
  const payloadKg = useVialStore((s) => s.payloadKg);
  const transmissionMode = useVialStore((s) => s.transmissionMode);
  const driveMode = useVialStore((s) => s.driveMode);
  const completedLessonIds = useVialStore((s) => s.completedLessonIds);
  const moduleQuizScores = useVialStore((s) => s.moduleQuizScores);
  const completedInspectionVehicles = useVialStore((s) => s.completedInspectionVehicles);
  const officialTheoryResult = useVialStore((s) => s.officialTheoryResult);
  const officialPracticalClosed = useVialStore((s) => s.officialPracticalClosed);
  const officialPracticalOpen = useVialStore((s) => s.officialPracticalOpen);
  const hud = useVialStore((s) => s.hud);

  const setActiveSection = useVialStore((s) => s.setActiveSection);
  const selectVehicle = useVialStore((s) => s.selectVehicle);
  const setWheelCalibratorOpen = useVialStore((s) => s.setWheelCalibratorOpen);

  const [savedReplayCount, setSavedReplayCount] = useState(0);
  const [missionAttemptCount, setMissionAttemptCount] = useState(0);

  useEffect(() => {
    let active = true;
    void Promise.all([
      progressRepository.listReplayMetas(),
      progressRepository.getMissionAttempts(50),
    ])
      .then(([replays, attempts]) => {
        if (!active) return;
        setSavedReplayCount(replays.length);
        setMissionAttemptCount(attempts.length);
      })
      .catch(() => {
        // Entorno sin IndexedDB disponible: mantener contadores en 0 sin interrumpir UI.
      });
    return () => {
      active = false;
    };
  }, []);

  const report = useMemo(
    () =>
      buildCertificateReport({
        candidateName,
        learningTrack,
        selectedVehicleId,
        transmission: transmissionMode,
        driveMode,
        payloadKg,
        theoryExam: officialTheoryResult,
        moduleQuizScores,
        completedInspectionVehicles,
        practicalClosed: officialPracticalClosed,
        practicalOpen: officialPracticalOpen,
      }),
    [
      candidateName,
      learningTrack,
      selectedVehicleId,
      transmissionMode,
      driveMode,
      payloadKg,
      officialTheoryResult,
      moduleQuizScores,
      completedInspectionVehicles,
      officialPracticalClosed,
      officialPracticalOpen,
    ]
  );

  const passedQuizCount = useMemo(
    () => CURRICULUM_MODULES.filter((m) => (moduleQuizScores[m.id] ?? 0) >= 80).length,
    [moduleQuizScores]
  );

  const drawCallAudit = useMemo(
    () =>
      AUDIT_CATEGORIES.map((c) => ({
        ...c,
        worstCaseDc: estimateSceneDrawCalls({
          category: c.id,
          rain: true,
          shadows: true,
          mirrors: true,
          traffic: true,
        }),
      })),
    []
  );

  const maxWorstCaseDc = Math.max(...drawCallAudit.map((d) => d.worstCaseDc));

  const statusToneClass = report.globalPassed
    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
    : report.globalStatusLabel === 'NO APTO'
      ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
      : 'border-sky-500/50 bg-sky-500/15 text-sky-300';

  const pillars: readonly {
    id: string;
    title: string;
    meta: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
    onOpen: () => void;
  }[] = [
    {
      id: 'dash-open-aula',
      title: 'Aula Virtual',
      meta: `${CURRICULUM_MODULES.length} Módulos · ${LESSONS.length} Lecciones · 4 Labs`,
      desc: 'Formación teórica alineada a MSF, NHTSA/ADTSEA, Smith/SIPDE y DGT Marzo 2026 con laboratorios físicos interactivos.',
      icon: GraduationCap,
      accent: 'text-sky-400',
      onOpen: () => setActiveSection('aula'),
    },
    {
      id: 'dash-open-inspeccion',
      title: 'Inspección 3D Pre-Operacional',
      meta: 'T-CLOCS / 360° · 4 fallas ocultas',
      desc: 'Revisión guiada sobre modelo 3D interactivo para detectar anomalías críticas antes de iniciar la marcha.',
      icon: Wrench,
      accent: 'text-amber-400',
      onOpen: () => setActiveSection('inspeccion'),
    },
    {
      id: 'dash-open-simulador',
      title: 'Simulador 3D 240 Hz',
      meta: `${MISSIONS.length} Misiones · Tráfico IDM/MOBIL`,
      desc: 'Pista cerrada con rampa 12 %, zona urbana semaforizada, rotonda y autopista 2x2 con clima día/noche y lluvia.',
      icon: Compass,
      accent: 'text-emerald-400',
      onOpen: () => setActiveSection('simulador'),
    },
    {
      id: 'dash-open-debrief',
      title: 'Replay 3D y Debriefing',
      meta: 'Buffer 10 Hz · Pines L/D/E',
      desc: 'Reproducción multi-ángulo sincronizada con 4 gráficas vectoriales de telemetría y plan correctivo diagnóstico.',
      icon: PlayCircle,
      accent: 'text-sky-400',
      onOpen: () => setActiveSection('debrief'),
    },
    {
      id: 'dash-open-certificacion',
      title: 'Centro de Certificación',
      meta: 'Examen 30P + Práctico + PDF',
      desc: 'Evaluación teórica aleatoria, examen práctico sin ayudas visuales y emisión instantánea de constancia PDF offline.',
      icon: Award,
      accent: 'text-amber-400',
      onOpen: () => setActiveSection('certificacion'),
    },
  ];

  const axes = [
    { label: 'Teoría / Inspección', value: report.competency.theoryInspection, color: 'bg-sky-400' },
    { label: 'Control Mecánico', value: report.competency.mechanicalControl, color: 'bg-emerald-400' },
    { label: 'Cumplimiento Vial', value: report.competency.trafficCompliance, color: 'bg-amber-400' },
    { label: 'Seguridad Defensiva', value: report.competency.defensiveSafety, color: 'bg-rose-400' },
  ];

  const launchVehicle = (vehicleId: VehicleId, target: 'simulador' | 'inspeccion') => {
    selectVehicle(vehicleId);
    setActiveSection(target);
  };

  return (
    <div data-testid="dashboard-view" className="flex flex-col gap-4">
      {/* Cabecera académica e Índice de Competencia 0–100 */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                VialPro 3D · Plataforma Verificada M0–M9
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusToneClass}`}>
                {report.globalStatusLabel}
              </span>
            </div>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-100">
              Panel de Academia — {candidateName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {TRACK_LABELS[learningTrack]} · Vehículo activo:{' '}
              <span className="font-medium text-slate-200">{report.vehicleOemRef}</span> (
              {transmissionMode} · {driveMode} · +{payloadKg} kg)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              id="dash-open-calibrator"
              type="button"
              onClick={() => setWheelCalibratorOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-sky-500/60 hover:text-sky-200"
            >
              <Gamepad2 className="h-3.5 w-3.5 text-sky-400" />
              Calibrar Volante / Mando
            </button>
            <button
              id="dash-go-certificacion"
              type="button"
              onClick={() => setActiveSection('certificacion')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/60 bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-100 transition-colors hover:bg-sky-500/30"
            >
              <Award className="h-3.5 w-3.5" />
              Centro de Certificación
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-800 pt-4 md:grid-cols-12">
          <div className="flex flex-col justify-center rounded-lg border border-slate-800 bg-slate-950/70 p-3 md:col-span-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Índice de Competencia
            </p>
            <p className="mt-1 text-3xl font-bold text-slate-100 tabular-nums">
              {report.competency.overallScore.toFixed(1)}
              <span className="ml-1 text-sm font-normal text-slate-400">/ 100</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
              Folio {report.folio}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:col-span-9">
            {axes.map((axis) => (
              <div
                key={axis.label}
                className="flex flex-col justify-center rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">{axis.label}</span>
                  <span className="font-semibold text-slate-100 tabular-nums">
                    {axis.value.toFixed(1)} / 100
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full ${axis.color}`}
                    style={{ width: `${Math.max(0, Math.min(100, axis.value))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4 KPIs de avance del alumno */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Lecciones Completadas
            </span>
            <GraduationCap className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-100 tabular-nums">
            {completedLessonIds.length}
            <span className="ml-1 text-sm font-normal text-slate-400">/ {LESSONS.length}</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-400">8 módulos · 24 secciones</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Quizzes y Teórico 30P
            </span>
            <ClipboardCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-100 tabular-nums">
            {passedQuizCount}
            <span className="ml-1 text-sm font-normal text-slate-400">/ {CURRICULUM_MODULES.length}</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
            {officialTheoryResult
              ? `Oficial 30P: ${officialTheoryResult.scorePct.toFixed(0)} % (${officialTheoryResult.passed ? 'APTO' : 'NO APTO'})`
              : 'Examen 30P oficial pendiente'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Inspecciones 3D
            </span>
            <Wrench className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-100 tabular-nums">
            {completedInspectionVehicles.length}
            <span className="ml-1 text-sm font-normal text-slate-400">/ {BOOTSTRAP_VEHICLE_LIST.length}</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-400">T-CLOCS moto y 360° 4 ruedas</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Replays e Intentos
            </span>
            <Database className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-100 tabular-nums">
            {savedReplayCount}
            <span className="ml-1 text-sm font-normal text-slate-400">replays</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
            {missionAttemptCount} intentos en IndexedDB v2
          </p>
        </div>
      </section>

      {/* Ruta de Formación en 5 Pilares */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-100">
            <Flag className="h-4 w-4 text-emerald-400" />
            Ruta de Formación — Acceso Directo
          </h3>
          <span className="text-[11px] text-slate-400">5 pilares integrados offline</span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          {pillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <button
                key={pillar.id}
                id={pillar.id}
                type="button"
                onClick={pillar.onOpen}
                className="flex h-full flex-col items-start rounded-lg border border-slate-800 bg-slate-950/75 p-3 text-left transition-colors hover:border-sky-500/60 hover:bg-slate-950"
              >
                <div className="flex w-full items-center justify-between">
                  <Icon className={`h-5 w-5 ${pillar.accent}`} />
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Abrir →
                  </span>
                </div>
                <p className="mt-2 text-sm font-semibold text-slate-100">{pillar.title}</p>
                <p className="mt-0.5 text-[11px] font-medium text-sky-300">{pillar.meta}</p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{pillar.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Flota calibrada + Auditoría 60 FPS / Producción Vercel */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-100">
              <Truck className="h-4 w-4 text-sky-400" />
              Flota Calibrada (5 Perfiles OEM)
            </h3>
            <span className="text-[11px] text-slate-400">Lanzamiento rápido</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {BOOTSTRAP_VEHICLE_LIST.map((v) => {
              const emptyMetrics = computeBootstrapDynamicMetrics(v.id, 0);
              const maxKg = v.payloadOptionsKg[v.payloadOptionsKg.length - 1] ?? 0;
              const loadedMetrics =
                maxKg > 0 ? computeBootstrapDynamicMetrics(v.id, maxKg) : emptyMetrics;
              const isMoto = v.category === 'motorcycle';
              const isInspected = completedInspectionVehicles.includes(v.id);
              return (
                <div
                  key={v.id}
                  className={`flex flex-col justify-between rounded-lg border p-3 ${
                    v.id === selectedVehicleId
                      ? 'border-sky-500/50 bg-sky-500/10'
                      : 'border-slate-800 bg-slate-950/75'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-100">{v.oemRef}</p>
                        <p className="text-[11px] text-slate-400">{v.name}</p>
                      </div>
                      <span
                        className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: v.accentHex }}
                      />
                    </div>
                    <p className="mt-2 text-[11px] text-slate-300 tabular-nums">
                      {v.powerHp} hp / {v.torqueNm} Nm · {v.curbMassKg.toLocaleString('es-ES')} kg
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                      {isMoto
                        ? `Rake ${v.rakeDeg}° · Trail ${v.trailMm} mm · Cossalter`
                        : maxKg > 0
                          ? `SSF ${emptyMetrics.ssf.toFixed(2)} → ${loadedMetrics.ssf.toFixed(2)} (+${maxKg} kg)`
                          : `SSF ${emptyMetrics.ssf.toFixed(2)} · Batalla ${v.wheelbaseM.toFixed(3)} m`}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      id={`dash-drive-${v.id}`}
                      type="button"
                      onClick={() => launchVehicle(v.id, 'simulador')}
                      className="flex-1 rounded-md border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25"
                    >
                      Conducir
                    </button>
                    <button
                      id={`dash-inspect-${v.id}`}
                      type="button"
                      onClick={() => launchVehicle(v.id, 'inspeccion')}
                      className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                        isInspected
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-500/50 hover:text-amber-200'
                      }`}
                    >
                      {isInspected ? 'Inspeccionado' : 'Inspeccionar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section
          data-testid="production-audit-card"
          className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-5"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-100">
              <Activity className="h-4 w-4 text-emerald-400" />
              Auditoría 60 FPS y Producción Vercel
            </h3>
            <span className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 tabular-nums">
              Máx {maxWorstCaseDc} / 150 DC
            </span>
          </div>

          <p className="text-[11px] text-slate-400">
            Presupuesto determinístico en peor escenario (lluvia + sombras + retrovisor FBO + tráfico IA instanciado):
          </p>

          <div className="mt-2.5 space-y-2">
            {drawCallAudit.map((row) => (
              <div key={row.id} className="rounded-md border border-slate-800 bg-slate-950/75 px-3 py-1.5">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-slate-300">{row.label}</span>
                  <span className={row.worstCaseDc < 150 ? 'font-semibold text-emerald-400' : 'font-semibold text-rose-500'}>
                    {row.worstCaseDc} DC
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={row.worstCaseDc < 150 ? 'h-full rounded-full bg-emerald-400' : 'h-full rounded-full bg-rose-500'}
                    style={{ width: `${Math.min(100, (row.worstCaseDc / 150) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <ul className="mt-3.5 space-y-1.5 border-t border-slate-800 pt-3 text-xs">
            <li className="flex items-center justify-between text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-sky-400" />
                Desacoplamiento Física / HUD
              </span>
              <span className="text-emerald-400 tabular-nums">
                240 Hz / {Math.round(1000 / HUD_SYNC_INTERVAL_MS)} Hz
              </span>
            </li>
            <li className="flex items-center justify-between text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-sky-400" />
                Contexto WebGL / Limpieza GPU
              </span>
              <span className="text-emerald-400">1 Canvas · dispose() OK</span>
            </li>
            <li className="flex items-center justify-between text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Pipeline 100 % Offline
              </span>
              <span className="text-emerald-400">PBR / Audio / PDF</span>
            </li>
            <li className="flex items-center justify-between text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-sky-400" />
                Persistencia Local + Último Render
              </span>
              <span className="text-emerald-400 tabular-nums">
                Dexie v2 · {hud.drawCalls} DC
              </span>
            </li>
            <li className="flex items-center justify-between text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <ClipboardCheck className="h-3.5 w-3.5 text-amber-400" />
                Hardening Despliegue Vercel
              </span>
              <span className="text-emerald-400">404 .env/.git + SPA</span>
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
