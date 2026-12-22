import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Eye,
  FlaskConical,
  Gauge,
  GraduationCap,
  HelpCircle,
  Layers,
  Wrench,
} from 'lucide-react';
import {
  CURRICULUM_MODULES,
  LESSONS_BY_ID,
  filterLessonsByTrack,
  getModuleLessons,
  getModuleQuizQuestions,
  gradeQuizAttempt,
  type ClassroomLabId,
} from '../../data/curriculum';
import { useVialStore } from '../../store/useVialStore';
import type { LearningTrack } from '../../types';
import { ClutchFrictionLab } from './ClutchFrictionLab';
import { PhysicsDynamicsLab } from './PhysicsDynamicsLab';
import { SipdeHazardLab } from './SipdeHazardLab';
import { InspectionLabView } from '../simulator/InspectionLabView';

const TRACK_OPTIONS: readonly { id: LearningTrack; label: string }[] = [
  { id: 'integral', label: 'Integral (48)' },
  { id: 'moto', label: 'Motocicleta' },
  { id: 'four_wheel', label: 'Auto / SUV / Pick-Up' },
];

const LAB_TABS: readonly {
  id: ClassroomLabId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'clutch',
    label: 'Lab 1: Embrague y Fricción',
    subtitle: 'Zona de mordida 0.65–0.28 y calado',
    icon: Gauge,
  },
  {
    id: 'physics',
    label: 'Lab 2: Física Vehicular',
    subtitle: 'SSF/carga en batea y Cossalter/Kamm',
    icon: Activity,
  },
  {
    id: 'inspection',
    label: 'Lab 3: Inspección 3D',
    subtitle: 'T-CLOCS moto y 360° con 4 fallas',
    icon: Wrench,
  },
  {
    id: 'sipde',
    label: 'Lab 4: SIPDE / Smith',
    subtitle: 'Escaneo defensivo en intersecciones',
    icon: Eye,
  },
];

