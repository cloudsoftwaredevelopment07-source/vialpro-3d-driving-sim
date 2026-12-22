/**
 * Generador offline de examen teórico aleatorio (30 preguntas M1–M8),
 * consolidación normativa DGT Marzo 2026, HTML imprimible seguro
 * y documento binario PDF (%PDF-1.4, WinAnsiEncoding) sin librerías externas.
 */

import type {
  CompetencyBreakdown,
  DriveMode4x4,
  DrivingFaultEvent,
  ExamContextMode,
  ExamVerdict,
  LearningTrack,
  QuizQuestion,
  TransmissionType,
  VehicleId,
} from '../../types';
import { CURRICULUM_MODULES, QUIZ_QUESTIONS } from '../../data/curriculum';
import { computeCompetencyBreakdown } from '../evaluation/ScoringEngine';
import { mulberry32 } from '../graphics/ProceduralPBR';
import {
  BOOTSTRAP_VEHICLE_PROFILES,
  computeBootstrapDynamicMetrics,
} from '../sim/liveSimState';

export const OFFICIAL_THEORY_QUESTION_COUNT = 30;
export const OFFICIAL_THEORY_MAX_ERRORS = 3;
export const OFFICIAL_THEORY_MIN_SCORE_PCT = 90;

export interface OfficialTheoryExamResult {
  readonly seed: number;
  readonly track: LearningTrack;
  readonly totalCount: number;
  readonly correctCount: number;
  readonly errorCount: number;
  readonly scorePct: number;
  readonly passed: boolean;
  readonly moduleBreakdown: Record<string, { correct: number; total: number }>;
  readonly completedAtIso: string;
}

export interface OfficialPracticalStageRecord {
  readonly stage: ExamContextMode;
  readonly missionId: string;
  readonly missionTitle: string;
  readonly vehicleId: VehicleId;
  readonly transmission: TransmissionType;
  readonly driveMode: DriveMode4x4;
  readonly payloadKg: number;
  readonly durationS: number;
  readonly progressRatio: number;
  readonly verdict: ExamVerdict;
  readonly faults: DrivingFaultEvent[];
  readonly replayId?: string;
  readonly completedAtIso: string;
}

export interface CertificateReportInput {
  readonly candidateName: string;
  readonly learningTrack: LearningTrack;
  readonly selectedVehicleId: VehicleId;
  readonly transmission: TransmissionType;
  readonly driveMode: DriveMode4x4;
  readonly payloadKg: number;
  readonly theoryExam: OfficialTheoryExamResult | null;
  readonly moduleQuizScores: Record<string, number>;
  readonly completedInspectionVehicles: readonly VehicleId[];
  readonly practicalClosed: OfficialPracticalStageRecord | null;
  readonly practicalOpen: OfficialPracticalStageRecord | null;
  readonly recentFaults?: readonly DrivingFaultEvent[];
  readonly issuedAtIso?: string;
}

