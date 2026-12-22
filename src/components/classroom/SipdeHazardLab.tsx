import { useState } from 'react';
import { CheckCircle2, Eye, ShieldAlert } from 'lucide-react';

interface HazardSpot {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
}

interface SipdeScenario {
  readonly id: string;
  readonly title: string;
  readonly context: string;
  readonly normativeTag: string;
  readonly hazards: readonly HazardSpot[];
  readonly question: string;
  readonly options: readonly string[];
  readonly correctIndex: number;
  readonly explanation: string;
}

const SIPDE_SCENARIOS: readonly SipdeScenario[] = [
  {
    id: 'sipde-1',
    title: 'STOP con furgoneta ocultando paso peatonal',
    context: 'Aproximas a un STOP urbano con una furgoneta detenida junto al paso de cebra derecho.',
    normativeTag: 'DGT STOP + Cebra (E)',
    hazards: [
      { id: 'h1', label: 'Peatón oculto tras furgoneta', x: 215, y: 112 },
      { id: 'h2', label: 'Tráfico transversal por izquierda', x: 88, y: 92 },
    ],
    question: '¿Qué acción Predict / Decide / Execute ofrece máxima seguridad?',
    options: [
      'Acelerar para cruzar antes del vehículo lateral',
      'Detenerse por completo en STOP (0 km/h), avanzar despacio para ganar visibilidad y ceder a cualquier peatón',
      'Tocar el claxon y rebasar sin parar',
      'Solo reducir a 15 km/h y continuar',
    ],
    correctIndex: 1,
    explanation: 'Ejecutar doble detención en STOP y cubrir el freno frente a visibilidad ocluida elimina el riesgo de atropello (falta Eliminatoria E).',
  },
  {
    id: 'sipde-2',
    title: 'Glorieta de dos carriles y señalización de salida',
    context: 'Circulas por el acceso sur y un SUV rueda dentro del anillo mientras un turismo busca salir sin intermitente.',
    normativeTag: 'Prioridad Anular + RSM',
    hazards: [
      { id: 'h1', label: 'SUV con prioridad en anillo', x: 145, y: 74 },
      { id: 'h2', label: 'Turismo saliendo sin señalizar', x: 215, y: 102 },
    ],
    question: '¿Cuál es la maniobra correcta antes de incorporarte?',
    options: [
      'Entrar rápidamente delante del SUV',
      'Ceder paso al tráfico del anillo, esperar brecha >= 3 s y señalizar tu propia salida con antelación',
      'Usar luces largas para reclamar paso',
      'Cruzar directamente hacia el carril interior',
    ],
    correctIndex: 1,
    explanation: 'El anillo tiene prioridad y el contacto visual con la rueda delantera del SUV evita asumir falsas salidas sin intermitente.',
  },
  {
    id: 'sipde-3',
    title: 'Cruce sin señalizar con ciclista en lateral derecho',
    context: 'En intersección no regulada aparece un coche por tu derecha y un ciclista delante a baja velocidad.',
    normativeTag: 'Prioridad Derecha + 1.5 m',
    hazards: [
      { id: 'h1', label: 'Vehículo aproximándose por derecha', x: 230, y: 88 },
      { id: 'h2', label: 'Ciclista adelantando en carril', x: 158, y: 120 },
    ],
    question: '¿Cómo decides el orden de paso y el adelantamiento?',
    options: [
      'Adelantar pegado al ciclista antes del cruce',
      'Ceder al vehículo de la derecha y esperar hasta disponer de 1.5 m de margen lateral seguro',
      'Pasar por el arcén izquierdo sin señalizar',
      'Frenar bruscamente justo delante del ciclista',
    ],
    correctIndex: 1,
    explanation: 'En cruces sin señal prevalece la derecha; además el margen lateral hacia ciclistas debe ser >= 1.5 m.',
  },
  {
    id: 'sipde-4',
    title: 'Semáforo en verde con caja bloqueada y sirena',
    context: 'Tu luz cambia a verde, pero la cola delantera satura la salida del cruce y se aproxima un vehículo prioritario.',
    normativeTag: 'Bloqueo Intersección + Smith',
    hazards: [
      { id: 'h1', label: 'Cola deteniendo salida de cruce', x: 162, y: 42 },
      { id: 'h2', label: 'Vehículo de emergencia transversal', x: 64, y: 88 },
    ],
    question: '¿Qué dicta la conducción defensiva con semáforo en verde?',
    options: [
      'Entrar igualmente porque el verde otorga derecho',
      'Permanecer antes de la línea de detención dejando despejada la intersección para la emergencia',
      'Avanzar al centro y pitar',
      'Dar marcha atrás rápidamente hacia el coche trasero',
    ],
    correctIndex: 1,
    explanation: 'Incluso en verde no se debe ingresar si quedarás atrapado bloqueando el paso transversal o a un vehículo de emergencia.',
  },
  {
    id: 'sipde-5',
    title: 'Autopista mojada con TTC 1.4 s y ángulo muerto',
    context: 'Lluvia intensa (μ=0.55): el líder frena súbitamente y una moto se sitúa en tu punto ciego izquierdo.',
    normativeTag: 'TTC / SIF + BGE',
    hazards: [
      { id: 'h1', label: 'Líder frenando (TTC 1.4 s)', x: 160, y: 48 },
      { id: 'h2', label: 'Motocicleta en ángulo muerto izquierdo', x: 122, y: 128 },
    ],
    question: '¿Qué respuesta evita un cuasi-accidente crítico SIF?',
    options: [
      'Dar un volantazo inmediato al carril izquierdo',
      'Frenar firme y progresivo en línea recta manteniendo rumbo y vigilando espejo/ángulo muerto',
      'Acelerar para rebasar al líder por la derecha',
      'Soltar los frenos y apagar luces',
    ],
    correctIndex: 1,
    explanation: 'Cambiar de carril sin comprobar punto muerto colisionaría con la moto; frenar progresivo en recto preserva el Círculo de Kamm en mojado.',
  },
  {
    id: 'sipde-6',
    title: 'Giro a la izquierda frente a motocicleta en aproximación',
    context: 'Esperas para girar a la izquierda; una motocicleta se aproxima de frente a 55 km/h con luz de cruce encendida.',
    normativeTag: 'Ilusión Tamaño-Velocidad MSF',
    hazards: [
      { id: 'h1', label: 'Motocicleta oncoming a 55 km/h', x: 158, y: 38 },
      { id: 'h2', label: 'Franja de pintura húmeda en giro', x: 118, y: 74 },
    ],
    question: '¿Por qué es tan riesgoso juzgar la distancia de una moto frontal?',
    options: [
      'Porque siempre circulan despacio',
      'Su silueta estrecha aparenta estar más lejos y lenta de lo real; debes esperar a que pase',
      'Porque las motos no tienen prioridad en recta',
      'Conviene acelerar a fondo cruzando el paso de cebra',
    ],
    correctIndex: 1,
    explanation: 'La ilusión tamaño-velocidad induce a subestimar motos que circulan de frente, principal causa de colisiones en giros a la izquierda.',
  },
];

