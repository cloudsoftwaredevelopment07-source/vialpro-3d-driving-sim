import { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { CURRICULUM_MODULES } from '../../data/curriculum';
import { VEHICLES } from '../../data/vehicles';
import {
  OFFICIAL_THEORY_MAX_ERRORS,
  OFFICIAL_THEORY_QUESTION_COUNT,
  buildCertificateReport,
  buildRandomizedTheoryExam,
  downloadCertificatePdf,
  gradeOfficialTheoryExam,
} from '../../core/reports/CertificateGenerator';
import { BOOTSTRAP_VEHICLE_LIST } from '../../core/sim/liveSimState';
import { useVialStore } from '../../store/useVialStore';

type CertTab = 'theory' | 'practical' | 'report';

export function CertificationCenter() {
  const candidateName = useVialStore((s) => s.candidateName);
  const learningTrack = useVialStore((s) => s.learningTrack);
  const selectedVehicleId = useVialStore((s) => s.selectedVehicleId);
  const transmissionMode = useVialStore((s) => s.transmissionMode);
  const driveMode = useVialStore((s) => s.driveMode);
  const payloadKg = useVialStore((s) => s.payloadKg);
  const moduleQuizScores = useVialStore((s) => s.moduleQuizScores);
  const completedInspectionVehicles = useVialStore((s) => s.completedInspectionVehicles);
  const officialTheoryResult = useVialStore((s) => s.officialTheoryResult);
  const officialPracticalClosed = useVialStore((s) => s.officialPracticalClosed);
  const officialPracticalOpen = useVialStore((s) => s.officialPracticalOpen);

  const setCandidateName = useVialStore((s) => s.setCandidateName);
  const selectVehicle = useVialStore((s) => s.selectVehicle);
  const setTransmissionMode = useVialStore((s) => s.setTransmissionMode);
  const setPayloadKg = useVialStore((s) => s.setPayloadKg);
  const recordOfficialTheoryResult = useVialStore((s) => s.recordOfficialTheoryResult);
  const startOfficialPracticalExam = useVialStore((s) => s.startOfficialPracticalExam);

  const [tab, setTab] = useState<CertTab>(
    officialPracticalClosed || officialPracticalOpen ? 'report' : 'theory'
  );
  const [examSeed, setExamSeed] = useState<number>(202608);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const examQuestions = useMemo(
    () => buildRandomizedTheoryExam(examSeed, learningTrack, OFFICIAL_THEORY_QUESTION_COUNT),
    [examSeed, learningTrack]
  );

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

  const fullSpec = VEHICLES[selectedVehicleId];

  const handleRegenerateExam = () => {
    setExamSeed((s) => s + 37);
    setAnswers({});
    setSubmitted(false);
  };

  const handleSubmitTheory = () => {
    const result = gradeOfficialTheoryExam(
      examQuestions,
      answers,
      examSeed,
      learningTrack
    );
    setSubmitted(true);
    recordOfficialTheoryResult(result);
  };

  const handleDownloadPdf = () => {
    const filename = downloadCertificatePdf(report);
    setPdfNotice(`Reporte binario generado y descargado: ${filename}`);
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  return (
    <div data-testid="certification-center" className="flex flex-col gap-3">
      {/* Cabecera y configuración del titular/vehículo evaluado */}
      <div className="no-print rounded-xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-400">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Centro de Certificación VialPro 3D (Teórico 30P + Práctico Sin Ayudas + PDF)
              </h2>
              <p className="text-xs text-slate-400">
                Criterios oficiales DGT Marzo 2026: máx. {OFFICIAL_THEORY_MAX_ERRORS} fallos teóricos (90 %),
                inspección T-CLOCS/360° y doble etapa práctica sin ayudas visuales.
              </p>
            </div>
          </div>

          <div className="flex flex-nowrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
            {(
              [
                { id: 'theory', label: 'Teórico 30P', icon: ClipboardCheck },
                { id: 'practical', label: 'Práctico Oficial', icon: ShieldCheck },
                { id: 'report', label: 'Constancia / PDF', icon: FileText },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                id={`cert-tab-${id}`}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  tab === id
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Datos del aspirante y vehículo evaluado */}
        <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-800 pt-3 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <label className="block text-[11px] font-medium text-slate-400" htmlFor="cert-candidate-name">
              Nombre del aspirante
            </label>
            <input
              id="cert-candidate-name"
              aria-label="Nombre del aspirante"
              type="text"
              value={candidateName}
              onChange={(e) => setCandidateName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-5">
            <p className="text-[11px] font-medium text-slate-400">Vehículo a evaluar</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {BOOTSTRAP_VEHICLE_LIST.map((v) => (
                <button
                  key={v.id}
                  id={`cert-vehicle-${v.id}`}
                  type="button"
                  onClick={() => selectVehicle(v.id)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                    selectedVehicleId === v.id
                      ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {v.id === 'moto-cb300r'
                    ? 'CB300R'
                    : v.id === 'sedan-corolla'
                      ? 'Corolla'
                      : v.id === 'suv-rav4'
                        ? 'RAV4'
                        : v.id === 'pickup-hilux'
                          ? 'Hilux'
                          : 'Colorado'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-2 lg:col-span-3">
            {fullSpec.availableTransmissions.length > 0 && (
              <div>
                <p className="text-[11px] font-medium text-slate-400">Transmisión</p>
                <div className="mt-1 flex gap-1">
                  {fullSpec.availableTransmissions.map((tx) => (
                    <button
                      key={tx}
                      id={`cert-tx-${tx}`}
                      type="button"
                      onClick={() => setTransmissionMode(tx)}
                      className={`rounded border px-2 py-1 text-[10px] font-medium ${
                        transmissionMode === tx
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                          : 'border-slate-800 bg-slate-950 text-slate-400'
                      }`}
                    >
                      {tx}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {fullSpec.bed && (
              <div>
                <p className="text-[11px] font-medium text-slate-400">Carga</p>
                <div className="mt-1 flex gap-1">
                  {fullSpec.bed.payloadOptionsKg.map((kg) => (
                    <button
                      key={kg}
                      type="button"
                      onClick={() => setPayloadKg(kg)}
                      className={`rounded border px-1.5 py-1 text-[10px] font-medium tabular-nums ${
                        payloadKg === kg
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                          : 'border-slate-800 bg-slate-950 text-slate-400'
                      }`}
                    >
                      {kg} kg
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Estado de los 4 requisitos */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 text-[11px]">
          {[
            {
              label: 'Teoría 30P',
              ok: Boolean(officialTheoryResult?.passed),
              detail: officialTheoryResult
                ? `${officialTheoryResult.correctCount}/${officialTheoryResult.totalCount} (${officialTheoryResult.scorePct}%)`
                : 'Pendiente',
            },
            {
              label: 'Inspección Pre-Op',
              ok: report.inspectionPassed,
              detail: report.inspectionPassed ? 'Verificada' : 'Pendiente',
            },
            {
              label: 'Circuito Cerrado',
              ok: Boolean(officialPracticalClosed?.verdict.passed),
              detail: officialPracticalClosed
                ? officialPracticalClosed.verdict.passed
                  ? 'APTO'
                  : 'NO APTO'
                : 'Pendiente',
            },
            {
              label: 'Circulación Abierta',
              ok: Boolean(officialPracticalOpen?.verdict.passed),
              detail: officialPracticalOpen
                ? officialPracticalOpen.verdict.passed
                  ? 'APTO'
                  : 'NO APTO'
                : 'Pendiente',
            },
          ].map((req) => (
            <div
              key={req.label}
              className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 ${
                req.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-slate-800 bg-slate-950 text-slate-300'
              }`}
            >
              <span>{req.label}</span>
              <span className="font-semibold tabular-nums">{req.detail}</span>
            </div>
          ))}
        </div>
      </div>

      {/* PESTAÑA 1: EXAMEN TEÓRICO ALEATORIO 30 PREGUNTAS */}
      {tab === 'theory' && (
        <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Examen Teórico Oficial — 30 Preguntas Aleatorias (M1–M8)
              </h3>
              <p className="text-xs text-slate-400 tabular-nums">
                Respondidas: {Object.keys(answers).length} / {examQuestions.length} · Semilla #{examSeed}
              </p>
            </div>
            <button
              id="cert-regenerate-exam-btn"
              type="button"
              onClick={handleRegenerateExam}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Nuevo Sorteo Aleatorio (30 Preguntas)
            </button>
          </div>

          {submitted && officialTheoryResult && (
            <div
              data-testid="official-theory-verdict"
              className={`mb-4 rounded-xl border p-3.5 text-xs ${
                officialTheoryResult.passed
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/50 bg-rose-500/10 text-rose-200'
              }`}
            >
              <p className="inline-flex items-center gap-1.5 text-sm font-bold">
                {officialTheoryResult.passed ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <ShieldAlert className="h-4 w-4" />
                )}
                {officialTheoryResult.passed ? 'APTO TEÓRICO' : 'NO APTO TEÓRICO'} —{' '}
                {officialTheoryResult.correctCount}/{officialTheoryResult.totalCount} (
                {officialTheoryResult.scorePct} %, {officialTheoryResult.errorCount} errores)
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 tabular-nums">
                {CURRICULUM_MODULES.map((m) => {
                  const b = officialTheoryResult.moduleBreakdown[m.id];
                  if (!b) return null;
                  return (
                    <span
                      key={m.id}
                      className="rounded border border-slate-700 bg-slate-950/70 px-2 py-0.5 text-[10px] text-slate-200"
                    >
                      M{m.number}: {b.correct}/{b.total}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          <div className="max-h-[540px] space-y-3 overflow-y-auto pr-1">
            {examQuestions.map((q, idx) => {
              const selected = answers[q.id];
              const isCorrect = selected === q.correctIndex;
              return (
                <div
                  key={q.id}
                  data-testid={`official-theory-question-${idx}`}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 p-3"
                >
                  <p className="text-xs font-semibold text-slate-100">
                    <span className="mr-1.5 text-sky-400 tabular-nums">{idx + 1}.</span>
                    <span className="mr-1.5 rounded bg-slate-800 px-1 py-0.5 text-[10px] text-slate-300">
                      {q.moduleId.toUpperCase()}
                    </span>
                    {q.prompt}
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {q.options.map((opt, oIdx) => {
                      const chosen = selected === oIdx;
                      let cls = 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700';
                      if (submitted) {
                        if (oIdx === q.correctIndex) {
                          cls = 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200';
                        } else if (chosen) {
                          cls = 'border-rose-500/60 bg-rose-500/15 text-rose-200';
                        }
                      } else if (chosen) {
                        cls = 'border-sky-500/60 bg-sky-500/20 text-sky-200';
                      }
                      return (
                        <button
                          key={oIdx}
                          id={`theory-opt-${q.id}-${oIdx}`}
                          type="button"
                          disabled={submitted}
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                          }
                          className={`rounded-md border px-2.5 py-1.5 text-left text-[11px] transition-colors disabled:cursor-default ${cls}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {submitted && (
                    <p
                      className={`mt-2 rounded border px-2 py-1 text-[11px] ${
                        isCorrect
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                          : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                      }`}
                    >
                      {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
            <span className="text-xs text-slate-400 tabular-nums">
              Umbral de aprobación: &gt;= 27 / 30 (máximo 3 fallos).
            </span>
            <button
              id="cert-submit-theory-btn"
              type="button"
              onClick={handleSubmitTheory}
              className="rounded-lg border border-emerald-500/60 bg-emerald-500/20 px-4 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
            >
              Calificar Examen Teórico Oficial
            </button>
          </div>
        </section>
      )}

      {/* PESTAÑA 2: EXAMEN PRÁCTICO OFICIAL SIN AYUDAS VISUALES */}
      {tab === 'practical' && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
              ETAPA 1 · CIRCUITO CERRADO
            </span>
            <h3 className="mt-2 text-base font-bold text-slate-100">
              Prueba de Destreza Sin Ayudas Visuales
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Se desactivan la baliza verde 3D, la flecha de contramanillar, la línea guía del minimapa,
              la banda de mordida del embrague y los consejos del HUD. El modo Demo IA permanece bloqueado.
            </p>
            <p className="mt-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-[11px] text-slate-300 tabular-nums">
              Matriz de suspenso DGT: E &gt;= 1 | D &gt;= 2 | (D &gt;= 1 y L &gt;= 2) | L &gt;= 4
            </p>
            {officialPracticalClosed && (
              <div className="mt-2 rounded-lg border border-slate-700 bg-slate-950/90 px-3 py-2 text-xs tabular-nums">
                Último resultado:{' '}
                <strong
                  className={
                    officialPracticalClosed.verdict.passed ? 'text-emerald-400' : 'text-rose-400'
                  }
                >
                  {officialPracticalClosed.verdict.passed ? 'APTO' : 'NO APTO'}
                </strong>{' '}
                (L:{officialPracticalClosed.verdict.counts.L} D:
                {officialPracticalClosed.verdict.counts.D} E:
                {officialPracticalClosed.verdict.counts.E})
              </div>
            )}
            <button
              id="start-exam-closed-btn"
              type="button"
              onClick={() => startOfficialPracticalExam('circuito_cerrado')}
              className="mt-3 w-full rounded-lg border border-amber-500/60 bg-amber-500/20 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/30"
            >
              Iniciar Circuito Cerrado Sin Ayudas
            </button>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
              ETAPA 2 · CIRCULACIÓN ABIERTA
            </span>
            <h3 className="mt-2 text-base font-bold text-slate-100">
              Prueba Urbana Oficial Sin Ayudas Visuales
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Recorrido evaluado con tráfico IA real, señal STOP, cruce semaforizado y pasos peatonales.
              Al finalizar se guarda automáticamente el replay binario en IndexedDB.
            </p>
            <p className="mt-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-[11px] text-slate-300 tabular-nums">
              Matriz de suspenso DGT: E &gt;= 1 | D &gt;= 2 | (D &gt;= 1 y L &gt;= 5) | L &gt;= 10
            </p>
            {officialPracticalOpen && (
              <div className="mt-2 rounded-lg border border-slate-700 bg-slate-950/90 px-3 py-2 text-xs tabular-nums">
                Último resultado:{' '}
                <strong
                  className={
                    officialPracticalOpen.verdict.passed ? 'text-emerald-400' : 'text-rose-400'
                  }
                >
                  {officialPracticalOpen.verdict.passed ? 'APTO' : 'NO APTO'}
                </strong>{' '}
                (L:{officialPracticalOpen.verdict.counts.L} D:
                {officialPracticalOpen.verdict.counts.D} E:
                {officialPracticalOpen.verdict.counts.E})
              </div>
            )}
            <button
              id="start-exam-open-btn"
              type="button"
              onClick={() => startOfficialPracticalExam('circulacion_abierta')}
              className="mt-3 w-full rounded-lg border border-sky-500/60 bg-sky-500/20 px-4 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
            >
              Iniciar Circulación Abierta Sin Ayudas
            </button>
          </div>
        </section>
      )}

      {/* PESTAÑA 3: CONSTANCIA / REPORTE PDF */}
      {tab === 'report' && (
        <section className="flex flex-col gap-3">
          <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-2.5">
            <span className="text-xs text-slate-300">
              Exportación 100 % offline en formato binario <code className="text-sky-300">%PDF-1.4</code> e impresión limpia A4.
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                id="download-certificate-pdf-btn"
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/60 bg-emerald-500/20 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
              >
                <Download className="h-3.5 w-3.5" />
                Descargar Reporte PDF (.pdf)
              </button>
              <button
                id="print-certificate-btn"
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir / Guardar PDF
              </button>
            </div>
          </div>

          {pdfNotice && (
            <div
              data-testid="pdf-download-notice"
              className="no-print rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
            >
              {pdfNotice}
            </div>
          )}

          {/* Vista previa oficial imprimible */}
          <article
            id="certificate-print-area"
            data-testid="certificate-preview-sheet"
            className="overflow-hidden rounded-xl border border-slate-700 bg-slate-950 shadow-xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-4 border-sky-400 bg-slate-900 px-6 py-4">
              <div>
                <h3 className="text-lg font-bold tracking-tight text-slate-100">
                  VialPro 3D — Constancia y Reporte Normativo
                </h3>
                <p className="text-xs text-slate-400 tabular-nums">
                  Folio: <strong className="text-sky-300">{report.folio}</strong> · Emitido:{' '}
                  {report.issuedAtIso.slice(0, 19).replace('T', ' ')} UTC
                </p>
              </div>
              <span
                className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                  report.globalPassed
                    ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
                    : report.globalStatusLabel === 'NO APTO'
                      ? 'border-rose-500/60 bg-rose-500/20 text-rose-300'
                      : 'border-sky-500/60 bg-sky-500/20 text-sky-300'
                }`}
              >
                {report.globalStatusLabel}
              </span>
            </div>

            <div className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-800 bg-slate-900/70 p-4 md:grid-cols-2">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Titular Evaluado
                  </p>
                  <p className="mt-0.5 text-base font-bold text-slate-100">{report.candidateName}</p>
                  <p className="mt-1 text-xs text-slate-300">
                    Vehículo: <strong>{report.vehicleOemRef}</strong> ({report.vehicleName})
                  </p>
                  <p className="text-xs text-slate-400 tabular-nums">
                    Transmisión: {report.transmission} · Tracción: {report.driveMode} · Carga:{' '}
                    {report.payloadKg} kg · SSF: {report.ssf.toFixed(2)}
                  </p>
                </div>
                <div className="flex flex-col items-start justify-center md:items-end">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Índice de Competencia Global
                  </p>
                  <p className="text-3xl font-bold text-emerald-400 tabular-nums">
                    {report.competency.overallScore.toFixed(1)}{' '}
                    <span className="text-sm font-normal text-slate-400">/ 100</span>
                  </p>
                  <p className="text-[11px] text-slate-400">
                    DGT Marzo 2026 · MSF · Smith/SIPDE
                  </p>
                </div>
              </div>

              {/* 4 ejes de competencia */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {[
                  { label: 'Teoría e Inspección (25 %)', score: report.competency.theoryInspection, color: 'bg-sky-400' },
                  { label: 'Control Mecánico (25 %)', score: report.competency.mechanicalControl, color: 'bg-amber-400' },
                  { label: 'Cumplimiento Vial (25 %)', score: report.competency.trafficCompliance, color: 'bg-emerald-400' },
                  { label: 'Seguridad Defensiva (25 %)', score: report.competency.defensiveSafety, color: 'bg-indigo-400' },
                ].map((ax) => (
                  <div key={ax.label} className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
                    <div className="flex justify-between text-xs tabular-nums">
                      <span className="text-slate-300">{ax.label}</span>
                      <strong className="text-slate-100">{ax.score.toFixed(1)}</strong>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${ax.color}`}
                        style={{ width: `${Math.min(100, Math.max(0, ax.score))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Tabla de historial de faltas */}
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Historial de Faltas Normativas ({report.faults.length})
                </h4>
                <div className="overflow-x-auto rounded-lg border border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900 text-[10px] uppercase text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Sev.</th>
                        <th className="px-3 py-2">Tiempo</th>
                        <th className="px-3 py-2">Velocidad</th>
                        <th className="px-3 py-2">Descripción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 text-slate-300">
                      {report.faults.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-3 py-3 text-emerald-300">
                            0 infracciones registradas en las etapas prácticas evaluadas.
                          </td>
                        </tr>
                      ) : (
                        report.faults.map((f) => (
                          <tr key={f.id}>
                            <td className="px-3 py-2 font-bold text-rose-300">{f.severity}</td>
                            <td className="px-3 py-2 tabular-nums">{f.timestampS.toFixed(1)} s</td>
                            <td className="px-3 py-2 tabular-nums">{Math.round(f.speedKmh)} km/h</td>
                            <td className="px-3 py-2">{f.message}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </article>
        </section>
      )}
    </div>
  );
}