export interface CertificateReportData {
  readonly folio: string;
  readonly issuedAtIso: string;
  readonly candidateName: string;
  readonly learningTrack: LearningTrack;
  readonly vehicleId: VehicleId;
  readonly vehicleName: string;
  readonly vehicleOemRef: string;
  readonly transmission: TransmissionType;
  readonly driveMode: DriveMode4x4;
  readonly payloadKg: number;
  readonly ssf: number;
  readonly globalPassed: boolean;
  readonly globalStatusLabel: 'APTO — CERTIFICADO' | 'NO APTO' | 'EN PROGRESO';
  readonly theorySummary: {
    readonly attempted: boolean;
    readonly passed: boolean;
    readonly correctCount: number;
    readonly totalCount: number;
    readonly errorCount: number;
    readonly scorePct: number;
  };
  readonly inspectionPassed: boolean;
  readonly closedTrackSummary: OfficialPracticalStageRecord | null;
  readonly openTrafficSummary: OfficialPracticalStageRecord | null;
  readonly competency: CompetencyBreakdown;
  readonly faults: DrivingFaultEvent[];
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

/**
 * Construye un examen teórico determinístico de 30 preguntas garantizando
 * cobertura estratificada de los 8 módulos (mínimo 3 preguntas por módulo M1–M8).
 */
export function buildRandomizedTheoryExam(
  seed: number,
  track: LearningTrack = 'integral',
  count = OFFICIAL_THEORY_QUESTION_COUNT
): QuizQuestion[] {
  const rng = mulberry32(seed >>> 0);
  const selected: QuizQuestion[] = [];
  const usedIds = new Set<string>();

  // 1. 3 preguntas por cada uno de los 8 módulos (24 preguntas base)
  for (const mod of CURRICULUM_MODULES) {
    const inMod = QUIZ_QUESTIONS.filter((q) => q.moduleId === mod.id);
    const preferred =
      track === 'integral'
        ? inMod
        : inMod.filter((q) => q.tracks.includes(track));
    const fallback =
      track === 'integral'
        ? []
        : inMod.filter((q) => !q.tracks.includes(track));

    const ordered = [
      ...shuffleWithRng(preferred, rng),
      ...shuffleWithRng(fallback, rng),
    ];

    const pickCount = Math.min(3, ordered.length, count - selected.length);
    for (let i = 0; i < pickCount; i += 1) {
      const q = ordered[i]!;
      if (!usedIds.has(q.id)) {
        usedIds.add(q.id);
        selected.push(q);
      }
    }
  }

  // 2. Completar las restantes sin duplicados priorizando la ruta activa
  if (selected.length < count) {
    const remaining = QUIZ_QUESTIONS.filter((q) => !usedIds.has(q.id));
    const preferredRem =
      track === 'integral'
        ? remaining
        : remaining.filter((q) => q.tracks.includes(track));
    const fallbackRem =
      track === 'integral'
        ? []
        : remaining.filter((q) => !q.tracks.includes(track));

    const pool = [
      ...shuffleWithRng(preferredRem, rng),
      ...shuffleWithRng(fallbackRem, rng),
    ];

    for (const q of pool) {
      if (selected.length >= count) break;
      usedIds.add(q.id);
      selected.push(q);
    }
  }

  // 3. Barajado final del examen completo
  return shuffleWithRng(selected, rng);
}

export function gradeOfficialTheoryExam(
  questions: readonly QuizQuestion[],
  answers: Record<string, number>,
  seed: number,
  track: LearningTrack,
  completedAtIso: string = new Date().toISOString()
): OfficialTheoryExamResult {
  const totalCount = questions.length;
  let correctCount = 0;
  const moduleBreakdown: Record<string, { correct: number; total: number }> = {};

  for (const q of questions) {
    const bucket = moduleBreakdown[q.moduleId] ?? { correct: 0, total: 0 };
    bucket.total += 1;
    if (answers[q.id] === q.correctIndex) {
      correctCount += 1;
      bucket.correct += 1;
    }
    moduleBreakdown[q.moduleId] = bucket;
  }

  const errorCount = totalCount - correctCount;
  const scorePct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
  const passed =
    totalCount > 0 &&
    errorCount <= OFFICIAL_THEORY_MAX_ERRORS &&
    scorePct >= OFFICIAL_THEORY_MIN_SCORE_PCT;

  return {
    seed,
    track,
    totalCount,
    correctCount,
    errorCount,
    scorePct,
    passed,
    moduleBreakdown,
    completedAtIso,
  };
}

/** Calcula un folio hexadecimal determinístico FNV-1a de 32 bits. */
export function computeDeterministicFolio(
  candidateName: string,
  vehicleId: VehicleId,
  issuedAtIso: string
): string {
  const raw = `${candidateName.trim().toUpperCase()}|${vehicleId}|${issuedAtIso}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const suffix = (hash & 0xffffff).toString(16).toUpperCase().padStart(6, '0');
  return `VP3D-2026-${suffix}`;
}

export function buildCertificateReport(
  input: CertificateReportInput
): CertificateReportData {
  const issuedAtIso = input.issuedAtIso ?? new Date().toISOString();
  const safeName = input.candidateName.trim() || 'Alumno VialPro 3D';
  const profile = BOOTSTRAP_VEHICLE_PROFILES[input.selectedVehicleId];
  const { ssf } = computeBootstrapDynamicMetrics(
    input.selectedVehicleId,
    input.payloadKg
  );
  const folio = computeDeterministicFolio(safeName, input.selectedVehicleId, issuedAtIso);

  const inspectionPassed = input.completedInspectionVehicles.includes(
    input.selectedVehicleId
  );

  // Estimación parcial por quizzes solo si el examen oficial aún no ha sido presentado
  const moduleValues = Object.values(input.moduleQuizScores);
  const estimatedQuizAvg =
    moduleValues.length > 0
      ? Math.round(moduleValues.reduce((sum, v) => sum + v, 0) / CURRICULUM_MODULES.length)
      : 0;

  const theoryScore = input.theoryExam ? input.theoryExam.scorePct : estimatedQuizAvg;
  const inspectionScore = inspectionPassed
    ? 100
    : input.completedInspectionVehicles.length > 0
      ? 60
      : 0;

  const faults: DrivingFaultEvent[] = [
    ...(input.practicalClosed?.faults ?? []),
    ...(input.practicalOpen?.faults ?? []),
    ...(!input.practicalClosed && !input.practicalOpen && input.recentFaults
      ? input.recentFaults
      : []),
  ].sort((a, b) => a.timestampS - b.timestampS);

  const stageVerdicts = [
    input.practicalClosed?.verdict,
    input.practicalOpen?.verdict,
  ].filter((v): v is ExamVerdict => Boolean(v));

  let competency: CompetencyBreakdown;
  if (stageVerdicts.length > 0) {
    const avgDef =
      stageVerdicts.reduce((acc, v) => acc + v.competency.defensiveSafety, 0) /
      stageVerdicts.length;
    const base = computeCompetencyBreakdown(
      { theoryScore, inspectionScore },
      faults
    );
    const defensiveSafety = Math.round(avgDef * 10) / 10;
    const overallScore =
      Math.round(
        (base.theoryInspection * 0.25 +
          base.mechanicalControl * 0.25 +
          base.trafficCompliance * 0.25 +
          defensiveSafety * 0.25) *
          10
      ) / 10;
    competency = {
      ...base,
      defensiveSafety,
      overallScore,
    };
  } else {
    competency = computeCompetencyBreakdown(
      { theoryScore, inspectionScore },
      faults
    );
  }

  const globalPassed = Boolean(
    input.theoryExam?.passed &&
      inspectionPassed &&
      input.practicalClosed?.verdict.passed &&
      input.practicalOpen?.verdict.passed
  );

  const hasFailedStage = Boolean(
    (input.theoryExam && !input.theoryExam.passed) ||
      (input.practicalClosed && !input.practicalClosed.verdict.passed) ||
      (input.practicalOpen && !input.practicalOpen.verdict.passed)
  );

  const globalStatusLabel: CertificateReportData['globalStatusLabel'] = globalPassed
    ? 'APTO — CERTIFICADO'
    : hasFailedStage
      ? 'NO APTO'
      : 'EN PROGRESO';

  return {
    folio,
    issuedAtIso,
    candidateName: safeName,
    learningTrack: input.learningTrack,
    vehicleId: input.selectedVehicleId,
    vehicleName: profile.name,
    vehicleOemRef: profile.oemRef,
    transmission: input.transmission,
    driveMode: input.driveMode,
    payloadKg: input.payloadKg,
    ssf,
    globalPassed,
    globalStatusLabel,
    theorySummary: input.theoryExam
      ? {
          attempted: true,
          passed: input.theoryExam.passed,
          correctCount: input.theoryExam.correctCount,
          totalCount: input.theoryExam.totalCount,
          errorCount: input.theoryExam.errorCount,
          scorePct: input.theoryExam.scorePct,
        }
      : {
          attempted: false,
          passed: false,
          correctCount: 0,
          totalCount: OFFICIAL_THEORY_QUESTION_COUNT,
          errorCount: 0,
          scorePct: estimatedQuizAvg,
        },
    inspectionPassed,
    closedTrackSummary: input.practicalClosed,
    openTrafficSummary: input.practicalOpen,
    competency,
    faults,
  };
}

const WIN_ANSI_MAP: Record<string, number> = {
  '¡': 0xa1,
  '°': 0xb0,
  '·': 0xb7,
  '¿': 0xbf,
  Á: 0xc1,
  É: 0xc9,
  Í: 0xcd,
  Ó: 0xd3,
  Ú: 0xda,
  Ü: 0xdc,
  Ñ: 0xd1,
  á: 0xe1,
  é: 0xe9,
  í: 0xed,
  ó: 0xf3,
  ú: 0xfa,
  ü: 0xfc,
  ñ: 0xf1,
};

/** Escapa texto español para literales PDF Type1 en WinAnsiEncoding. */
export function encodePdfWinAnsi(text: string): string {
  const normalized = text
    .replaceAll('—', '-')
    .replaceAll('–', '-')
    .replaceAll('×', 'x')
    .replaceAll('≥', '>=')
    .replaceAll('≤', '<=');

  let out = '';
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i]!;
    if (ch === '\\') {
      out += '\\\\';
    } else if (ch === '(') {
      out += '\\(';
    } else if (ch === ')') {
      out += '\\)';
    } else {
      const code = ch.charCodeAt(0);
      if (code >= 0x20 && code <= 0x7e) {
        out += ch;
      } else if (WIN_ANSI_MAP[ch] !== undefined) {
        out += `\\${WIN_ANSI_MAP[ch]!.toString(8).padStart(3, '0')}`;
      } else {
        out += '?';
      }
    }
  }
  return out;
}

function pdfText(
  x: number,
  y: number,
  size: number,
  font: 'F1' | 'F2',
  text: string,
  rgb: readonly [number, number, number] = [0.08, 0.12, 0.2]
): string {
  return [
    `${rgb[0].toFixed(2)} ${rgb[1].toFixed(2)} ${rgb[2].toFixed(2)} rg`,
    `BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${encodePdfWinAnsi(text)}) Tj ET`,
  ].join('\n');
}

function pdfRect(
  x: number,
  y: number,
  w: number,
  h: number,
  fillRgb: readonly [number, number, number]
): string {
  return `${fillRgb[0].toFixed(2)} ${fillRgb[1].toFixed(2)} ${fillRgb[2].toFixed(2)} rg\n${x} ${y} ${w} ${h} re f`;
}

/** Genera bytes binarios %PDF-1.4 válidos (1 página A4) 100 % offline. */
export function generateCertificatePdfBytes(
  report: CertificateReportData
): Uint8Array {
  const cmds: string[] = [];

  // Encabezado institucional oscuro
  cmds.push(pdfRect(0, 748, 595, 94, [0.06, 0.09, 0.16]));
  cmds.push(pdfRect(0, 744, 595, 4, [0.22, 0.74, 0.97]));
  cmds.push(pdfText(40, 804, 18, 'F2', 'VIALPRO 3D - CONSTANCIA Y REPORTE NORMATIVO', [0.95, 0.97, 0.99]));
  cmds.push(pdfText(40, 782, 10, 'F1', 'Academia Virtual y Simulador 3D · DGT Marzo 2026 / MSF / Smith-SIPDE', [0.58, 0.76, 0.92]));
  cmds.push(pdfText(40, 762, 10, 'F2', `Folio: ${report.folio}   |   Emitido: ${report.issuedAtIso.slice(0, 19).replace('T', ' ')} UTC`, [0.9, 0.94, 0.98]));

  // Badge de veredicto global
  const statusBg: readonly [number, number, number] = report.globalPassed
    ? [0.06, 0.52, 0.36]
    : report.globalStatusLabel === 'NO APTO'
      ? [0.74, 0.15, 0.25]
      : [0.16, 0.35, 0.62];
  cmds.push(pdfRect(390, 760, 165, 24, statusBg));
  cmds.push(pdfText(400, 769, 9.5, 'F2', report.globalStatusLabel, [1, 1, 1]));

  // Ficha titular y vehículo
  cmds.push(pdfRect(40, 646, 515, 80, [0.95, 0.97, 0.99]));
  cmds.push(pdfText(54, 706, 10, 'F2', 'TITULAR Y CONFIGURACIÓN VEHICULAR EVALUADA', [0.12, 0.2, 0.34]));
  cmds.push(pdfText(54, 686, 12, 'F2', report.candidateName, [0.06, 0.09, 0.16]));
  cmds.push(
    pdfText(
      54,
      668,
      9.5,
      'F1',
      `Vehículo: ${report.vehicleOemRef} (${report.vehicleName}) · Transmisión: ${report.transmission}`,
      [0.2, 0.26, 0.36]
    )
  );
  cmds.push(
    pdfText(
      54,
      654,
      9.5,
      'F1',
      `Tracción: ${report.driveMode} · Carga en batea: ${report.payloadKg} kg · SSF: ${report.ssf.toFixed(2)} · Ruta: ${report.learningTrack}`,
      [0.2, 0.26, 0.36]
    )
  );

  // Resultados normativos por etapa
  cmds.push(pdfText(40, 622, 11, 'F2', '1. RESUMEN DE PRUEBAS OFICIALES (DGT MARZO 2026)'));
  cmds.push(pdfRect(40, 520, 515, 92, [0.97, 0.98, 0.99]));

  const theoryTxt = report.theorySummary.attempted
    ? `${report.theorySummary.passed ? 'APTO' : 'NO APTO'} - ${report.theorySummary.correctCount}/${report.theorySummary.totalCount} (${report.theorySummary.scorePct}%, ${report.theorySummary.errorCount} errores)`
    : `PENDIENTE (estimación quizzes: ${report.theorySummary.scorePct}%)`;
  const inspTxt = report.inspectionPassed
    ? 'APTO - 4 fallas ocultas verificadas (T-CLOCS / 360°)'
    : 'PENDIENTE DE VALIDACIÓN EN EL VEHÍCULO SELECCIONADO';
  const closedTxt = report.closedTrackSummary
    ? `${report.closedTrackSummary.verdict.passed ? 'APTO' : 'NO APTO'} - L:${report.closedTrackSummary.verdict.counts.L} D:${report.closedTrackSummary.verdict.counts.D} E:${report.closedTrackSummary.verdict.counts.E} (${report.closedTrackSummary.missionTitle})`
    : 'PENDIENTE - Matriz: E>=1 | D>=2 | D>=1 y L>=2 | L>=4';
  const openTxt = report.openTrafficSummary
    ? `${report.openTrafficSummary.verdict.passed ? 'APTO' : 'NO APTO'} - L:${report.openTrafficSummary.verdict.counts.L} D:${report.openTrafficSummary.verdict.counts.D} E:${report.openTrafficSummary.verdict.counts.E} (${report.openTrafficSummary.missionTitle})`
    : 'PENDIENTE - Matriz: E>=1 | D>=2 | D>=1 y L>=5 | L>=10';

  cmds.push(pdfText(54, 594, 9.5, 'F2', 'Examen Teórico (30 preg.):', [0.12, 0.2, 0.34]));
  cmds.push(pdfText(205, 594, 9.5, 'F1', theoryTxt));
  cmds.push(pdfText(54, 574, 9.5, 'F2', 'Inspección Pre-Operacional:', [0.12, 0.2, 0.34]));
  cmds.push(pdfText(205, 574, 9.5, 'F1', inspTxt));
  cmds.push(pdfText(54, 554, 9.5, 'F2', 'Práctico Circuito Cerrado:', [0.12, 0.2, 0.34]));
  cmds.push(pdfText(205, 554, 9.5, 'F1', closedTxt));
  cmds.push(pdfText(54, 534, 9.5, 'F2', 'Práctico Circulación Abierta:', [0.12, 0.2, 0.34]));
  cmds.push(pdfText(205, 534, 9.5, 'F1', openTxt));

  // Barras de los 4 ejes del Índice de Competencia (0–100)
  cmds.push(
    pdfText(
      40,
      496,
      11,
      'F2',
      `2. ÍNDICE DE COMPETENCIA GLOBAL: ${report.competency.overallScore.toFixed(1)} / 100`
    )
  );

  const axes: readonly { label: string; score: number; color: readonly [number, number, number] }[] = [
    { label: 'Teoría e Inspección (25%)', score: report.competency.theoryInspection, color: [0.22, 0.74, 0.97] },
    { label: 'Control Mecánico (25%)', score: report.competency.mechanicalControl, color: [0.96, 0.62, 0.04] },
    { label: 'Cumplimiento Vial (25%)', score: report.competency.trafficCompliance, color: [0.06, 0.73, 0.51] },
    { label: 'Seguridad Defensiva (25%)', score: report.competency.defensiveSafety, color: [0.39, 0.4, 0.95] },
  ];

  axes.forEach((ax, idx) => {
    const y = 468 - idx * 28;
    cmds.push(pdfText(44, y + 4, 9.5, 'F1', ax.label));
    cmds.push(pdfRect(205, y, 290, 13, [0.9, 0.92, 0.95]));
    const w = Math.max(2, Math.round((Math.min(100, Math.max(0, ax.score)) / 100) * 290));
    cmds.push(pdfRect(205, y, w, 13, ax.color));
    cmds.push(pdfText(508, y + 3, 9.5, 'F2', `${ax.score.toFixed(1)}`));
  });

  // Historial de faltas registradas (hasta 12 líneas)
  cmds.push(pdfText(40, 348, 11, 'F2', `3. HISTORIAL DE FALTAS REGISTRADAS (${report.faults.length})`));
  cmds.push(pdfRect(40, 96, 515, 240, [0.97, 0.98, 0.99]));

  if (report.faults.length === 0) {
    cmds.push(
      pdfText(
        54,
        312,
        10,
        'F1',
        '0 infracciones registradas en las etapas prácticas evaluadas.',
        [0.06, 0.48, 0.34]
      )
    );
  } else {
    cmds.push(pdfText(52, 318, 8.5, 'F2', 'SEV', [0.25, 0.3, 0.4]));
    cmds.push(pdfText(86, 318, 8.5, 'F2', 'TIEMPO', [0.25, 0.3, 0.4]));
    cmds.push(pdfText(134, 318, 8.5, 'F2', 'VEL.', [0.25, 0.3, 0.4]));
    cmds.push(pdfText(178, 318, 8.5, 'F2', 'DESCRIPCIÓN NORMATIVA', [0.25, 0.3, 0.4]));
    const shown = report.faults.slice(0, 12);
    shown.forEach((f, idx) => {
      const y = 298 - idx * 16;
      const sevColor: readonly [number, number, number] =
        f.severity === 'E'
          ? [0.78, 0.12, 0.24]
          : f.severity === 'D'
            ? [0.78, 0.44, 0.04]
            : [0.1, 0.48, 0.72];
      const msg = f.message.length > 68 ? `${f.message.slice(0, 65)}...` : f.message;
      cmds.push(pdfText(54, y, 8.5, 'F2', f.severity, sevColor));
      cmds.push(pdfText(86, y, 8.5, 'F1', `${f.timestampS.toFixed(1)} s`));
      cmds.push(pdfText(134, y, 8.5, 'F1', `${Math.round(f.speedKmh)} km/h`));
      cmds.push(pdfText(178, y, 8.5, 'F1', msg));
    });
  }

  // Pie de página
  cmds.push(pdfRect(40, 64, 515, 1, [0.75, 0.8, 0.88]));
  cmds.push(
    pdfText(
      40,
      46,
      8.5,
      'F1',
      'Documento generado 100% offline por VialPro 3D (formato PDF 1.4). Verificación determinística por folio.',
      [0.35, 0.42, 0.52]
    )
  );

  const streamContent = cmds.join('\n');
  const encoder = new TextEncoder();
  const streamBytes = encoder.encode(streamContent);

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamBytes.byteLength} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(encoder.encode(body).byteLength);
    body += obj;
  }

  const xrefOffset = encoder.encode(body).byteLength;
  let xref = `xref\n0 ${objects.length + 1}\n`;
  xref += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]!).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return encoder.encode(body + xref + trailer);
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderCertificatePrintableHtml(
  report: CertificateReportData
): string {
  const faultRows =
    report.faults.length === 0
      ? `<tr><td colspan="4">0 infracciones registradas en las etapas evaluadas.</td></tr>`
      : report.faults
          .map(
            (f) =>
              `<tr><td>${escapeHtml(f.severity)}</td><td>${f.timestampS.toFixed(1)} s</td><td>${Math.round(f.speedKmh)} km/h</td><td>${escapeHtml(f.message)}</td></tr>`
          )
          .join('');

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Reporte VialPro 3D - ${escapeHtml(report.folio)}</title>
  <style>
    body { font-family: system-ui, sans-serif; color: #0f172a; margin: 24px; }
    header { background: #0f172a; color: #f8fafc; padding: 16px 20px; border-bottom: 4px solid #38bdf8; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; }
  </style>
</head>
<body>
  <header>
    <h1>VialPro 3D — Constancia y Reporte Normativo</h1>
    <p>Folio: ${escapeHtml(report.folio)} · ${escapeHtml(report.issuedAtIso)} · Estado: ${escapeHtml(report.globalStatusLabel)}</p>
  </header>
  <section>
    <h2>Titular: ${escapeHtml(report.candidateName)}</h2>
    <p>Vehículo: ${escapeHtml(report.vehicleOemRef)} (${escapeHtml(report.vehicleName)}) · Transmisión: ${escapeHtml(report.transmission)} · Tracción: ${escapeHtml(report.driveMode)} · Carga: ${report.payloadKg} kg · SSF: ${report.ssf.toFixed(2)}</p>
    <p>Índice de Competencia Global: <strong>${report.competency.overallScore.toFixed(1)} / 100</strong></p>
  </section>
  <table>
    <thead><tr><th>Severidad</th><th>Tiempo</th><th>Velocidad</th><th>Descripción Normativa</th></tr></thead>
    <tbody>${faultRows}</tbody>
  </table>
</body>
</html>`;
}

export function downloadCertificatePdf(report: CertificateReportData): string {
  const filename = `${report.folio}.pdf`;
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return filename;
  }

  const pdfBytes = generateCertificatePdfBytes(report);
  const blobBuffer = new ArrayBuffer(pdfBytes.byteLength);
  new Uint8Array(blobBuffer).set(pdfBytes);
  const blob = new Blob([blobBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
  return filename;
}