export function VirtualClassroom() {
  const learningTrack = useVialStore((s) => s.learningTrack);
  const completedLessonIds = useVialStore((s) => s.completedLessonIds);
  const moduleQuizScores = useVialStore((s) => s.moduleQuizScores);
  const completedInspectionVehicles = useVialStore((s) => s.completedInspectionVehicles);
  const activeClassroomLab = useVialStore((s) => s.activeClassroomLab);
  const classroomViewMode = useVialStore((s) => s.classroomViewMode);

  const setLearningTrack = useVialStore((s) => s.setLearningTrack);
  const markLessonCompleted = useVialStore((s) => s.markLessonCompleted);
  const recordModuleQuizScore = useVialStore((s) => s.recordModuleQuizScore);
  const openClassroomLab = useVialStore((s) => s.openClassroomLab);
  const setClassroomViewMode = useVialStore((s) => s.setClassroomViewMode);
  const selectMission = useVialStore((s) => s.selectMission);
  const setActiveSection = useVialStore((s) => s.setActiveSection);

  const [selectedModuleId, setSelectedModuleId] = useState<string>(CURRICULUM_MODULES[0]!.id);
  const [selectedLessonId, setSelectedLessonId] = useState<string>('les-01');
  const [quizModuleId, setQuizModuleId] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const trackLessons = useMemo(() => filterLessonsByTrack(learningTrack), [learningTrack]);

  // Asegura que la lección seleccionada exista dentro de la ruta activa
  useEffect(() => {
    const exists = trackLessons.some((l) => l.id === selectedLessonId);
    if (!exists && trackLessons.length > 0) {
      const fallback = trackLessons[0]!;
      setSelectedLessonId(fallback.id);
      setSelectedModuleId(fallback.moduleId);
    }
  }, [trackLessons, selectedLessonId]);

  const activeLesson = LESSONS_BY_ID[selectedLessonId] ?? trackLessons[0];
  const activeModule =
    CURRICULUM_MODULES.find((m) => m.id === (quizModuleId ?? activeLesson?.moduleId ?? selectedModuleId)) ??
    CURRICULUM_MODULES[0]!;

  const quizQuestions = useMemo(
    () => (quizModuleId ? getModuleQuizQuestions(quizModuleId, learningTrack) : []),
    [quizModuleId, learningTrack]
  );

  const quizResult = useMemo(
    () => (quizSubmitted ? gradeQuizAttempt(quizQuestions, quizAnswers) : null),
    [quizSubmitted, quizQuestions, quizAnswers]
  );

  const passedQuizCount = CURRICULUM_MODULES.filter(
    (m) => (moduleQuizScores[m.id] ?? 0) >= 80
  ).length;

  const trackCompletedCount = trackLessons.filter((l) =>
    completedLessonIds.includes(l.id)
  ).length;

  const activeLessonIndex = activeLesson
    ? trackLessons.findIndex((l) => l.id === activeLesson.id)
    : -1;
  const nextLesson =
    activeLessonIndex >= 0 && activeLessonIndex + 1 < trackLessons.length
      ? trackLessons[activeLessonIndex + 1]
      : undefined;

  const handleSelectLesson = (lessonId: string, moduleId: string) => {
    setQuizModuleId(null);
    setQuizSubmitted(false);
    setSelectedModuleId(moduleId);
    setSelectedLessonId(lessonId);
  };

  const handleOpenQuiz = (moduleId: string) => {
    setSelectedModuleId(moduleId);
    setQuizModuleId(moduleId);
    setQuizAnswers({});
    setQuizSubmitted(false);
  };

  const handleSubmitQuiz = () => {
    if (!quizModuleId || quizQuestions.length === 0) return;
    const result = gradeQuizAttempt(quizQuestions, quizAnswers);
    setQuizSubmitted(true);
    recordModuleQuizScore(quizModuleId, result.scorePct);
  };

  const handleJumpMission = (missionId: string) => {
    selectMission(missionId);
    setActiveSection('simulador');
  };

  const isLessonDone = activeLesson ? completedLessonIds.includes(activeLesson.id) : false;

  return (
    <div data-testid="virtual-classroom" className="flex flex-col gap-3">
      {/* Cabecera de Aula Virtual: selector de ruta, conmutador Temario/Labs y progreso */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-400">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Aula Virtual VialPro 3D (8 Módulos · 24 Secciones · 48 Lecciones)
            </h2>
            <p className="text-xs text-slate-400">
              Contenido offline alineado a MSF T-CLOCS, NHTSA/ADTSEA, Smith/SIPDE y DGT Marzo 2026
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Selector de ruta */}
          <div
            role="group"
            aria-label="Ruta de aprendizaje"
            className="flex flex-nowrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1"
          >
            {TRACK_OPTIONS.map((t) => {
              const active = learningTrack === t.id;
              return (
                <button
                  key={t.id}
                  id={`track-${t.id}`}
                  type="button"
                  onClick={() => setLearningTrack(t.id)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Conmutador Temario / Laboratorios */}
          <div className="flex flex-nowrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
            <button
              id="classroom-tab-modules"
              type="button"
              onClick={() => setClassroomViewMode('modules')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                classroomViewMode === 'modules'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Temario y Quizzes
            </button>
            <button
              id="classroom-tab-labs"
              type="button"
              onClick={() => setClassroomViewMode('labs')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                classroomViewMode === 'labs'
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              4 Laboratorios
            </button>
          </div>
        </div>
      </div>

      {/* Tarjetas compactas de progreso */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
            <BookOpen className="h-3.5 w-3.5 text-sky-400" />
            Lecciones completadas ({learningTrack === 'integral' ? 'Integral' : learningTrack === 'moto' ? 'Moto' : '4 Ruedas'})
          </span>
          <span className="text-xs font-semibold text-sky-300 tabular-nums">
            {trackCompletedCount} / {trackLessons.length}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
            <Award className="h-3.5 w-3.5 text-emerald-400" />
            Quizzes aprobados (&gt;= 80 %)
          </span>
          <span className="text-xs font-semibold text-emerald-300 tabular-nums">
            {passedQuizCount} / {CURRICULUM_MODULES.length}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
            <Wrench className="h-3.5 w-3.5 text-amber-400" />
            Vehículos inspeccionados
          </span>
          <span className="text-xs font-semibold text-amber-300 tabular-nums">
            {completedInspectionVehicles.length} / 5
          </span>
        </div>
      </div>

      {/* MODO 1: TEMARIO Y QUIZZES */}
      {classroomViewMode === 'modules' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Barra lateral: 8 módulos, 24 secciones y lecciones filtradas */}
          <aside className="flex max-h-[680px] flex-col gap-2 overflow-y-auto rounded-xl border border-slate-800 bg-slate-900/90 p-3 lg:col-span-4">
            <div className="flex items-center justify-between px-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Layers className="h-3.5 w-3.5 text-sky-400" />
                Plan de Estudios (M1–M8)
              </span>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {CURRICULUM_MODULES.length} módulos
              </span>
            </div>

            {CURRICULUM_MODULES.map((mod) => {
              const modLessons = getModuleLessons(mod.id, learningTrack);
              const modDone = modLessons.filter((l) => completedLessonIds.includes(l.id)).length;
              const quizScore = moduleQuizScores[mod.id];
              const isExpanded = mod.id === selectedModuleId || mod.id === quizModuleId;

              return (
                <div
                  key={mod.id}
                  data-testid={`module-card-${mod.id}`}
                  className={`rounded-lg border transition-colors ${
                    isExpanded
                      ? 'border-sky-500/40 bg-slate-950/90'
                      : 'border-slate-800 bg-slate-950/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedModuleId(mod.id);
                      setQuizModuleId(null);
                      const first = modLessons[0];
                      if (first) setSelectedLessonId(first.id);
                    }}
                    className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left"
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                        Módulo {mod.number}
                      </span>
                      <p className="mt-0.5 text-xs font-semibold leading-snug text-slate-100">
                        {mod.title}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">{mod.normativeRef}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 tabular-nums">
                        {modDone}/{modLessons.length}
                      </span>
                      {quizScore !== undefined && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                            quizScore >= 80
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          Quiz {quizScore}%
                        </span>
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-slate-800/80 px-2.5 py-2">
                      {mod.sections.map((sec) => {
                        const secLessons = sec.lessonIds
                          .map((id) => LESSONS_BY_ID[id])
                          .filter(
                            (l): l is NonNullable<typeof l> =>
                              Boolean(l) &&
                              (learningTrack === 'integral' || l!.tracks.includes(learningTrack))
                          );
                        if (secLessons.length === 0) return null;
                        return (
                          <div key={sec.id} className="mb-2 last:mb-0">
                            <p className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              {sec.title}
                            </p>
                            <div className="mt-1 space-y-1">
                              {secLessons.map((les) => {
                                const active = !quizModuleId && les.id === activeLesson?.id;
                                const done = completedLessonIds.includes(les.id);
                                return (
                                  <button
                                    key={les.id}
                                    id={`lesson-item-${les.id}`}
                                    type="button"
                                    onClick={() => handleSelectLesson(les.id, mod.id)}
                                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[11px] transition-colors ${
                                      active
                                        ? 'bg-sky-500/20 font-medium text-sky-200'
                                        : 'text-slate-300 hover:bg-slate-900'
                                    }`}
                                  >
                                    <span className="line-clamp-1">{les.title}</span>
                                    {done && (
                                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}

                      <button
                        id={`open-quiz-${mod.id}`}
                        type="button"
                        onClick={() => handleOpenQuiz(mod.id)}
                        className={`mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                          quizModuleId === mod.id
                            ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-500/50 hover:text-sky-200'
                        }`}
                      >
                        <HelpCircle className="h-3.5 w-3.5" />
                        Quiz del Módulo {mod.number}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </aside>

          {/* Lector principal de lección o corredor de Quiz */}
          <section className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-5 lg:col-span-8">
            {quizModuleId ? (
              <div data-testid="module-quiz-runner" className="flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                      Evaluación Módulo {activeModule.number}
                    </span>
                    <h3 className="mt-0.5 text-lg font-bold text-slate-100">
                      Quiz: {activeModule.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Responde las {quizQuestions.length} preguntas. Se aprueba con calificación igual o superior al 80 %.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuizModuleId(null)}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-600"
                  >
                    Volver a la lección
                  </button>
                </div>

                <div className="space-y-4">
                  {quizQuestions.map((q, qIdx) => {
                    const selectedIdx = quizAnswers[q.id];
                    const isCorrect = selectedIdx === q.correctIndex;
                    return (
                      <div
                        key={q.id}
                        data-testid={`quiz-question-${q.id}`}
                        className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5"
                      >
                        <p className="text-sm font-medium text-slate-100">
                          <span className="mr-1.5 text-sky-400 tabular-nums">{qIdx + 1}.</span>
                          {q.prompt}
                        </p>
                        <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {q.options.map((opt, oIdx) => {
                            const chosen = selectedIdx === oIdx;
                            let style =
                              'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700';
                            if (quizSubmitted) {
                              if (oIdx === q.correctIndex) {
                                style = 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200';
                              } else if (chosen) {
                                style = 'border-rose-500/60 bg-rose-500/15 text-rose-200';
                              }
                            } else if (chosen) {
                              style = 'border-sky-500/60 bg-sky-500/20 text-sky-200';
                            }
                            return (
                              <button
                                key={oIdx}
                                id={`quiz-opt-${q.id}-${oIdx}`}
                                type="button"
                                disabled={quizSubmitted}
                                onClick={() =>
                                  setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                                }
                                className={`rounded-md border px-3 py-2 text-left text-xs transition-colors disabled:cursor-default ${style}`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {quizSubmitted && (
                          <p
                            className={`mt-2 rounded-md border px-2.5 py-1.5 text-xs ${
                              isCorrect
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                            }`}
                          >
                            <strong>{isCorrect ? 'Correcto:' : 'Explicación normativa:'}</strong>{' '}
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
                  {quizResult ? (
                    <div
                      data-testid="quiz-result-banner"
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold tabular-nums ${
                        quizResult.passed
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                          : 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      <Award className="h-4 w-4" />
                      Resultado: {quizResult.correctCount}/{quizResult.totalCount} ({quizResult.scorePct} %) ·{' '}
                      {quizResult.passed ? 'Aprobado' : 'Requiere repaso (< 80 %)'}
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400 tabular-nums">
                      Respondidas: {Object.keys(quizAnswers).length} / {quizQuestions.length}
                    </span>
                  )}

                  <div className="flex items-center gap-2">
                    {quizSubmitted ? (
                      <button
                        type="button"
                        onClick={() => handleOpenQuiz(quizModuleId)}
                        className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-slate-600"
                      >
                        Reintentar Quiz
                      </button>
                    ) : (
                      <button
                        id="submit-quiz-btn"
                        type="button"
                        onClick={handleSubmitQuiz}
                        className="rounded-lg border border-emerald-500/60 bg-emerald-500/20 px-4 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
                      >
                        Calificar Quiz
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : activeLesson ? (
              <div data-testid="lesson-reader" className="flex h-full flex-col justify-between gap-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="rounded bg-sky-500/15 px-2 py-0.5 font-semibold text-sky-300">
                        Módulo {activeModule.number}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-400 tabular-nums">
                        <Clock className="h-3.5 w-3.5" />
                        {activeLesson.estimatedMinutes} min
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                        {activeModule.normativeRef}
                      </span>
                    </div>
                    {isLessonDone && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Completada
                      </span>
                    )}
                  </div>

                  <h3 className="mt-4 text-xl font-bold tracking-tight text-slate-100">
                    {activeLesson.title}
                  </h3>
                  <p className="mt-1.5 text-sm font-medium text-sky-300/90">
                    {activeLesson.summary}
                  </p>

                  <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-300">
                    {activeLesson.content.map((paragraph, idx) => (
                      <p
                        key={idx}
                        className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-3.5"
                      >
                        {paragraph}
                      </p>
                    ))}
                  </div>

                  {(activeLesson.relatedLabId || activeLesson.relatedMissionId) && (
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {activeLesson.relatedLabId && (
                        <button
                          type="button"
                          onClick={() => openClassroomLab(activeLesson.relatedLabId!)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
                        >
                          <FlaskConical className="h-3.5 w-3.5" />
                          Abrir laboratorio vinculado
                        </button>
                      )}
                      {activeLesson.relatedMissionId && (
                        <button
                          type="button"
                          onClick={() => handleJumpMission(activeLesson.relatedMissionId!)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/20"
                        >
                          <Compass className="h-3.5 w-3.5" />
                          Practicar misión en Simulador 3D
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                  <button
                    id="complete-lesson-btn"
                    type="button"
                    onClick={() => markLessonCompleted(activeLesson.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      isLessonDone
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-sky-500/60 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {isLessonDone ? 'Lección Completada' : 'Marcar Lección Completada'}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenQuiz(activeLesson.moduleId)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-600"
                    >
                      Quiz del Módulo
                    </button>
                    {nextLesson && (
                      <button
                        type="button"
                        onClick={() => handleSelectLesson(nextLesson.id, nextLesson.moduleId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                      >
                        Siguiente Lección
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </section>
        </div>
      ) : (
        /* MODO 2: 4 LABORATORIOS INTERACTIVOS */
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {LAB_TABS.map(({ id, label, subtitle, icon: Icon }) => {
              const active = activeClassroomLab === id;
              return (
                <button
                  key={id}
                  id={`lab-tab-${id}`}
                  type="button"
                  onClick={() => openClassroomLab(id)}
                  className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-sky-500/60 bg-sky-500/15 text-slate-100'
                      : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <Icon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      active ? 'text-sky-400' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <p className="text-xs font-semibold">{label}</p>
                    <p className="text-[11px] text-slate-400">{subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {activeClassroomLab === 'clutch' && <ClutchFrictionLab />}
          {activeClassroomLab === 'physics' && <PhysicsDynamicsLab />}
          {activeClassroomLab === 'inspection' && <InspectionLabView />}
          {activeClassroomLab === 'sipde' && <SipdeHazardLab />}
        </div>
      )}
    </div>
  );
}
