import { describe, expect, it } from 'vitest';
import type { DrivingFaultEvent, TrafficVehicleState } from '../types';
import {
  computeEgoLeadMetrics,
  createDefaultRoadGraph,
  createPedestrian,
  evaluateCrosswalkConflicts,
  evaluateMobilLaneChange,
  evaluateTrafficSignals,
  projectPointToRoadGraph,
  sampleLanePose,
  stepPedestrians,
  stepTrafficSimulation,
  triggerDefensiveLeadBrake,
} from '../core/traffic';
import {
  DrivingAuditor,
  computeCompetencyBreakdown,
  evaluateExamVerdict,
  isDgtDisqualified,
} from '../core/evaluation';

function makeVehicle(
  id: string,
  laneId: string,
  s: number,
  speedMs: number,
  targetSpeedMs: number,
  lengthM = 4.6
): TrafficVehicleState {
  const graph = createDefaultRoadGraph();
  const pose = sampleLanePose(graph, laneId, s);
  return {
    id,
    laneId,
    s,
    x: pose.x,
    z: pose.z,
    yawRad: pose.yawRad,
    speedMs,
    accelerationMs2: 0,
    lengthM,
    targetSpeedMs,
    colorHex: '#64748b',
    isStoppedForSignal: false,
  };
}

function makeFault(severity: 'L' | 'D' | 'E', idx: number): DrivingFaultEvent {
  return {
    id: `f-${severity}-${idx}`,
    timestampS: idx,
    severity,
    category: 'speeding',
    message: `Falta sintética ${severity}`,
    positionX: 0,
    positionZ: 0,
    speedKmh: 50,
  };
}

