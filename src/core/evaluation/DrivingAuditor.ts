import type {
  DrivingFaultEvent,
  ExamContextMode,
  ExamVerdict,
  FaultCategory,
  FaultSeverity,
  SifNearMissEvent,
} from '../../types/evaluation';
import {
  evaluateExamVerdict,
  type CompetencyTelemetryInput,
} from './ScoringEngine';

export interface AuditorFrameInput {
  readonly timestampS: number;
  readonly dt: number;
  readonly x: number;
  readonly z: number;
  readonly speedKmh: number;
  readonly speedLimitKmh: number;
  readonly stalled: boolean;
  readonly inIntersectionDanger?: boolean;
  readonly blockingTraffic?: boolean;
  readonly ranRedLight?: boolean;
  readonly skippedStopSign?: boolean;
  readonly failedRoundaboutYieldTtcS?: number;
  readonly pedestrianConflict?: boolean;
  readonly collisionOccurred?: boolean;
  readonly curbInvasion?: boolean;
  readonly motoFallOccurred?: boolean;
  readonly headwaySeconds?: number;
  readonly ttcSeconds?: number;
  readonly omittedTurnSignal?: boolean;
  readonly isNight?: boolean;
  readonly headlightsOn?: boolean;
  readonly isUnlitRoad?: boolean;
  readonly drivelineBindingActive?: boolean;
  readonly ltr?: number;
  readonly hardBrakeEvent?: boolean;
}

export interface ParkingAuditInput {
  readonly timestampS: number;
  readonly x: number;
  readonly z: number;
  readonly protrusionM: number;
  readonly extraReverseCorrections: number;
}

export interface A2FastCircuitAuditInput {
  readonly timestampS: number;
  readonly x: number;
  readonly z: number;
  readonly elapsedTimeS: number;
  readonly avoidanceSpeedKmh: number;
}

const SEVERITY_RANK: Record<FaultSeverity, number> = { L: 1, D: 2, E: 3 };

/**
 * Auditor normativo determinístico (DGT marzo 2026 + MSF + Smith/SIPDE).
 * Incorpora histeresis y escalado por episodio para evitar duplicaciones ruidosas.
 */
export class DrivingAuditor {
  private faults: DrivingFaultEvent[] = [];
  private sifEvents: SifNearMissEvent[] = [];
  private nextFaultSeq = 1;
  private nextSifSeq = 1;

  private prevStalled = false;
  private stallCount = 0;

  private activeSpeedFaultId: string | null = null;
  private activeSpeedSeverity: FaultSeverity | null = null;

  private noLightsElapsedS = 0;
  private activeLightsFaultId: string | null = null;
  private activeLightsSeverity: FaultSeverity | null = null;

  private bindingElapsedS = 0;
  private lastCooldownByKey = new Map<string, number>();

  private followingElapsedS = 0;
  private totalTrackedDrivingS = 0;
  private safeFollowingS = 0;
  private totalBrakeChecks = 0;
  private smoothBrakeChecks = 0;
  private mirrorScanTimes: number[] = [];

  private canEmit(key: string, timestampS: number, cooldownS: number): boolean {
    const prev = this.lastCooldownByKey.get(key);
    if (prev !== undefined && timestampS - prev < cooldownS) {
      return false;
    }
    this.lastCooldownByKey.set(key, timestampS);
    return true;
  }

  private pushFault(
    timestampS: number,
    severity: FaultSeverity,
    category: FaultCategory,
    message: string,
    x: number,
    z: number,
    speedKmh: number
  ): DrivingFaultEvent {
    const event: DrivingFaultEvent = {
      id: `fault-${this.nextFaultSeq++}`,
      timestampS,
      severity,
      category,
      message,
      positionX: x,
      positionZ: z,
      speedKmh,
    };
    this.faults.push(event);
    return event;
  }

  private pushOrEscalate(
    currentId: string | null,
    currentSev: FaultSeverity | null,
    timestampS: number,
    newSev: FaultSeverity,
    category: FaultCategory,
    message: string,
    x: number,
    z: number,
    speedKmh: number
  ): { id: string; severity: FaultSeverity } {
    if (currentId && currentSev) {
      if (SEVERITY_RANK[newSev] > SEVERITY_RANK[currentSev]) {
        const existing = this.faults.find((f) => f.id === currentId);
        if (existing) {
          existing.severity = newSev;
          existing.message = message;
          existing.timestampS = timestampS;
          existing.speedKmh = speedKmh;
          existing.positionX = x;
          existing.positionZ = z;
        }
        return { id: currentId, severity: newSev };
      }
      return { id: currentId, severity: currentSev };
    }
    const created = this.pushFault(timestampS, newSev, category, message, x, z, speedKmh);
    return { id: created.id, severity: newSev };
  }

