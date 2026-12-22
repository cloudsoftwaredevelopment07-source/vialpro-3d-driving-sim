import type { InspectionItem } from '../types/curriculum';
import type { VehicleCategory } from '../types/vehicle';
import { mulberry32 } from '../core/graphics/ProceduralPBR';

export interface EnrichedInspectionItem extends InspectionItem {
  readonly code: string;
  readonly nominalReading: string;
  readonly faultReading: string;
  readonly remediation: string;
}

export const HIDDEN_FAULT_COUNT = 4;

/**
 * Catálogo completo de puntos de inspección pre-operacional:
 * - Motocicleta: 10 puntos MSF T-CLOCS.
 * - 4 Ruedas (Sedán / SUV / Pick-Up): 9 puntos 360° + Fluidos/Cabina,
 *   más 3 puntos exclusivos PICKUP-BED para camionetas pick-up.
 */
export const INSPECTION_ITEMS: readonly EnrichedInspectionItem[] = [
  // === MOTOCICLETA T-CLOCS (10 ítems) ===
  {
    id: 'moto-t-front',
    code: 'T1',
    group: 'T-CLOCS',
    label: 'Neumático delantero y llanta',
    description: 'Verifica presión en frío, ausencia de cortes, grietas, clavos y profundidad de dibujo.',
    vehicleCategories: ['motorcycle'],
    anchorLocalPos: [0.68, 0.31, 0],
    nominalReading: '2.25 bar · dibujo 4.2 mm · llanta íntegra sin golpes.',
    faultReading: '1.35 bar (subinflado severo) y corte lateral visible de 1.2 cm.',
    remediation: 'No circular; reparar o sustituir neumático y ajustar a presión OEM.',
  },
  {
    id: 'moto-t-rear',
    code: 'T2',
    group: 'T-CLOCS',
    label: 'Neumático trasero (150 mm)',
    description: 'Revisa desgaste central/lateral, presión y perfil que afecta la inclinación Cossalter.',
    vehicleCategories: ['motorcycle'],
    anchorLocalPos: [-0.68, 0.31, 0],
    nominalReading: '2.50 bar · perfil homogéneo · dibujo 4.5 mm.',
    faultReading: 'Dibujo central 0.9 mm (bajo testigo legal) y pérdida lenta de presión.',
    remediation: 'Sustituir neumático trasero antes de inclinar sobre asfalto mojado.',
  },
  {
    id: 'moto-c-clutch',
    code: 'C1',
    group: 'T-CLOCS',
    label: 'Maneta de embrague y cable',
    description: 'Comprueba holgura libre (2–3 mm), suavidad del cable y retorno del puño de acelerador.',
    vehicleCategories: ['motorcycle'],
    anchorLocalPos: [0.36, 1.02, -0.34],
    nominalReading: 'Holgura 2.5 mm · retorno limpio sin rozamiento.',
    faultReading: 'Cable deshilachado con 3 hebras rotas y retorno áspero.',
    remediation: 'Reemplazar cable de embrague y ajustar tensión antes de salir.',
  },
  {
    id: 'moto-c-brakes',
    code: 'C2',
    group: 'T-CLOCS',
    label: 'Frenos independientes (delantero y trasero)',
    description: 'Verifica tacto firme en maneta derecha y pedal trasero, pastillas y discos.',
    vehicleCategories: ['motorcycle'],
    anchorLocalPos: [0.42, 0.96, 0.34],
    nominalReading: 'Tacto firme 70/30 · pastillas 4.0 mm · disco limpio.',
    faultReading: 'Maneta delantera esponjosa que llega casi al puño (aire en circuito).',
    remediation: 'Purgar circuito hidráulico DOT4 y comprobar posibles fugas.',
  },
  {
    id: 'moto-l-lights',
    code: 'L1',
    group: 'T-CLOCS',
    label: 'Faro, piloto trasero e intermitentes',
    description: 'Confirma haz de cruce/carretera, luz de freno con ambos mandos, intermitentes y claxon.',
    vehicleCategories: ['motorcycle'],
    anchorLocalPos: [0.58, 0.88, 0],
    nominalReading: 'Cruce, carretera, freno e intermitentes 100 % operativos.',
    faultReading: 'Luz de freno trasera inoperativa al accionar la maneta delantera.',
    remediation: 'Sustituir interruptor de freno delantero o bombilla LED defectuosa.',
  },
  {
    id: 'moto-o-oil',
    code: 'O1',
    group: 'T-CLOCS',
    label: 'Nivel de aceite y refrigerante',
    description: 'Con la moto vertical y en frío, comprueba mirilla de aceite y ausencia de goteos en cárter.',
    vehicleCategories: ['motorcycle'],
    anchorLocalPos: [-0.04, 0.45, 0.22],
    nominalReading: 'Nivel entre marcas MIN/MAX · sin exudaciones ni gotas.',
    faultReading: 'Nivel por debajo de MIN y humedad oscura bajo el tapón de drenaje.',
    remediation: 'Rellenar con viscosidad especificada y verificar junta del tapón.',
  },
  {
    id: 'moto-ch-head',
    code: 'C3',
    group: 'T-CLOCS',
    label: 'Chasis y pipa de dirección (rake 24.7°)',
    description: 'Detecta holguras o puntos duros al girar suavemente el manillar de tope a tope.',
    vehicleCategories: ['motorcycle'],
    anchorLocalPos: [0.46, 0.78, 0],
    nominalReading: 'Giro suave y simétrico sin muescas ni vibración.',
    faultReading: 'Escalón marcado en el centro del recorrido (rodamientos dañados).',
    remediation: 'Ajustar o sustituir rodamientos de pipa de dirección.',
  },
  {
    id: 'moto-ch-fork',
    code: 'C4',
    group: 'T-CLOCS',
    label: 'Horquilla delantera y retenes',
    description: 'Verifica barras limpias sin película de aceite ni hundimiento excesivo.',
    vehicleCategories: ['motorcycle'],
    anchorLocalPos: [0.54, 0.56, 0.14],
    nominalReading: 'Barras secas · rebote amortiguado en 1 ciclo.',
    faultReading: 'Retén izquierdo con fuga de aceite escurriendo hacia la pinza de freno.',
    remediation: 'Cambiar retenes, aceite de horquilla y descontaminar pastillas.',
  },
  {
    id: 'moto-ch-chain',
    code: 'C5',
    group: 'T-CLOCS',
    label: 'Cadena secundaria y corona',
    description: 'Inspecciona tensión (25–35 mm), lubricación de eslabones y desgaste de dientes.',
    vehicleCategories: ['motorcycle'],
    anchorLocalPos: [-0.38, 0.34, -0.18],
    nominalReading: 'Holgura 30 mm · eslabones lubricados sin óxido.',
    faultReading: 'Holgura excesiva de 58 mm con puntos secos y oxidados.',
    remediation: 'Limpiar, lubricar y tensar cadena respetando alineación de rueda.',
  },
  {
    id: 'moto-s-stand',
    code: 'S1',
    group: 'T-CLOCS',
    label: 'Pata lateral e interruptor cut-off',
    description: 'Valida muelle de retorno firme y corte instantáneo de motor al engranar 1ª con pata extendida.',
    vehicleCategories: ['motorcycle'],
    anchorLocalPos: [-0.14, 0.24, -0.22],
    nominalReading: 'Muelle firme · corta encendido de inmediato al meter 1ª.',
    faultReading: 'El motor sigue en marcha al engranar 1ª con pata lateral bajada.',
    remediation: 'Revisar cableado y sustituir interruptor de corte lateral.',
  },

  // === 4 RUEDAS: 360° EXTERIOR (6 ítems) ===
  {
    id: 'car-t-front',
    code: 'E1',
    group: '360-EXTERIOR',
    label: 'Neumáticos delanteros y válvulas',
    description: 'Comprueba presión en frío, desgaste regular y profundidad legal (>= 1.6 mm).',
    vehicleCategories: ['sedan', 'suv', 'pickup'],
    anchorLocalPos: [1.35, 0.36, 0.88],
    nominalReading: 'Presión OEM correcta · dibujo 5.1 mm uniforme.',
    faultReading: 'Desgaste severo en hombro exterior (1.1 mm) y presión 1.6 bar.',
    remediation: 'Inflar a presión nominal, revisar alineación y sustituir cubierta.',
  },
  {
    id: 'car-t-rear',
    code: 'E2',
    group: '360-EXTERIOR',
    label: 'Neumáticos traseros y flancos',
    description: 'Revisa flancos por abombamientos, objetos incrustados y apriete de tuercas.',
    vehicleCategories: ['sedan', 'suv', 'pickup'],
    anchorLocalPos: [-1.35, 0.36, -0.88],
    nominalReading: 'Sin grietas ni bultos · dibujo 5.4 mm · tuercas firmes.',
    faultReading: 'Abombamiento (huevo) en flanco trasero izquierdo por impacto.',
    remediation: 'Reemplazar de inmediato; alto riesgo de reventón en autopista.',
  },
  {
    id: 'car-l-front',
    code: 'E3',
    group: '360-EXTERIOR',
    label: 'Faros delanteros y direccionales',
    description: 'Valida luces de posición, cruce, carretera e intermitentes frontales sin opacidad.',
    vehicleCategories: ['sedan', 'suv', 'pickup'],
    anchorLocalPos: [2.1, 0.72, 0.56],
    nominalReading: 'Ambas ópticas con haz claro y alineación simétrica.',
    faultReading: 'Faro delantero derecho fundido en modo luz de cruce.',
    remediation: 'Sustituir bombilla o módulo LED antes de circular de noche o lluvia.',
  },
  {
    id: 'car-l-rear',
    code: 'E4',
    group: '360-EXTERIOR',
    label: 'Luces de freno y piloto trasero',
    description: 'Confirma encendido de tercera luz de freno, marcha atrás e intermitentes traseros.',
    vehicleCategories: ['sedan', 'suv', 'pickup'],
    anchorLocalPos: [-2.1, 0.78, -0.58],
    nominalReading: 'Stop, posición, reversa y emergencia funcionando sin retraso.',
    faultReading: 'Piloto de freno izquierdo no enciende al pisar el pedal.',
    remediation: 'Cambiar lámpara defectuosa y verificar fusible de frenado.',
  },
  {
    id: 'car-v-windshield',
    code: 'E5',
    group: '360-EXTERIOR',
    label: 'Parabrisas y escobillas limpiaparabrisas',
    description: 'Inspecciona grietas en campo visual y elasticidad de las gomas para lluvia.',
    vehicleCategories: ['sedan', 'suv', 'pickup'],
    anchorLocalPos: [0.85, 1.25, 0],
    nominalReading: 'Cristal limpio sin fisuras · barrido uniforme sin rayas.',
    faultReading: 'Escobilla del conductor rota dejando franja opaca frente al campo visual.',
    remediation: 'Sustituir par de escobillas y rellenar depósito lavaparabrisas.',
  },
  {
    id: 'car-v-mirrors',
    code: 'E6',
    group: '360-EXTERIOR',
    label: 'Espejos retrovisores (ajuste BGE)',
    description: 'Asegura integridad de cristales, firmeza de carcasas y orientación sin ángulos muertos.',
    vehicleCategories: ['sedan', 'suv', 'pickup'],
    anchorLocalPos: [0.48, 1.05, -0.98],
    nominalReading: 'Cristales limpios, fijación sólida y rango BGE ajustado.',
    faultReading: 'Espejo lateral izquierdo fisurado y suelto con vibración excesiva.',
    remediation: 'Asegurar carcasa o sustituir luna antes de acceder a autopista.',
  },

  // === 4 RUEDAS: FLUIDOS Y CABINA (3 ítems) ===
  {
    id: 'car-f-brake',
    code: 'F1',
    group: 'FLUIDS-CABIN',
    label: 'Líquido de frenos DOT4',
    description: 'Verifica nivel en vaso expansor y coloración clara sin agua absorbida ni fugas.',
    vehicleCategories: ['sedan', 'suv', 'pickup'],
    anchorLocalPos: [1.55, 0.94, -0.36],
    nominalReading: 'Nivel óptimo en MAX · fluido translúcido ámbar claro.',
    faultReading: 'Nivel bajo la marca MIN con tono marrón oscuro por humedad.',
    remediation: 'Revisar desgaste de pastillas, buscar fugas y renovar líquido DOT4.',
  },
  {
    id: 'car-f-oil',
    code: 'F2',
    group: 'FLUIDS-CABIN',
    label: 'Aceite de motor y refrigerante',
    description: 'Confirma niveles con motor frío, sin mezcla lechosa ni manchas bajo el chasis.',
    vehicleCategories: ['sedan', 'suv', 'pickup'],
    anchorLocalPos: [1.62, 0.92, 0.3],
    nominalReading: 'Varilla en zona óptima · refrigerante estable en nivel.',
    faultReading: 'Depósito de refrigerante vacío con residuos rosados en manguera.',
    remediation: 'Corregir fuga en abrazadera y purgar sistema de enfriamiento.',
  },
  {
    id: 'car-c-safety',
    code: 'F3',
    group: 'FLUIDS-CABIN',
    label: 'Cinturones, freno de mano y testigos OBD',
    description: 'Prueba bloqueo de cinturones, retención del freno de estacionamiento y ausencia de alertas.',
    vehicleCategories: ['sedan', 'suv', 'pickup'],
    anchorLocalPos: [0.0, 1.12, -0.35],
    nominalReading: 'Bloqueo rápido OK · testigo ABS/airbag apagados al arrancar.',
    faultReading: 'Testigo ABS encendido de forma permanente en el cuadro.',
    remediation: 'Diagnosticar sensores de rueda antes de circular en calzada mojada.',
  },

  // === EXCLUSIVOS PICK-UP: BATEA Y BALLESTAS (3 ítems) ===
  {
    id: 'pickup-b-gate',
    code: 'B1',
    group: 'PICKUP-BED',
    label: 'Compuerta trasera y cerrojos de batea',
    description: 'Verifica enganche simétrico, cables de soporte y ausencia de holgura al cerrar.',
    vehicleCategories: ['pickup'],
    anchorLocalPos: [-2.4, 0.96, 0],
    nominalReading: 'Pestillos dobles asegurados y cables íntegros.',
    faultReading: 'Pestillo derecho suelto con riesgo de apertura de compuerta en marcha.',
    remediation: 'Ajustar mecanismo de cierre y verificar cables antes de cargar.',
  },
  {
    id: 'pickup-b-straps',
    code: 'B2',
    group: 'PICKUP-BED',
    label: 'Amarres y estiba de carga en batea',
    description: 'Comprueba tensión de eslingas homologadas y carga centrada hacia la cabina.',
    vehicleCategories: ['pickup'],
    anchorLocalPos: [-1.45, 1.05, 0.52],
    nominalReading: 'Carga centrada baja y asegurada con 2 eslingas tensas.',
    faultReading: 'Carga desplazada atrás sin trincaje ni anclaje en ganchos.',
    remediation: 'Reubicar bultos pegados al mamparo y trincar con eslingas certificadas.',
  },
  {
    id: 'pickup-b-springs',
    code: 'B3',
    group: 'PICKUP-BED',
    label: 'Ballestas traseras y topes de squat',
    description: 'Inspecciona hojas de resorte, abrazaderas en U y simetría de altura trasera.',
    vehicleCategories: ['pickup'],
    anchorLocalPos: [-1.52, 0.48, -0.78],
    nominalReading: 'Hojas íntegras, sin fisuras y altura trasera simétrica.',
    faultReading: 'Caída trasera asimétrica de 4.5 cm y hoja maestra fisurada.',
    remediation: 'Retirar vehículo de servicio y sustituir paquete de ballestas.',
  },
];