describe('M2 — Tráfico IA (IDM/MOBIL/Peatones) y Evaluador DGT/MSF/Smith', () => {
  it('1. RoadGraph y semáforos: proyección a carril y exclusión mutua verde NS vs EO', () => {
    const graph = createDefaultRoadGraph();
    const proj = projectPointToRoadGraph(graph, 0.4, -30);
    expect(proj).not.toBeNull();
    expect(proj?.laneId).toBe('urban-n-in');
    expect(proj?.isCurbInvasion).toBe(false);

    const curb = projectPointToRoadGraph(graph, 6, -30);
    expect(curb?.isCurbInvasion).toBe(true);

    // Verificar en el ciclo completo de 40 s (paso 0.5 s) que NS y EO jamás coinciden en verde
    for (let t = 0; t < 40; t += 0.5) {
      const states = evaluateTrafficSignals(graph.signals, t);
      const ns = states.find((s) => s.id === 'tl-ns');
      const ew = states.find((s) => s.id === 'tl-ew');
      expect(ns && ew).toBeTruthy();
      expect(!(ns?.phase === 'green' && ew?.phase === 'green')).toBe(true);
    }

    // Ventana de rojo simultáneo en t = 19.5 s
    const clearance = evaluateTrafficSignals(graph.signals, 19.5);
    expect(clearance.every((s) => s.phase === 'red')).toBe(true);
  });

  it('2. IDM sin colisiones traseras en cola de 6 vehículos durante 30 s', () => {
    const graph = createDefaultRoadGraph();
    let vehicles: TrafficVehicleState[] = [
      makeVehicle('leader', 'hwy-eb-right', 140, 0, 0, 4.6),
      makeVehicle('v1', 'hwy-eb-right', 120, 22, 22, 4.6),
      makeVehicle('v2', 'hwy-eb-right', 100, 22, 22, 4.6),
      makeVehicle('v3', 'hwy-eb-right', 80, 22, 22, 4.6),
      makeVehicle('v4', 'hwy-eb-right', 60, 22, 22, 4.6),
      makeVehicle('v5', 'hwy-eb-right', 40, 22, 22, 4.6),
    ];

    const dt = 0.05;
    let minObservedGap = Number.POSITIVE_INFINITY;
    for (let step = 0; step < 600; step += 1) {
      vehicles = stepTrafficSimulation(graph, vehicles, [], [], dt, { enableMobil: false });
      for (const v of vehicles) {
        expect(v.speedMs).toBeGreaterThanOrEqual(0);
      }
      const sorted = [...vehicles].sort((a, b) => a.s - b.s);
      for (let i = 0; i < sorted.length - 1; i += 1) {
        const back = sorted[i]!;
        const front = sorted[i + 1]!;
        const gap = front.s - front.lengthM * 0.5 - (back.s + back.lengthM * 0.5);
        if (gap < minObservedGap) minObservedGap = gap;
      }
    }

    expect(minObservedGap).toBeGreaterThan(0.5);
    expect(vehicles.every((v) => v.speedMs < 0.25)).toBe(true);
  });

  it('3. Detención completa ante semáforo rojo antes de la línea y reanudación en verde', () => {
    const graph = createDefaultRoadGraph();
    const lane = graph.lanes['urban-n-in']!;
    const stopLine = lane.stopLineSM!;
    let vehicles: TrafficVehicleState[] = [
      makeVehicle('car-1', 'urban-n-in', 15, 11, 13.8, 4.5),
    ];

    // Fase roja para tl-ns en t = 25 s
    const redSignals = evaluateTrafficSignals(graph.signals, 25);
    expect(redSignals.find((s) => s.id === 'tl-ns')?.phase).toBe('red');

    for (let i = 0; i < 240; i += 1) {
      vehicles = stepTrafficSimulation(graph, vehicles, redSignals, [], 0.05, {
        enableMobil: false,
      });
    }

    const stoppedCar = vehicles[0]!;
    expect(stoppedCar.laneId).toBe('urban-n-in');
    expect(stoppedCar.s + stoppedCar.lengthM * 0.5).toBeLessThanOrEqual(stopLine + 0.05);
    expect(stoppedCar.speedMs).toBe(0);
    expect(stoppedCar.isStoppedForSignal).toBe(true);

    // Cambio a verde en t = 2 s
    const greenSignals = evaluateTrafficSignals(graph.signals, 2);
    expect(greenSignals.find((s) => s.id === 'tl-ns')?.phase).toBe('green');

    for (let i = 0; i < 120; i += 1) {
      vehicles = stepTrafficSimulation(graph, vehicles, greenSignals, [], 0.05, {
        enableMobil: false,
      });
    }

    expect(vehicles[0]!.speedMs).toBeGreaterThan(3.0);
    expect(vehicles[0]!.laneId).toBe('urban-s-out');
  });

  it('4. MOBIL: adelantamiento seguro con carril libre y bloqueo ante seguidor rápido', () => {
    const graph = createDefaultRoadGraph();
    const slowLeader = makeVehicle('slow', 'hwy-eb-right', 90, 12, 12);
    const subject = makeVehicle('subj', 'hwy-eb-right', 72, 22, 27);

    const openDecision = evaluateMobilLaneChange(graph, subject, [slowLeader, subject]);
    expect(openDecision.shouldChange).toBe(true);
    expect(openDecision.targetLaneId).toBe('hwy-eb-left');
    expect(openDecision.direction).toBe('left');

    // Seguidor rápido muy cerca en carril izquierdo debe bloquear el cambio
    const fastFollowerLeft = makeVehicle('fast-left', 'hwy-eb-left', 62, 32, 32);
    const blockedDecision = evaluateMobilLaneChange(graph, subject, [
      slowLeader,
      subject,
      fastFollowerLeft,
    ]);
    expect(blockedDecision.shouldChange).toBe(false);
    expect(blockedDecision.blockedBySafety).toBe(true);
  });

  it('5. Peatones reactivos: espera en verde, cruce en rojo, pausa defensiva y conflicto E en auditor', () => {
    const graph = createDefaultRoadGraph();
    let ped = createPedestrian(graph, 'ped-1', 'cw-urban-north', 1.4);

    const greenSignals = evaluateTrafficSignals(graph.signals, 2);
    ped = stepPedestrians(graph, [ped], greenSignals, 1.0)[0]!;
    expect(ped.state).toBe('waiting');
    expect(ped.progress).toBe(0);

    // Pasa a rojo vehicular -> peatón inicia cruce
    const redSignals = evaluateTrafficSignals(graph.signals, 25);
    ped = stepPedestrians(graph, [ped], redSignals, 2.0)[0]!;
    expect(ped.state).toBe('crossing');
    expect(ped.progress).toBeGreaterThan(0);

    // Vehículo acercándose a alta velocidad con TTC < 1.2 s -> peatón pausa por autopreservación
    const progressBefore = ped.progress;
    ped = stepPedestrians(graph, [ped], redSignals, 0.5, [
      { x: ped.x, z: ped.z - 5, speedMs: 12 },
    ])[0]!;
    expect(ped.progress).toBe(progressBefore);

    // Auditor emite Eliminatoria si el conductor invade el paso con peatón cruzando
    const conflict = evaluateCrosswalkConflicts(graph, [ped], 0, -8.5, 8.0);
    expect(conflict.hasConflict).toBe(true);

    const auditor = new DrivingAuditor();
    auditor.auditFrame({
      timestampS: 10,
      dt: 0.1,
      x: 0,
      z: -8.5,
      speedKmh: 28.8,
      speedLimitKmh: 50,
      stalled: false,
      pedestrianConflict: conflict.hasConflict,
    });
    expect(auditor.getFaults()[0]?.severity).toBe('E');
    expect(auditor.getFaults()[0]?.category).toBe('pedestrian');
  });

  it('6. Matriz exacta de suspenso DGT marzo 2026 (circuito cerrado vs circulación abierta)', () => {
    // Circuito cerrado: No Apto si E>=1 || D>=2 || (D>=1 && L>=2) || L>=4
    expect(isDgtDisqualified('circuito_cerrado', { L: 3, D: 0, E: 0 }).disqualified).toBe(false);
    expect(isDgtDisqualified('circuito_cerrado', { L: 4, D: 0, E: 0 }).disqualified).toBe(true);
    expect(isDgtDisqualified('circuito_cerrado', { L: 1, D: 1, E: 0 }).disqualified).toBe(false);
    expect(isDgtDisqualified('circuito_cerrado', { L: 2, D: 1, E: 0 }).disqualified).toBe(true);
    expect(isDgtDisqualified('circuito_cerrado', { L: 0, D: 2, E: 0 }).disqualified).toBe(true);
    expect(isDgtDisqualified('circuito_cerrado', { L: 0, D: 0, E: 1 }).disqualified).toBe(true);

    // Circulación abierta: No Apto si E>=1 || D>=2 || (D>=1 && L>=5) || L>=10
    expect(isDgtDisqualified('circulacion_abierta', { L: 9, D: 0, E: 0 }).disqualified).toBe(false);
    expect(isDgtDisqualified('circulacion_abierta', { L: 10, D: 0, E: 0 }).disqualified).toBe(true);
    expect(isDgtDisqualified('circulacion_abierta', { L: 4, D: 1, E: 0 }).disqualified).toBe(false);
    expect(isDgtDisqualified('circulacion_abierta', { L: 5, D: 1, E: 0 }).disqualified).toBe(true);
    expect(isDgtDisqualified('circulacion_abierta', { L: 0, D: 2, E: 0 }).disqualified).toBe(true);
    expect(isDgtDisqualified('circulacion_abierta', { L: 0, D: 0, E: 1 }).disqualified).toBe(true);

    // evaluateExamVerdict con faltas reales
    const passVerdict = evaluateExamVerdict('circulacion_abierta', [
      makeFault('D', 1),
      makeFault('L', 2),
      makeFault('L', 3),
      makeFault('L', 4),
      makeFault('L', 5),
    ]);
    expect(passVerdict.passed).toBe(true);
    expect(passVerdict.counts).toEqual({ L: 4, D: 1, E: 0 });
  });

  it('7. DrivingAuditor: escalado por velocidad/calado, luces nocturnas, 4H seco, LTR, estacionamiento y A2', () => {
    const auditor = new DrivingAuditor();

    // Velocidad dentro de un mismo episodio escala L -> D -> E sin duplicar
    auditor.auditFrame({
      timestampS: 1, dt: 0.1, x: 0, z: 0, speedKmh: 65, speedLimitKmh: 50, stalled: false,
    });
    auditor.auditFrame({
      timestampS: 1.5, dt: 0.1, x: 0, z: 0, speedKmh: 76, speedLimitKmh: 50, stalled: false,
    });
    auditor.auditFrame({
      timestampS: 2.0, dt: 0.1, x: 0, z: 0, speedKmh: 85, speedLimitKmh: 50, stalled: false,
    });
    const speedFaults = auditor.getFaults().filter((f) => f.category === 'speeding');
    expect(speedFaults).toHaveLength(1);
    expect(speedFaults[0]?.severity).toBe('E');

    // Calados: 1º libre (L), 2º reiterado (D), 3º en peligro en intersección (E)
    auditor.auditFrame({ timestampS: 4, dt: 0.1, x: 0, z: 0, speedKmh: 0, speedLimitKmh: 50, stalled: true });
    auditor.auditFrame({ timestampS: 4.5, dt: 0.1, x: 0, z: 0, speedKmh: 0, speedLimitKmh: 50, stalled: false });
    auditor.auditFrame({ timestampS: 5, dt: 0.1, x: 0, z: 0, speedKmh: 0, speedLimitKmh: 50, stalled: true });
    auditor.auditFrame({ timestampS: 5.5, dt: 0.1, x: 0, z: 0, speedKmh: 0, speedLimitKmh: 50, stalled: false });
    auditor.auditFrame({
      timestampS: 6, dt: 0.1, x: 0, z: 0, speedKmh: 0, speedLimitKmh: 50, stalled: true, inIntersectionDanger: true,
    });
    const stallFaults = auditor.getFaults().filter((f) => f.category === 'stall');
    expect(stallFaults.map((f) => f.severity)).toEqual(['L', 'D', 'E']);

    // Luces nocturnas, 4H seco sostenido, LTR crítico, omisión intermitente (5 frames de 0.5 s = 2.5 s)
    for (let i = 0; i < 5; i += 1) {
      auditor.auditFrame({
        timestampS: 10 + i * 0.5, dt: 0.5, x: 0, z: 0, speedKmh: 35, speedLimitKmh: 50, stalled: false,
        isNight: true, headlightsOn: false, omittedTurnSignal: true, drivelineBindingActive: true, ltr: 0.88,
      });
    }
    expect(auditor.getFaults().some((f) => f.category === 'headlights' && f.severity === 'L')).toBe(true);
    expect(auditor.getFaults().some((f) => f.category === 'turn_signal' && f.severity === 'L')).toBe(true);
    expect(auditor.getFaults().some((f) => f.category === 'driveline_4h_dry' && f.severity === 'D')).toBe(true);
    expect(auditor.getFaults().some((f) => f.category === 'ltr_critical' && f.severity === 'D')).toBe(true);

    // Estacionamiento y circuito rápido A2
    auditor.auditParkingResult({ timestampS: 20, x: 0, z: 0, protrusionM: 1.25, extraReverseCorrections: 0 });
    auditor.auditParkingResult({ timestampS: 22, x: 0, z: 0, protrusionM: 0.2, extraReverseCorrections: 2 });
    auditor.auditA2FastCircuitResult({ timestampS: 30, x: 0, z: 0, elapsedTimeS: 25.4, avoidanceSpeedKmh: 47.5 });

    const cats = auditor.getFaults().map((f) => `${f.category}:${f.severity}`);
    expect(cats).toContain('parking:E');
    expect(cats).toContain('parking:D');
    expect(cats).toContain('a2_time:E');
    expect(cats).toContain('a2_speed:E');
  });

  it('8. Eventos defensivos SIF/TTC e Índice de Competencia ponderado en 4 ejes de 25 %', () => {
    const graph = createDefaultRoadGraph();
    const vehicles = triggerDefensiveLeadBrake(
      [makeVehicle('lead', 'hwy-eb-right', 60, 22, 22)],
      'lead',
      5
    );
    expect(vehicles[0]?.targetSpeedMs).toBe(5);

    const metrics = computeEgoLeadMetrics(graph, vehicles, {
      x: -72, // lane starts at x=-120 => s=48 => gap ~ 12 - 4.6 = 7.4 m
      z: -118,
      speedMs: 28,
      lengthM: 4.6,
    });
    expect(metrics.leaderId).toBe('lead');
    expect(metrics.headwaySeconds).toBeLessThan(1.5);
    expect(metrics.ttcSeconds).toBeLessThan(1.5);

    const auditor = new DrivingAuditor();
    auditor.recordMirrorScan(0);
    auditor.recordMirrorScan(6);
    auditor.recordMirrorScan(12);
    auditor.auditFrame({
      timestampS: 12,
      dt: 1.0,
      x: -72,
      z: -118,
      speedKmh: 100.8,
      speedLimitKmh: 100,
      stalled: false,
      headwaySeconds: 1.1,
      ttcSeconds: 0.7,
      hardBrakeEvent: false,
    });

    const sif = auditor.getSifEvents();
    expect(sif).toHaveLength(1);
    expect(sif[0]?.riskLevel).toBe('critical_sif');

    const verdict = auditor.getVerdict('circulacion_abierta', {
      theoryScore: 90,
      inspectionScore: 100,
    });
    expect(verdict.passed).toBe(false);
    expect(verdict.competency.theoryInspection).toBe(95);

    // Comprobar suma exacta de 4 ejes (25% cada uno)
    const breakdown = computeCompetencyBreakdown(
      {
        theoryScore: 80,
        inspectionScore: 80,
        safeFollowingRatio: 1,
        sifNearMissCount: 0,
        avgMirrorScanIntervalS: 6,
        brakeSmoothnessRatio: 1,
      },
      []
    );
    expect(breakdown.theoryInspection).toBe(80);
    expect(breakdown.mechanicalControl).toBe(100);
    expect(breakdown.trafficCompliance).toBe(100);
    expect(breakdown.defensiveSafety).toBe(100);
    expect(breakdown.overallScore).toBe(95);
  });
});
