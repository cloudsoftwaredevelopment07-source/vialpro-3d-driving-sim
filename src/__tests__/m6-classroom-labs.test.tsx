import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  CURRICULUM_MODULES,
  LESSONS,
  QUIZ_QUESTIONS,
  filterLessonsByTrack,
  getModuleQuizQuestions,
  gradeQuizAttempt,
} from '../data/curriculum';
import {
  HIDDEN_FAULT_COUNT,
  evaluateInspectionSubmission,
  generateInspectionScenario,
  getInspectionItemsForCategory,
} from '../data/inspections';
import { ClutchFrictionLab } from '../components/classroom/ClutchFrictionLab';
import { PhysicsDynamicsLab } from '../components/classroom/PhysicsDynamicsLab';
import { SipdeHazardLab } from '../components/classroom/SipdeHazardLab';
import { VirtualClassroom } from '../components/classroom/VirtualClassroom';
import { InspectionLabView } from '../components/simulator/InspectionLabView';
import { AppShell } from '../components/layout/AppShell';
import { useVialStore } from '../store/useVialStore';

describe('M6 — Aula Virtual (8x3x2 = 48 lecciones), Banco de Quizzes y 4 Laboratorios', () => {
  beforeEach(() => {
    useVialStore.setState({
      activeSection: 'simulador',
      learningTrack: 'integral',
      completedLessonIds: [],
      moduleQuizScores: {},
      completedInspectionVehicles: [],
      activeClassroomLab: 'clutch',
      classroomViewMode: 'modules',
    });
  });

  it('cumple estructura curricular exacta: 8 módulos, 24 secciones, 48 lecciones ricas y 40 preguntas', () => {
    expect(CURRICULUM_MODULES).toHaveLength(8);
    const totalSections = CURRICULUM_MODULES.reduce((acc, m) => acc + m.sections.length, 0);
    expect(totalSections).toBe(24);
    CURRICULUM_MODULES.forEach((m) => {
      expect(m.sections).toHaveLength(3);
      m.sections.forEach((s) => expect(s.lessonIds).toHaveLength(2));
    });

    expect(LESSONS).toHaveLength(48);
    LESSONS.forEach((lesson) => {
      expect(lesson.content.length).toBeGreaterThanOrEqual(3);
      expect(lesson.summary.length).toBeGreaterThan(10);
      expect(lesson.tracks).toContain('integral');
    });

    expect(QUIZ_QUESTIONS).toHaveLength(40);
    CURRICULUM_MODULES.forEach((m) => {
      const qs = getModuleQuizQuestions(m.id, 'integral');
      expect(qs).toHaveLength(5);
      qs.forEach((q) => {
        expect(q.options).toHaveLength(4);
        expect(q.correctIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex).toBeLessThan(4);
        expect(q.explanation.length).toBeGreaterThan(15);
      });
    });

    const integral = filterLessonsByTrack('integral');
    const moto = filterLessonsByTrack('moto');
    const fourWheel = filterLessonsByTrack('four_wheel');
    expect(integral).toHaveLength(48);
    expect(new Set(moto.map((l) => l.moduleId)).size).toBe(8);
    expect(new Set(fourWheel.map((l) => l.moduleId)).size).toBe(8);

    const mod1Qs = getModuleQuizQuestions('mod-1', 'integral');
    const perfectAnswers = Object.fromEntries(mod1Qs.map((q) => [q.id, q.correctIndex]));
    const grade = gradeQuizAttempt(mod1Qs, perfectAnswers);
    expect(grade.passed).toBe(true);
    expect(grade.scorePct).toBe(100);
    expect(grade.correctCount).toBe(5);
  });

  it('genera escenarios de inspección determinísticos con 4 fallas ocultas y categorías correctas', () => {
    const motoItems = getInspectionItemsForCategory('motorcycle');
    expect(motoItems).toHaveLength(10);
    expect(motoItems.every((i) => i.group === 'T-CLOCS')).toBe(true);

    const sedanItems = getInspectionItemsForCategory('sedan');
    const suvItems = getInspectionItemsForCategory('suv');
    const pickupItems = getInspectionItemsForCategory('pickup');
    expect(sedanItems).toHaveLength(9);
    expect(suvItems).toHaveLength(9);
    expect(pickupItems).toHaveLength(12);
    expect(pickupItems.filter((i) => i.group === 'PICKUP-BED')).toHaveLength(3);
    expect(sedanItems.some((i) => i.group === 'PICKUP-BED')).toBe(false);

    (['motorcycle', 'sedan', 'suv', 'pickup'] as const).forEach((cat) => {
      const a = generateInspectionScenario(cat, 1042);
      const b = generateInspectionScenario(cat, 1042);
      expect(a.hiddenFaultIds).toHaveLength(HIDDEN_FAULT_COUNT);
      expect(a.hiddenFaultIds).toEqual(b.hiddenFaultIds);
      expect(new Set(a.hiddenFaultIds).size).toBe(HIDDEN_FAULT_COUNT);
    });

    const scen = generateInspectionScenario('pickup', 2026);
    const perfectDecisions = Object.fromEntries(
      scen.items.map((it) => [it.id, scen.hiddenFaultIds.includes(it.id) ? 'fault' : 'ok'])
    ) as Record<string, 'ok' | 'fault'>;
    const perfectEval = evaluateInspectionSubmission(scen.items, scen.hiddenFaultIds, perfectDecisions);
    expect(perfectEval.perfectDiagnosis).toBe(true);
    expect(perfectEval.scorePct).toBe(100);
    expect(perfectEval.falseNegatives).toBe(0);
    expect(perfectEval.falsePositives).toBe(0);

    const flawedDecisions = Object.fromEntries(
      scen.items.map((it) => [it.id, 'ok'])
    ) as Record<string, 'ok' | 'fault'>;
    const flawedEval = evaluateInspectionSubmission(scen.items, scen.hiddenFaultIds, flawedDecisions);
    expect(flawedEval.perfectDiagnosis).toBe(false);
    expect(flawedEval.falseNegatives).toBe(HIDDEN_FAULT_COUNT);
  });

  it('VirtualClassroom permite filtrar rutas, completar lecciones y calificar quizzes', () => {
    const { container } = render(<VirtualClassroom />);
    expect(screen.getByTestId('virtual-classroom')).toBeTruthy();

    fireEvent.click(container.querySelector('#track-moto')!);
    expect(useVialStore.getState().learningTrack).toBe('moto');

    fireEvent.click(container.querySelector('#track-integral')!);
    expect(useVialStore.getState().learningTrack).toBe('integral');

    fireEvent.click(container.querySelector('#lesson-item-les-01')!);
    fireEvent.click(container.querySelector('#complete-lesson-btn')!);
    expect(useVialStore.getState().completedLessonIds).toContain('les-01');

    fireEvent.click(container.querySelector('#open-quiz-mod-1')!);
    expect(screen.getByTestId('module-quiz-runner')).toBeTruthy();

    const mod1Qs = getModuleQuizQuestions('mod-1', 'integral');
    mod1Qs.forEach((q) => {
      fireEvent.click(container.querySelector(`#quiz-opt-${q.id}-${q.correctIndex}`)!);
    });
    fireEvent.click(container.querySelector('#submit-quiz-btn')!);
    expect(screen.getByTestId('quiz-result-banner').textContent).toContain('100 %');
    expect(useVialStore.getState().moduleQuizScores['mod-1']).toBe(100);
  });

  it('ClutchFrictionLab detecta zona de fricción EN BITE y ejecuta solver 240 Hz', () => {
    const { container } = render(<ClutchFrictionLab />);
    expect(screen.getByTestId('clutch-friction-lab')).toBeTruthy();

    const slider = container.querySelector('#clutch-lab-slider') as HTMLInputElement;
    fireEvent.change(slider, { target: { value: '0.45' } });
    expect(screen.getByText('EN BITE')).toBeTruthy();

    fireEvent.click(container.querySelector('#clutch-lab-step')!);
    expect(container.textContent).toContain('t = 0.25 s');

    fireEvent.click(container.querySelector('#clutch-lab-reset')!);
    expect(container.textContent).toContain('t = 0.00 s');
  });

  it('PhysicsDynamicsLab calcula SSF Hilux +850 kg (0.99) y vista moto Cossalter/Kamm', () => {
    const { container } = render(<PhysicsDynamicsLab />);
    expect(screen.getByTestId('physics-dynamics-lab')).toBeTruthy();
    expect(container.textContent).toContain('0.99');

    fireEvent.click(container.querySelector('#physics-tab-moto')!);
    expect(container.textContent).toContain('Contramanillar');
    expect(container.textContent).toContain('Cossalter');
    expect(container.textContent).toContain('Kamm');
  });

  it('InspectionLabView usa fallback SVG en jsdom y valida las 4 fallas ocultas', () => {
    const { container } = render(<InspectionLabView />);
    expect(screen.getByTestId('inspection-lab-view')).toBeTruthy();
    expect(screen.getByTestId('inspection-blueprint-fallback')).toBeTruthy();

    const items = getInspectionItemsForCategory('pickup');
    items.forEach((item) => {
      fireEvent.click(container.querySelector(`#insp-item-${item.id}`)!);
      const readingText = screen.getByTestId('inspection-reading').textContent ?? '';
      if (readingText === item.faultReading) {
        fireEvent.click(container.querySelector('#mark-item-fault')!);
      } else {
        fireEvent.click(container.querySelector('#mark-item-ok')!);
      }
    });

    fireEvent.click(container.querySelector('#validate-inspection-btn')!);
    const result = screen.getByTestId('inspection-result-card');
    expect(result.textContent).toContain('100 %');
    expect(result.textContent).toContain('4/4');
    expect(useVialStore.getState().completedInspectionVehicles).toContain('pickup-hilux');
  });

  it('SipdeHazardLab registra peligros detectados y actualiza progreso de escenarios', () => {
    const { container } = render(<SipdeHazardLab />);
    expect(screen.getByTestId('sipde-hazard-lab')).toBeTruthy();

    fireEvent.click(container.querySelector('[data-testid="hazard-h1"]')!);
    fireEvent.click(container.querySelector('[data-testid="hazard-h2"]')!);
    fireEvent.click(container.querySelector('#sipde-option-1')!);

    expect(container.textContent).toContain('Decisión correcta:');
    expect(container.textContent).toContain('1 / 6');
  });

  it('AppShell navega entre Aula Virtual, Inspección y conserva header flex-nowrap', () => {
    const { container } = render(<AppShell />);
    const headerInner = container.querySelector('header > div');
    expect(headerInner?.className).toContain('flex-nowrap');
    expect(headerInner?.className).not.toContain('flex-wrap');

    fireEvent.click(container.querySelector('#nav-aula')!);
    expect(screen.getByTestId('virtual-classroom')).toBeTruthy();

    fireEvent.click(container.querySelector('#nav-inspeccion')!);
    expect(screen.getByTestId('inspection-lab-view')).toBeTruthy();

    fireEvent.click(container.querySelector('#nav-simulador')!);
    expect(screen.getByTestId('webgl-fallback')).toBeTruthy();
  });
});