export function getInspectionItemsForCategory(
  category: VehicleCategory
): EnrichedInspectionItem[] {
  return INSPECTION_ITEMS.filter((item) => item.vehicleCategories.includes(category));
}

export interface InspectionScenario {
  readonly items: EnrichedInspectionItem[];
  readonly hiddenFaultIds: string[];
}

/**
 * Genera de forma determinística un escenario de inspección con exactamente 4 fallas ocultas.
 */
export function generateInspectionScenario(
  category: VehicleCategory,
  seed: number
): InspectionScenario {
  const items = getInspectionItemsForCategory(category);
  const ids = items.map((it) => it.id);
  const rng = mulberry32(seed >>> 0);
  const pool = [...ids];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  const count = Math.min(HIDDEN_FAULT_COUNT, pool.length);
  return {
    items,
    hiddenFaultIds: pool.slice(0, count),
  };
}

export interface InspectionEvaluationResult {
  readonly inspectedCount: number;
  readonly totalCount: number;
  readonly allInspected: boolean;
  readonly truePositives: number;
  readonly falseNegatives: number;
  readonly falsePositives: number;
  readonly perfectDiagnosis: boolean;
  readonly scorePct: number;
}

export function evaluateInspectionSubmission(
  items: readonly EnrichedInspectionItem[],
  hiddenFaultIds: readonly string[],
  decisions: Record<string, 'ok' | 'fault'>
): InspectionEvaluationResult {
  const faultSet = new Set(hiddenFaultIds);
  let inspectedCount = 0;
  let truePositives = 0;
  let falseNegatives = 0;
  let falsePositives = 0;
  let correctCount = 0;

  for (const item of items) {
    const decision = decisions[item.id];
    const isFault = faultSet.has(item.id);
    if (decision === 'ok' || decision === 'fault') {
      inspectedCount += 1;
    }
    if (isFault) {
      if (decision === 'fault') {
        truePositives += 1;
        correctCount += 1;
      } else {
        falseNegatives += 1;
      }
    } else if (decision === 'fault') {
      falsePositives += 1;
    } else if (decision === 'ok') {
      correctCount += 1;
    }
  }

  const totalCount = items.length;
  const allInspected = inspectedCount === totalCount;
  const perfectDiagnosis =
    allInspected && truePositives === faultSet.size && falseNegatives === 0 && falsePositives === 0;
  const scorePct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

  return {
    inspectedCount,
    totalCount,
    allInspected,
    truePositives,
    falseNegatives,
    falsePositives,
    perfectDiagnosis,
    scorePct,
  };
}