export function SipdeHazardLab() {
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [identifiedIds, setIdentifiedIds] = useState<Record<string, string[]>>({});
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const scenario = SIPDE_SCENARIOS[scenarioIdx]!;
  const scanned = identifiedIds[scenario.id] ?? [];
  const selectedAnswer = answers[scenario.id];
  const allHazardsFound = scenario.hazards.every((h) => scanned.includes(h.id));
  const completedCount = SIPDE_SCENARIOS.filter((s) => answers[s.id] === s.correctIndex).length;

  const markHazard = (hazardId: string) => {
    setIdentifiedIds((prev) => {
      const current = prev[scenario.id] ?? [];
      if (current.includes(hazardId)) return prev;
      return { ...prev, [scenario.id]: [...current, hazardId] };
    });
  };

  return (
    <div data-testid="sipde-hazard-lab" className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-100">
            <Eye className="h-4 w-4 text-sky-400" />
            Lab 4 — Escaneo Defensivo SIPDE / Smith y Prioridades
          </h3>
          <p className="text-xs text-slate-400">
            Pulsa los riesgos activos en el diagrama (Scan & Identify) y elige la decisión defensiva.
          </p>
        </div>
        <span className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300 tabular-nums">
          Resueltos: {completedCount} / {SIPDE_SCENARIOS.length}
        </span>
      </div>

      {/* Selector de 6 escenarios */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {SIPDE_SCENARIOS.map((s, idx) => {
          const solved = answers[s.id] === s.correctIndex;
          return (
            <button
              key={s.id}
              id={`sipde-scenario-${idx + 1}`}
              type="button"
              onClick={() => setScenarioIdx(idx)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                idx === scenarioIdx
                  ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                  : solved
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-slate-800 bg-slate-950 text-slate-400'
              }`}
            >
              Caso {idx + 1}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Diagrama SVG cenital de intersección */}
        <div className="flex flex-col gap-2 lg:col-span-5">
          <div className="rounded-lg border border-slate-800 bg-slate-950 p-2">
            <svg viewBox="0 0 320 200" className="h-[195px] w-full" role="img" aria-label="Diagrama SIPDE de intersección">
              {/* Calles */}
              <rect x="0" y="72" width="320" height="56" fill="#1e293b" />
              <rect x="132" y="0" width="56" height="200" fill="#1e293b" />
              <line x1="0" y1="100" x2="320" y2="100" stroke="#475569" strokeDasharray="8 6" />
              <line x1="160" y1="0" x2="160" y2="200" stroke="#475569" strokeDasharray="8 6" />
              {/* Paso de cebra */}
              {[0, 1, 2, 3, 4].map((i) => (
                <rect key={i} x={138 + i * 10} y="128" width="5" height="14" fill="#cbd5e1" opacity="0.7" />
              ))}
              {/* Vehículo ego */}
              <rect x="148" y="154" width="24" height="32" rx="5" fill="#38bdf8" stroke="#020617" strokeWidth="1.5" />
              <text x="160" y="174" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#020617">
                EGO
              </text>

              {/* Focos de riesgo interactivos */}
              {scenario.hazards.map((h) => {
                const found = scanned.includes(h.id);
                return (
                  <g
                    key={h.id}
                    onClick={() => markHazard(h.id)}
                    className="cursor-pointer"
                    data-testid={`hazard-${h.id}`}
                  >
                    <circle
                      cx={h.x}
                      cy={h.y}
                      r={14}
                      fill={found ? '#34d399' : '#f43f5e'}
                      fillOpacity={0.28}
                      stroke={found ? '#34d399' : '#f43f5e'}
                      strokeWidth="2"
                    />
                    <text x={h.x} y={h.y + 3.5} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#f8fafc">
                      {found ? '✓' : '!'}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {scenario.hazards.map((h) => {
              const found = scanned.includes(h.id);
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => markHazard(h.id)}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${
                    found
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {found ? <CheckCircle2 className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
                  {h.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Decisión SIPDE */}
        <div className="flex flex-col gap-2.5 lg:col-span-7">
          <div>
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
              {scenario.normativeTag}
            </span>
            <h4 className="mt-1 text-sm font-semibold text-slate-100">{scenario.title}</h4>
            <p className="mt-0.5 text-xs text-slate-400">{scenario.context}</p>
          </div>

          <p className="text-xs font-medium text-sky-300">
            {scenario.question}{' '}
            {!allHazardsFound && (
              <span className="text-amber-300">(Identifica los riesgos marcados con ! primero)</span>
            )}
          </p>

          <div className="space-y-1.5">
            {scenario.options.map((opt, idx) => {
              const chosen = selectedAnswer === idx;
              const isCorrect = idx === scenario.correctIndex;
              return (
                <button
                  key={idx}
                  id={`sipde-option-${idx}`}
                  type="button"
                  onClick={() => setAnswers((prev) => ({ ...prev, [scenario.id]: idx }))}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    chosen
                      ? isCorrect
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                        : 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                      : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {selectedAnswer !== undefined && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                selectedAnswer === scenario.correctIndex
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
              }`}
            >
              <strong>
                {selectedAnswer === scenario.correctIndex
                  ? 'Decisión correcta:'
                  : 'Refuerzo defensivo:'}
              </strong>{' '}
              {scenario.explanation}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
