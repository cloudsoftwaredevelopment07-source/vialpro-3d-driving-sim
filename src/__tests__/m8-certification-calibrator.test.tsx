import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CURRICULUM_MODULES } from '../data/curriculum';
import {
  OFFICIAL_THEORY_QUESTION_COUNT,
  buildCertificateReport,
  buildRandomizedTheoryExam,
  generateCertificatePdfBytes,
  gradeOfficialTheoryExam,
  renderCertificatePrintableHtml,
} from '../core/reports/CertificateGenerator';
import { createDefaultGamepadProfile } from '../core/input/WheelCalibrator';
import { evaluateExamVerdict } from '../core/evaluation/ScoringEngine';
import { progressRepository } from '../core/persistence/ProgressRepository';
import { globalSimController } from '../core/sim/LiveSimController';
import { liveSimState, resetLiveSimState } from '../core/sim/liveSimState';
import { CertificationCenter } from '../components/certification/CertificationCenter';
import { AppShell } from '../components/layout/AppShell';
import { useVialStore } from '../store/useVialStore';

describe('M8 — Centro de Certificación, Examen Integrador (Teórico + Práctico), PDF y Calibrador', () => {
  beforeEach(async () => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
    resetLiveSimState('sedan-corolla', 0);
    await progressRepository.clearAllProgress();
    useVialStore.setState({
      activeSection: 'simulador',
      selectedVehicleId: 'sedan-corolla',
      transmissionMode: '6MT',
      driveMode: 'FWD',
      payloadKg: 0,
      controlMode: 'manual',
      learningTrack: 'integral',
      candidateName: 'Elena Vance',
      wheelCalibratorOpen: false,
      wheelProfile: createDefaultGamepadProfile(),
      officialExamMode: false,
      officialExamStage: null,
      officialTheoryResult: null,
      officialPracticalClosed: null,
      officialPracticalOpen: null,
      completedInspectionVehicles: [],
      moduleQuizScores: {},
    });
  });

  it('1. Sorteo estratificado de 30 preguntas cubre M1–M8 y califica umbral DGT (<= 3 errores)', () => {
    for (const track of ['integral', 'moto', 'four_wheel'] as const) {
      const qsA = buildRandomizedTheoryExam(4208, track);
      const qsB = buildRandomizedTheoryExam(4208, track);
      const qsC = buildRandomizedTheoryExam(9999, track);

      expect(qsA).toHaveLength(OFFICIAL_THEORY_QUESTION_COUNT);
      expect(new Set(qsA.map((q) => q.id)).size).toBe(30);
      expect(qsA.map((q) => q.id)).toEqual(qsB.map((q) => q.id));
      expect(qsA.map((q) => q.id)).not.toEqual(qsC.map((q) => q.id));

      for (const mod of CURRICULUM_MODULES) {
        const countInMod = qsA.filter((q) => q.moduleId === mod.id).length;
        expect(countInMod).toBeGreaterThanOrEqual(3);
      }
    }

    const exam = buildRandomizedTheoryExam(202608, 'integral');
    const answers27 = Object.fromEntries(
      exam.map((q, idx) => [q.id, idx < 27 ? q.correctIndex : (q.correctIndex + 1) % 4])
    );
    const res27 = gradeOfficialTheoryExam(exam, answers27, 202608, 'integral');
    expect(res27.correctCount).toBe(27);
    expect(res27.errorCount).toBe(3);
    expect(res27.scorePct).toBe(90);
    expect(res27.passed).toBe(true);

    const answers26 = Object.fromEntries(
      exam.map((q, idx) => [q.id, idx < 26 ? q.correctIndex : (q.correctIndex + 1) % 4])
    );
    const res26 = gradeOfficialTheoryExam(exam, answers26, 202608, 'integral');
    expect(res26.correctCount).toBe(26);
    expect(res26.errorCount).toBe(4);
    expect(res26.passed).toBe(false);
  });

  it('2. Genera constancia con folio FNV-1a, binario %PDF-1.4 válido y HTML escapado anti-XSS', () => {
    const exam = buildRandomizedTheoryExam(2026, 'integral');
    const perfect = gradeOfficialTheoryExam(
      exam,
      Object.fromEntries(exam.map((q) => [q.id, q.correctIndex])),
      2026,
      'integral',
      '2026-12-22T20:00:00Z'
    );

    const cleanVerdict = evaluateExamVerdict('circuito_cerrado', [], {
      theoryScore: 100,
      inspectionScore: 100,
    });

    const report = buildCertificateReport({
      candidateName: 'Carlos Méndez <script>alert(1)</script>',
      learningTrack: 'integral',
      selectedVehicleId: 'pickup-hilux',
      transmission: '6MT',
      driveMode: '2H',
      payloadKg: 850,
      theoryExam: perfect,
      moduleQuizScores: {},
      completedInspectionVehicles: ['pickup-hilux'],
      practicalClosed: {
        stage: 'circuito_cerrado',
        missionId: 'm04-hilux-hill-12pct',
        missionTitle: 'Pendiente 12 % con Carga',
        vehicleId: 'pickup-hilux',
        transmission: '6MT',
        driveMode: '2H',
        payloadKg: 850,
        durationS: 14.5,
        progressRatio: 1,
        verdict: cleanVerdict,
        faults: [
          {
            id: 'f-1',
            timestampS: 4.2,
            severity: 'L',
            category: 'stall',
            message: 'Calado leve en salida de rampa',
            positionX: 0,
            positionZ: 152,
            speedKmh: 0,
          },
        ],
        completedAtIso: '2026-12-22T20:05:00Z',
      },
      practicalOpen: {
        stage: 'circulacion_abierta',
        missionId: 'm12-final-dgt-exam',
        missionTitle: 'Examen Integrador DGT 2026',
        vehicleId: 'pickup-hilux',
        transmission: '6MT',
        driveMode: '2H',
        payloadKg: 850,
        durationS: 42.0,
        progressRatio: 1,
        verdict: evaluateExamVerdict('circulacion_abierta', [], {
          theoryScore: 100,
          inspectionScore: 100,
        }),
        faults: [],
        completedAtIso: '2026-12-22T20:10:00Z',
      },
      issuedAtIso: '2026-12-22T20:12:00Z',
    });

    expect(report.folio).toMatch(/^VP3D-2026-[0-9A-F]{6}$/);
    expect(report.ssf).toBeCloseTo(0.99, 2);
    expect(report.globalPassed).toBe(true);
    expect(report.globalStatusLabel).toBe('APTO — CERTIFICADO');

    const pdfBytes = generateCertificatePdfBytes(report);
    const pdfText = new TextDecoder('latin1').decode(pdfBytes);
    expect(pdfText.startsWith('%PDF-1.4\n')).toBe(true);
    expect(pdfText).toContain('/Type /Page');
    expect(pdfText).toContain('xref');
    expect(pdfText.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pdfText).toContain(report.folio);
    expect(pdfText).toContain('Toyota Hilux');
    expect(pdfText).toContain('Calado leve en salida de rampa');

    const html = renderCertificatePrintableHtml(report);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).toContain('Toyota Hilux');
    expect(html).toContain('6MT');
  });

  it('3. Modo Examen Práctico Oficial desactiva ayudas visuales, bloquea autopilot y persiste evaluación', async () => {
    useVialStore.getState().selectVehicle('pickup-hilux');
    useVialStore.getState().setTransmissionMode('6MT');
    useVialStore.getState().setPayloadKg(850);
    useVialStore.getState().startOfficialPracticalExam('circuito_cerrado');

    expect(useVialStore.getState().officialExamMode).toBe(true);
    expect(useVialStore.getState().controlMode).toBe('manual');

    // Intento de activar autopilot debe ser ignorado
    useVialStore.getState().setControlMode('autopilot');
    expect(useVialStore.getState().controlMode).toBe('manual');

    liveSimState.inFrictionZone = true;
    liveSimState.clutch = 0.45;
    useVialStore.getState().syncHudFromLiveState(1000);

    const { container } = render(<AppShell />);
    expect(screen.getByTestId('official-exam-banner')).toBeTruthy();
    expect(screen.getByTestId('friction-zone-bar').textContent).not.toContain('BITE');
    expect(container.querySelector('#toggle-autopilot')?.hasAttribute('disabled')).toBe(true);

    // Avanzar y finalizar etapa oficial
    globalSimController.step(0.3, undefined, 'manual');
    const savedRecord = await useVialStore.getState().finishOfficialPracticalExam();
    expect(savedRecord).not.toBeNull();
    expect(useVialStore.getState().officialExamMode).toBe(false);
    expect(useVialStore.getState().officialPracticalClosed).not.toBeNull();
    expect(useVialStore.getState().activeSection).toBe('certificacion');

    const metas = await progressRepository.listReplayMetas();
    expect(metas.length).toBeGreaterThanOrEqual(1);
  });

  it('4. CertificationCenter califica 30 preguntas y muestra hoja imprimible con descarga PDF', () => {
    const { container } = render(<CertificationCenter />);
    expect(screen.getByTestId('certification-center')).toBeTruthy();

    const qs = buildRandomizedTheoryExam(202608, 'integral');
    expect(container.querySelectorAll('[data-testid^="official-theory-question-"]')).toHaveLength(30);

    qs.forEach((q) => {
      fireEvent.click(container.querySelector(`#theory-opt-${q.id}-${q.correctIndex}`)!);
    });
    fireEvent.click(container.querySelector('#cert-submit-theory-btn')!);

    const verdictBanner = screen.getByTestId('official-theory-verdict');
    expect(verdictBanner.textContent).toContain('APTO TEÓRICO');
    expect(verdictBanner.textContent).toContain('30/30');

    fireEvent.click(container.querySelector('#cert-tab-report')!);
    expect(screen.getByTestId('certificate-preview-sheet')).toBeTruthy();
    expect(container.querySelector('#download-certificate-pdf-btn')).toBeTruthy();
  });

  it('5. WheelCalibratorModal se abre desde el header, completa 4 pasos y actualiza store', async () => {
    const { container } = render(<AppShell />);
    const headerInner = container.querySelector('header > div');
    expect(headerInner?.className).toContain('flex-nowrap');
    expect(headerInner?.className).not.toContain('flex-wrap');

    fireEvent.click(container.querySelector('#open-wheel-calibrator-btn')!);
    expect(screen.getByTestId('wheel-calibrator-modal')).toBeTruthy();

    // Activar eje de dirección invertido simulado y completar los 4 pasos
    fireEvent.click(container.querySelector('#calibrator-sim-invert')!);
    fireEvent.click(container.querySelector('#wizard-step-1-btn')!);
    fireEvent.click(container.querySelector('#wizard-step-2-btn')!);
    fireEvent.click(container.querySelector('#wizard-step-3-btn')!);
    fireEvent.click(container.querySelector('#wizard-step-4-clutch-btn')!);

    await waitFor(() => {
      const profile = useVialStore.getState().wheelProfile;
      expect(profile.steerInverted).toBe(true);
      expect(profile.clutchAxis).not.toBeNull();
    });

    fireEvent.click(container.querySelector('#close-wheel-calibrator-btn')!);
    expect(screen.queryByTestId('wheel-calibrator-modal')).toBeNull();
  });
});
