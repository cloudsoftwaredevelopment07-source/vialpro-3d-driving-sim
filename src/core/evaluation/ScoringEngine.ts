import type {
  CompetencyBreakdown,
  DrivingFaultEvent,
  ExamContextMode,
  ExamVerdict,
} from '../../types/evaluation';

export interface CompetencyTelemetryInput {
  /** Puntuación de quiz teórico (0–100). */
  readonly theoryScore?: number;
  /** Puntuación de inspección pre-operacional T-CLOCS / 360° (0–100). */
  readonly inspectionScore?: number;
  /** Proporción del tiempo manteniendo brecha Smith >= 3 s (0–1). */
  readonly safeFollowingRatio?: number;
  /** Número de cuasi-accidentes SIF registrados. */
  readonly sifNearMissCount?: number;
  /** Intervalo medio observado de escaneo de espejos en segundos (óptimo 5–8 s). */
  readonly avgMirrorScanIntervalS?: number;
  /** Índice de suavidad de frenado (0–1). */
  readonly brakeSmoothnessRatio?: number;
}

export interface DgtDisqualificationResult {
  readonly disqualified: boolean;
  readonly reasons: string[];
}

function clamp100(v: number): number {
  if (v < 0) return 0;
  if (v > 100) return 100;
  return v;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export function countFaultsBySeverity(faults: readonly DrivingFaultEvent[]): {
  L: number;
  D: number;
  E: number;
} {
  let L = 0;
  let D = 0;
  let E = 0;
  for (const f of faults) {
    if (f.severity === 'L') L += 1;
    else if (f.severity === 'D') D += 1;
    else if (f.severity === 'E') E += 1;
  }
  return { L, D, E };
}

/**
 * Matriz exacta de suspenso DGT Marzo 2026:
 * - Circuito Cerrado: No Apto si E >= 1 || D >= 2 || (D >= 1 && L >= 2) || L >= 4
 * - Circulación Abierta: No Apto si E >= 1 || D >= 2 || (D >= 1 && L >= 5) || L >= 10
 */
export function isDgtDisqualified(
  mode: ExamContextMode,
  counts: { L: number; D: number; E: number }
): DgtDisqualificationResult {
  const reasons: string[] = [];

  if (counts.E >= 1) {
    reasons.push(`${counts.E} falta(s) Eliminatoria(s) (umbral: >= 1 E)`);
  }
  if (counts.D >= 2) {
    reasons.push(`${counts.D} faltas Deficientes (umbral: >= 2 D)`);
  }

  if (mode === 'circuito_cerrado') {
    if (counts.D >= 1 && counts.L >= 2) {
      reasons.push(
        `Combinación ${counts.D} D + ${counts.L} L en circuito cerrado (umbral: >= 1 D y >= 2 L)`
      );
    }
    if (counts.L >= 4) {
      reasons.push(`${counts.L} faltas Leves en circuito cerrado (umbral: >= 4 L)`);
    }
  } else {
    if (counts.D >= 1 && counts.L >= 5) {
      reasons.push(
        `Combinación ${counts.D} D + ${counts.L} L en circulación abierta (umbral: >= 1 D y >= 5 L)`
      );
    }
    if (counts.L >= 10) {
      reasons.push(`${counts.L} faltas Leves en circulación abierta (umbral: >= 10 L)`);
    }
  }

  return {
    disqualified: reasons.length > 0,
    reasons,
  };
}

/**
 * Calcula el Índice de Competencia (0–100) ponderado exactamente en 4 ejes de 25 %:
 * 1. Teoría / Inspección Pre-Operacional
 * 2. Control Mecánico
 * 3. Cumplimiento Vial
 * 4. Seguridad Defensiva (brecha >=3 s, cero SIF, espejos cada 5–8 s, suavidad de frenado)
 */
export function computeCompetencyBreakdown(
  input: CompetencyTelemetryInput,
  faults: readonly DrivingFaultEvent[]
): CompetencyBreakdown {
  // Eje 1: Teoría / Inspección (25%)
  const theory = clamp100(input.theoryScore ?? 100);
  const inspection = clamp100(input.inspectionScore ?? 100);
  const theoryInspection = round1(theory * 0.5 + inspection * 0.5);

  // Eje 2: Control Mecánico (25%)
  let mechanicalPenalty = 0;
  for (const f of faults) {
    if (
      f.category === 'stall' ||
      f.category === 'driveline_4h_dry' ||
      f.category === 'ltr_critical' ||
      f.category === 'parking' ||
      f.category === 'a2_time' ||
      f.category === 'a2_speed' ||
      f.category === 'moto_fall'
    ) {
      mechanicalPenalty += f.severity === 'E' ? 40 : f.severity === 'D' ? 20 : 8;
    }
  }
  const mechanicalControl = round1(clamp100(100 - mechanicalPenalty));

  // Eje 3: Cumplimiento Vial (25%)
  let compliancePenalty = 0;
  for (const f of faults) {
    compliancePenalty += f.severity === 'E' ? 45 : f.severity === 'D' ? 22 : 8;
  }
  const trafficCompliance = round1(clamp100(100 - compliancePenalty));

  // Eje 4: Seguridad Defensiva (25%)
  const safeFollow = clamp100((input.safeFollowingRatio ?? 1) * 100);
  const smoothness = clamp100((input.brakeSmoothnessRatio ?? 1) * 100);
  const sifPenalty = Math.max(0, input.sifNearMissCount ?? 0) * 28;

  let mirrorScore = 100;
  if (input.avgMirrorScanIntervalS !== undefined) {
    const interval = input.avgMirrorScanIntervalS;
    if (interval > 8) {
      mirrorScore = clamp100(100 - (interval - 8) * 10);
    } else if (interval < 2.5) {
      mirrorScore = clamp100(100 - (2.5 - interval) * 8);
    }
  }

  const defensiveSafety = round1(
    clamp100(safeFollow * 0.4 + mirrorScore * 0.3 + smoothness * 0.3 - sifPenalty)
  );

  const overallScore = round1(
    clamp100(
      theoryInspection * 0.25 +
        mechanicalControl * 0.25 +
        trafficCompliance * 0.25 +
        defensiveSafety * 0.25
    )
  );

  return {
    theoryInspection,
    mechanicalControl,
    trafficCompliance,
    defensiveSafety,
    overallScore,
  };
}

export function evaluateExamVerdict(
  mode: ExamContextMode,
  faults: readonly DrivingFaultEvent[],
  telemetryInput: CompetencyTelemetryInput = {}
): ExamVerdict {
  const counts = countFaultsBySeverity(faults);
  const disq = isDgtDisqualified(mode, counts);
  const competency = computeCompetencyBreakdown(telemetryInput, faults);

  return {
    passed: !disq.disqualified,
    mode,
    counts,
    disqualificationReasons: disq.reasons,
    competency,
  };
}