  public recordMirrorScan(timestampS: number): void {
    this.mirrorScanTimes.push(timestampS);
  }

  public auditFrame(frame: AuditorFrameInput): void {
    const dt = Math.max(0, Math.min(1, frame.dt));
    const t = frame.timestampS;

    // 1. Eventos inmediatos Eliminatorios (E)
    if (frame.ranRedLight && this.canEmit('red_light', t, 3.0)) {
      this.pushFault(t, 'E', 'stop_signal', 'Rebasó semáforo en fase roja', frame.x, frame.z, frame.speedKmh);
    }
    if (frame.skippedStopSign && this.canEmit('stop_sign', t, 3.0)) {
      this.pushFault(t, 'E', 'stop_signal', 'No se detuvo completamente ante señal de STOP', frame.x, frame.z, frame.speedKmh);
    }
    if (
      frame.failedRoundaboutYieldTtcS !== undefined &&
      frame.failedRoundaboutYieldTtcS < 2.5 &&
      this.canEmit('yield_conflict', t, 3.0)
    ) {
      this.pushFault(
        t,
        'E',
        'stop_signal',
        `Incumplió Ceda el Paso en rotonda generando conflicto (TTC ${frame.failedRoundaboutYieldTtcS.toFixed(1)} s)`,
        frame.x,
        frame.z,
        frame.speedKmh
      );
    }
    if (frame.pedestrianConflict && this.canEmit('pedestrian', t, 3.0)) {
      this.pushFault(t, 'E', 'pedestrian', 'No cedió paso a peatón en paso de cebra', frame.x, frame.z, frame.speedKmh);
    }
    if (frame.collisionOccurred && this.canEmit('collision', t, 2.0)) {
      this.pushFault(t, 'E', 'collision', 'Colisión vehicular u obstáculo', frame.x, frame.z, frame.speedKmh);
    }
    if (frame.curbInvasion && this.canEmit('curb_invasion', t, 2.5)) {
      this.pushFault(t, 'E', 'curb_invasion', 'Invasión de acera o salida del carril pavimentado', frame.x, frame.z, frame.speedKmh);
    }
    if (frame.motoFallOccurred && this.canEmit('moto_fall', t, 3.0)) {
      this.pushFault(t, 'E', 'moto_fall', 'Caída de motocicleta por pérdida de adherencia o equilibrio', frame.x, frame.z, frame.speedKmh);
    }

    // 2. Exceso de velocidad con escalado dentro del mismo episodio: +10..20 L, +20..30 D, >+30 E
    const excessKmh = frame.speedKmh - frame.speedLimitKmh;
    if (excessKmh > 10) {
      const sev: FaultSeverity = excessKmh > 30 ? 'E' : excessKmh > 20 ? 'D' : 'L';
      const updated = this.pushOrEscalate(
        this.activeSpeedFaultId,
        this.activeSpeedSeverity,
        t,
        sev,
        'speeding',
        `Exceso de velocidad de +${excessKmh.toFixed(0)} km/h sobre el límite (${frame.speedLimitKmh} km/h)`,
        frame.x,
        frame.z,
        frame.speedKmh
      );
      this.activeSpeedFaultId = updated.id;
      this.activeSpeedSeverity = updated.severity;
    } else {
      this.activeSpeedFaultId = null;
      this.activeSpeedSeverity = null;
    }

    // 3. Calado de motor en flanco de subida: L libre, D reiterado/bloqueando, E en peligro en intersección
    if (frame.stalled && !this.prevStalled) {
      this.stallCount += 1;
      let sev: FaultSeverity = 'L';
      let msg = 'Calado de motor sin obstaculizar la circulación';
      if (frame.inIntersectionDanger) {
        sev = 'E';
        msg = 'Calado de motor en zona de peligro dentro de intersección';
      } else if (frame.blockingTraffic || this.stallCount >= 2) {
        sev = 'D';
        msg = frame.blockingTraffic
          ? 'Calado de motor bloqueando el flujo vehicular'
          : `Calado de motor reiterado (#${this.stallCount})`;
      }
      this.pushFault(t, sev, 'stall', msg, frame.x, frame.z, frame.speedKmh);
    }
    this.prevStalled = frame.stalled;

    // 4. Seguimiento Smith/SIPDE y riesgo SIF/TTC
    if (frame.speedKmh >= 20) {
      this.totalTrackedDrivingS += dt;
      const hw = frame.headwaySeconds ?? Number.POSITIVE_INFINITY;
      if (hw >= 3.0) {
        this.safeFollowingS += dt;
      }

      if (hw < 1.5) {
        this.followingElapsedS += dt;
        const extreme = hw < 0.75;
        if ((extreme || this.followingElapsedS >= 0.8) && this.canEmit('following', t, 4.0)) {
          this.pushFault(
            t,
            extreme ? 'E' : 'D',
            'following_distance',
            `Distancia de seguimiento insuficiente (${hw.toFixed(2)} s; mínimo 1.5 s / recomendado 3.0 s)`,
            frame.x,
            frame.z,
            frame.speedKmh
          );
        }
      } else {
        this.followingElapsedS = 0;
      }
    }

    const ttc = frame.ttcSeconds ?? Number.POSITIVE_INFINITY;
    if (ttc <= 1.8 && Number.isFinite(ttc)) {
      const critical = ttc <= 0.9;
      const key = critical ? 'ttc_crit' : 'ttc_warn';
      if (this.canEmit(key, t, 3.0)) {
        this.sifEvents.push({
          id: `sif-${this.nextSifSeq++}`,
          timestampS: t,
          ttcSeconds: ttc,
          headwaySeconds: frame.headwaySeconds ?? Number.POSITIVE_INFINITY,
          riskLevel: critical ? 'critical_sif' : 'warning',
          reason: critical
            ? `Cuasi-accidente SIF crítico (TTC ${ttc.toFixed(2)} s)`
            : `Advertencia de colisión frontal (TTC ${ttc.toFixed(2)} s)`,
          positionX: frame.x,
          positionZ: frame.z,
        });
        this.pushFault(
          t,
          critical ? 'E' : 'D',
          'ttc_critical',
          `Evento TTC crítico de ${ttc.toFixed(2)} s`,
          frame.x,
          frame.z,
          frame.speedKmh
        );
      }
    }

    // 5. Omisión de intermitente (L)
    if (frame.omittedTurnSignal && this.canEmit('turn_signal', t, 3.5)) {
      this.pushFault(
        t,
        'L',
        'turn_signal',
        'Omitió señalizar maniobra con intermitente',
        frame.x,
        frame.z,
        frame.speedKmh
      );
    }

    // 6. Circular de noche sin luces: L tras 2 s, escala a D tras 8 s o vía sin iluminar
    if (frame.isNight && !frame.headlightsOn && frame.speedKmh > 5) {
      this.noLightsElapsedS += dt;
      if (this.noLightsElapsedS >= 2.0) {
        const sev: FaultSeverity =
          this.noLightsElapsedS >= 8.0 || Boolean(frame.isUnlitRoad) ? 'D' : 'L';
        const updated = this.pushOrEscalate(
          this.activeLightsFaultId,
          this.activeLightsSeverity,
          t,
          sev,
          'headlights',
          sev === 'D'
            ? 'Circular de noche sin luces en tramo prolongado o sin iluminación'
            : 'Circular de noche con luces apagadas',
          frame.x,
          frame.z,
          frame.speedKmh
        );
        this.activeLightsFaultId = updated.id;
        this.activeLightsSeverity = updated.severity;
      }
    } else {
      this.noLightsElapsedS = 0;
      this.activeLightsFaultId = null;
      this.activeLightsSeverity = null;
    }

    // 7. Giro cerrado con 4H en seco (D) y LTR crítico (D)
    if (frame.drivelineBindingActive) {
      this.bindingElapsedS += dt;
      if (this.bindingElapsedS >= 1.0 && this.canEmit('binding_4h', t, 4.0)) {
        this.pushFault(
          t,
          'D',
          'driveline_4h_dry',
          'Giro cerrado sostenido con tracción 4H en pavimento seco (driveline binding)',
          frame.x,
          frame.z,
          frame.speedKmh
        );
      }
    } else {
      this.bindingElapsedS = 0;
    }

    if (frame.ltr !== undefined && Math.abs(frame.ltr) >= 0.82 && this.canEmit('ltr_crit', t, 3.0)) {
      this.pushFault(
        t,
        'D',
        'ltr_critical',
        `Transferencia lateral de carga crítica (LTR ${Math.abs(frame.ltr).toFixed(2)})`,
        frame.x,
        frame.z,
        frame.speedKmh
      );
    }

    if (frame.hardBrakeEvent !== undefined) {
      this.totalBrakeChecks += 1;
      if (!frame.hardBrakeEvent) {
        this.smoothBrakeChecks += 1;
      }
    }
  }

