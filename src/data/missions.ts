import type { DriveMode4x4, MissionSpec, TransmissionType } from '../types';

export interface ActiveMissionDefinition extends MissionSpec {
  readonly number: number;
  readonly code: string;
  readonly shortVehicleTag: string;
  readonly spawnX: number;
  readonly spawnZ: number;
  readonly spawnYawRad: number;
  readonly targetX: number;
  readonly targetZ: number;
  readonly targetRadiusM: number;
  readonly recommendedTransmission: TransmissionType;
  readonly recommendedDriveMode: DriveMode4x4;
}

export const DEFAULT_MISSION_ID = 'm01-clutch-friction';

/**
 * 12 misiones progresivas de VialPro 3D (convención física ψ = atan2(dz, dx)).
 * Nota: shortVehicleTag evita repetir nombres OEM completos o etiquetas "+850 kg"
 * para mantener unívocos los selectores de flota en pruebas automatizadas.
 */
export const MISSIONS: readonly ActiveMissionDefinition[] = [
  {
    id: 'm01-clutch-friction',
    number: 1,
    code: 'M01',
    title: 'Arranque en Zona de Fricción',
    description:
      'Domina el punto de mordida del embrague manual (0.65–0.28) en recta plana, enlaza marchas cortas sin calar y detente en la zona verde.',
    zone: 'closed_track',
    recommendedVehicleId: 'sedan-corolla',
    shortVehicleTag: 'Sedán 6MT',
    recommendedTransmission: '6MT',
    recommendedDriveMode: 'FWD',
    payloadKg: 0,
    weather: 'dry',
    timeOfDay: 'day',
    examMode: 'circuito_cerrado',
    spawnX: -42,
    spawnZ: 120,
    spawnYawRad: 0,
    targetX: 28,
    targetZ: 120,
    targetRadiusM: 4.5,
    objectives: [
      'Acoplar 1ª progresivamente pasando por la Zona de Fricción (28–65 %).',
      'Evitar calados de motor y mantener trayectoria entre bandas paralelas.',
      'Detenerse suavemente dentro del marcador verde final.',
    ],
  },
  {
    id: 'm02-moto-slow-slalom',
    number: 2,
    code: 'M02',
    title: 'Circuito Lento A2 y 5 Jalones',
    description:
      'Maniobra a baja velocidad (< 15 km/h) con dirección directa sobre motocicleta escuela, sorteando los 5 jalones con pata lateral plegada.',
    zone: 'closed_track',
    recommendedVehicleId: 'moto-cb300r',
    shortVehicleTag: 'Moto A2',
    recommendedTransmission: '6MT_SEQ',
    recommendedDriveMode: 'RWD',
    payloadKg: 0,
    weather: 'dry',
    timeOfDay: 'day',
    examMode: 'circuito_cerrado',
    spawnX: -36,
    spawnZ: 120,
    spawnYawRad: 0,
    targetX: 26,
    targetZ: 120,
    targetRadiusM: 4.0,
    objectives: [
      'Verificar pata lateral replegada antes de engranar 1ª marcha.',
      'Conservar equilibrio estable por debajo de 15 km/h.',
      'Zigzaguear con fluidez entre los 5 jalones verticales.',
    ],
  },
  {
    id: 'm03-moto-fast-a2',
    number: 3,
    code: 'M03',
    title: 'Circuito Rápido DGT A2 (25 s)',
    description:
      'Prueba cronometrada oficial A2 entre conos: aplica contramanillar por encima de 15 km/h, alcanza 50 km/h en esquiva y frena 70/30 en <= 25.0 s.',
    zone: 'closed_track',
    recommendedVehicleId: 'moto-cb300r',
    shortVehicleTag: 'Moto A2',
    recommendedTransmission: '6MT_SEQ',
    recommendedDriveMode: 'RWD',
    payloadKg: 0,
    weather: 'dry',
    timeOfDay: 'day',
    examMode: 'circuito_cerrado',
    timeLimitSeconds: 25,
    minSpeedKmh: 50,
    spawnX: -46,
    spawnZ: 136,
    spawnYawRad: 0,
    targetX: 44,
    targetZ: 136,
    targetRadiusM: 5.0,
    objectives: [
      'Completar el pasillo de conos en un máximo de 25.0 s.',
      'Alcanzar al menos 50 km/h en el tramo de aceleración y esquiva.',
      'Modular freno delantero y trasero evitando stoppie o bloqueo.',
    ],
  },
  {
    id: 'm04-hilux-hill-12pct',
    number: 4,
    code: 'M04',
    title: 'Pendiente 12 % con Carga',
    description:
      'Retención y salida en rampa del 12 % con pick-up diésel cargada al máximo (SSF 0.99, squat trasero 11 cm) sin retroceso excesivo.',
    zone: 'closed_track',
    recommendedVehicleId: 'pickup-hilux',
    shortVehicleTag: 'Pick-Up 4x4',
    recommendedTransmission: '6MT',
    recommendedDriveMode: '2H',
    payloadKg: 850,
    weather: 'dry',
    timeOfDay: 'day',
    examMode: 'circuito_cerrado',
    spawnX: -3,
    spawnZ: 152,
    spawnYawRad: 0,
    targetX: 14,
    targetZ: 152,
    targetRadiusM: 3.5,
    objectives: [
      'Coordinar embrague en Zona de Fricción y par diésel en subida.',
      'Vigilar el monitor SSF/LTR con la batea cargada.',
      'Alcanzar la cresta de la rampa sin calar el motor.',
    ],
  },
  {
    id: 'm05-parking-bay',
    number: 5,
    code: 'M05',
    title: 'Estacionamiento en Batería',
    description:
      'Ubica el sedán dentro del cajón delimitado sobresaliendo <= 1.0 m y empleando menos de 2 correcciones adicionales marcha atrás.',
    zone: 'closed_track',
    recommendedVehicleId: 'sedan-corolla',
    shortVehicleTag: 'Sedán 6MT',
    recommendedTransmission: '6MT',
    recommendedDriveMode: 'FWD',
    payloadKg: 0,
    weather: 'dry',
    timeOfDay: 'day',
    examMode: 'circuito_cerrado',
    spawnX: -20,
    spawnZ: 162,
    spawnYawRad: Math.PI,
    targetX: -33.25,
    targetZ: 166.5,
    targetRadiusM: 2.6,
    objectives: [
      'Alinear la carrocería en el interior del cajón sin invadir líneas.',
      'Finalizar con saliente exterior inferior o igual a 1.0 m.',
      'Limitar las correcciones extra en reversa a un máximo de 1.',
    ],
  },
  {
    id: 'm06-low-mu-kamm',
    number: 6,
    code: 'M06',
    title: 'Adherencia Baja y Círculo Kamm',
    description:
      'Transición de frenada progresiva desde la plataforma mojada (μ=0.55) hacia la zona de grava suelta (μ=0.35) en SUV con tracción AWD.',
    zone: 'closed_track',
    recommendedVehicleId: 'suv-rav4',
    shortVehicleTag: 'SUV AWD',
    recommendedTransmission: '8AT',
    recommendedDriveMode: 'AWD',
    payloadKg: 250,
    weather: 'rain',
    timeOfDay: 'day',
    examMode: 'circuito_cerrado',
    spawnX: -52,
    spawnZ: 145,
    spawnYawRad: 0,
    targetX: 42,
    targetZ: 160,
    targetRadiusM: 5.0,
    objectives: [
      'Mantener el uso del círculo de fricción lejos de saturación.',
      'Evitar giros bruscos durante la frenada sobre grava suelta.',
      'Alcanzar el área objetivo respetando estabilidad lateral LTR.',
    ],
  },
  {
    id: 'm07-pickup-4x4-binding',
    number: 7,
    code: 'M07',
    title: 'Sobreviraje RWD y Tracción 4H',
    description:
      'Controla la pick-up gasolina vacía con propulsión trasera bajo lluvia al atardecer y reconoce el límite del modo 4H para evitar binding en seco.',
    zone: 'closed_track',
    recommendedVehicleId: 'pickup-chevy',
    shortVehicleTag: 'Pick-Up RWD',
    recommendedTransmission: '8AT',
    recommendedDriveMode: 'RWD',
    payloadKg: 0,
    weather: 'rain',
    timeOfDay: 'sunset',
    examMode: 'circuito_cerrado',
    spawnX: -40,
    spawnZ: 128,
    spawnYawRad: 0,
    targetX: 40,
    targetZ: 112,
    targetRadiusM: 5.0,
    objectives: [
      'Dosificar aceleración en la salida de curva con batea vacía.',
      'Activar luces de cruce con visibilidad reducida al atardecer.',
      'Evitar giros cerrados prolongados con 4H en pavimento adherente.',
    ],
  },
  {
    id: 'm08-urban-signals-pedestrians',
    number: 8,
    code: 'M08',
    title: 'Semáforos y Pasos Peatonales',
    description:
      'Circulación urbana por el eje Norte-Sur respetando el ciclo semafórico tl-ns, líneas de detención y peatones reactivos en el paso de cebra.',
    zone: 'urban',
    recommendedVehicleId: 'sedan-corolla',
    shortVehicleTag: 'Sedán 6MT',
    recommendedTransmission: '6MT',
    recommendedDriveMode: 'FWD',
    payloadKg: 0,
    weather: 'dry',
    timeOfDay: 'day',
    examMode: 'circulacion_abierta',
    spawnX: 0,
    spawnZ: -34,
    spawnYawRad: Math.PI / 2,
    targetX: 0,
    targetZ: 48,
    targetRadiusM: 5.5,
    objectives: [
      'Detenerse completamente antes de la línea con semáforo en rojo.',
      'Ceder siempre el paso a peatones que cruzan la cebra.',
      'Mantener velocidad urbana por debajo de 50 km/h.',
    ],
  },
  {
    id: 'm09-roundabout-sipde',
    number: 9,
    code: 'M09',
    title: 'Rotonda y Escaneo SIPDE',
    description:
      'Incorporación por el acceso sur a la glorieta principal cediendo el paso al tráfico del anillo, señalizando salida y escaneando espejos.',
    zone: 'urban',
    recommendedVehicleId: 'suv-rav4',
    shortVehicleTag: 'SUV AWD',
    recommendedTransmission: '8AT',
    recommendedDriveMode: 'AWD',
    payloadKg: 0,
    weather: 'dry',
    timeOfDay: 'sunset',
    examMode: 'circulacion_abierta',
    spawnX: 110,
    spawnZ: 48,
    spawnYawRad: -Math.PI / 2,
    targetX: 110,
    targetZ: -14,
    targetRadiusM: 5.5,
    objectives: [
      'Reducir velocidad y ceder prioridad a vehículos dentro del anillo.',
      'Ejecutar escaneo periódico de espejos (teclas 1 y 2).',
      'Señalizar con intermitente antes de abandonar la glorieta.',
    ],
  },
  {
    id: 'm10-highway-mobil-following',
    number: 10,
    code: 'M10',
    title: 'Autopista 2×2 y Brecha 3 s',
    description:
      'Crucero fluido en tramo rápido de doble calzada con tráfico IA MOBIL, preservando distancia de seguridad >= 3.0 s y velocidad dentro de norma.',
    zone: 'highway',
    recommendedVehicleId: 'suv-rav4',
    shortVehicleTag: 'SUV AWD',
    recommendedTransmission: '8AT',
    recommendedDriveMode: 'AWD',
    payloadKg: 250,
    weather: 'dry',
    timeOfDay: 'day',
    examMode: 'circulacion_abierta',
    spawnX: -105,
    spawnZ: -118,
    spawnYawRad: 0,
    targetX: 95,
    targetZ: -118,
    targetRadiusM: 6.5,
    objectives: [
      'Mantener una brecha defensiva superior o igual a 3.0 segundos.',
      'Respetar el límite máximo de 100 km/h en autopista.',
      'Anticipar cambios de carril del tráfico IA sin frenazos bruscos.',
    ],
  },
  {
    id: 'm11-urban-night-rain',
    number: 11,
    code: 'M11',
    title: 'Ciudad Nocturna con Lluvia',
    description:
      'Recorrido Este-Oeste con lluvia y baja visibilidad en pick-up 4H con carga intermedia. El encendido de luces (L) es obligatorio.',
    zone: 'urban',
    recommendedVehicleId: 'pickup-hilux',
    shortVehicleTag: 'Pick-Up 4H',
    recommendedTransmission: '6AT',
    recommendedDriveMode: '4H',
    payloadKg: 450,
    weather: 'rain',
    timeOfDay: 'night',
    examMode: 'circulacion_abierta',
    spawnX: 48,
    spawnZ: 0,
    spawnYawRad: Math.PI,
    targetX: -48,
    targetZ: 0,
    targetRadiusM: 5.5,
    objectives: [
      'Circular con faros encendidos durante la noche y lluvia.',
      'Ajustar velocidad considerando asfalto mojado (μ=0.55).',
      'Superar el cruce semaforizado tl-ew sin incidencias ni SIF.',
    ],
  },
  {
    id: 'm12-final-dgt-exam',
    number: 12,
    code: 'M12',
    title: 'Examen Integrador DGT 2026',
    description:
      'Evaluación completa de circulación abierta: salida desde señal STOP secundaria, cruce urbano semaforizado y aproximación hacia glorieta.',
    zone: 'urban',
    recommendedVehicleId: 'sedan-corolla',
    shortVehicleTag: 'Sedán 6MT',
    recommendedTransmission: '6MT',
    recommendedDriveMode: 'FWD',
    payloadKg: 0,
    weather: 'dry',
    timeOfDay: 'sunset',
    examMode: 'circulacion_abierta',
    spawnX: -38,
    spawnZ: 32,
    spawnYawRad: 0,
    targetX: 96,
    targetZ: 0,
    targetRadiusM: 6.0,
    objectives: [
      'Cumplir detención estricta en STOP secundario antes de incorporarse.',
      'Superar el cruce semaforizado con 0 faltas Eliminatorias (E).',
      'Alcanzar el acceso a rotonda con Índice de Competencia >= 75.',
    ],
  },
];

export const MISSIONS_BY_ID: Record<string, ActiveMissionDefinition> = Object.fromEntries(
  MISSIONS.map((m) => [m.id, m])
);

export function computeMissionProgress(
  spawnX: number,
  spawnZ: number,
  targetX: number,
  targetZ: number,
  targetRadiusM: number,
  x: number,
  z: number,
  speedKmh: number
): { distanceToTargetM: number; progressRatio: number; reachedGoal: boolean } {
  const totalDist = Math.max(1, Math.hypot(targetX - spawnX, targetZ - spawnZ));
  const distToTarget = Math.hypot(targetX - x, targetZ - z);
  const rawProgress = 1 - distToTarget / totalDist;
  const progressRatio = Math.max(0, Math.min(1, rawProgress));
  const reachedGoal = distToTarget <= targetRadiusM && Math.abs(speedKmh) <= 12;
  return {
    distanceToTargetM: Number(distToTarget.toFixed(2)),
    progressRatio: Number(progressRatio.toFixed(3)),
    reachedGoal,
  };
}