  public auditParkingResult(input: ParkingAuditInput): void {
    if (input.protrusionM > 1.0) {
      this.pushFault(
        input.timestampS,
        'E',
        'parking',
        `Estacionamiento en batería sobresaliendo ${input.protrusionM.toFixed(2)} m (> 1.0 m)`,
        input.x,
        input.z,
        0
      );
    } else if (input.extraReverseCorrections >= 2) {
      this.pushFault(
        input.timestampS,
        'D',
        'parking',
        `Exceso de correcciones marcha atrás al estacionar (${input.extraReverseCorrections} maniobras)`,
        input.x,
        input.z,
        0
      );
    }
  }

  public auditA2FastCircuitResult(input: A2FastCircuitAuditInput): void {
    if (input.elapsedTimeS > 25.0) {
      this.pushFault(
        input.timestampS,
        'E',
        'a2_time',
        `Superó el tiempo límite del circuito rápido A2 (${input.elapsedTimeS.toFixed(2)} s > 25.0 s)`,
        input.x,
        input.z,
        input.avoidanceSpeedKmh
      );
    }
    if (input.avoidanceSpeedKmh < 50.0) {
      this.pushFault(
        input.timestampS,
        'E',
        'a2_speed',
        `No alcanzó los 50 km/h mínimos en esquiva/frenado A2 (${input.avoidanceSpeedKmh.toFixed(1)} km/h)`,
        input.x,
        input.z,
        input.avoidanceSpeedKmh
      );
    }
  }

  public getFaults(): readonly DrivingFaultEvent[] {
    return [...this.faults];
  }

  public getSifEvents(): readonly SifNearMissEvent[] {
    return [...this.sifEvents];
  }

  public getAvgMirrorScanIntervalS(): number | undefined {
    if (this.mirrorScanTimes.length < 2) return undefined;
    let sum = 0;
    for (let i = 1; i < this.mirrorScanTimes.length; i += 1) {
      sum += (this.mirrorScanTimes[i] ?? 0) - (this.mirrorScanTimes[i - 1] ?? 0);
    }
    return sum / (this.mirrorScanTimes.length - 1);
  }

  public getVerdict(
    mode: ExamContextMode,
    overrides: Partial<CompetencyTelemetryInput> = {}
  ): ExamVerdict {
    const safeFollowingRatio =
      this.totalTrackedDrivingS > 0 ? this.safeFollowingS / this.totalTrackedDrivingS : 1;
    const brakeSmoothnessRatio =
      this.totalBrakeChecks > 0 ? this.smoothBrakeChecks / this.totalBrakeChecks : 1;

    return evaluateExamVerdict(mode, this.faults, {
      safeFollowingRatio,
      brakeSmoothnessRatio,
      sifNearMissCount: this.sifEvents.filter((e) => e.riskLevel === 'critical_sif').length,
      avgMirrorScanIntervalS: this.getAvgMirrorScanIntervalS(),
      ...overrides,
    });
  }

  public reset(): void {
    this.faults = [];
    this.sifEvents = [];
    this.nextFaultSeq = 1;
    this.nextSifSeq = 1;
    this.prevStalled = false;
    this.stallCount = 0;
    this.activeSpeedFaultId = null;
    this.activeSpeedSeverity = null;
    this.noLightsElapsedS = 0;
    this.activeLightsFaultId = null;
    this.activeLightsSeverity = null;
    this.bindingElapsedS = 0;
    this.lastCooldownByKey.clear();
    this.followingElapsedS = 0;
    this.totalTrackedDrivingS = 0;
    this.safeFollowingS = 0;
    this.totalBrakeChecks = 0;
    this.smoothBrakeChecks = 0;
    this.mirrorScanTimes = [];
  }
}

export function createDrivingAuditor(): DrivingAuditor {
  return new DrivingAuditor();
}
