import type { DriveMode4x4, VehicleId, VehicleSpec } from '../types/vehicle';

export const VEHICLES: Record<VehicleId, VehicleSpec> = {
  'sedan-corolla': {
    id: 'sedan-corolla',
    category: 'sedan',
    name: 'Sedán Compacto',
    oemReference: 'Toyota Corolla 2.0L',
    description:
      'Referencia OEM Toyota Corolla 2.0L FWD. Chasis bajo (CGh 0.54 m), reparto 60/40% y SSF ~1.43 ideal para aprender embrague, trazada y frenada progresiva.',
    curbMassKg: 1340,
    riderOrPassengerMassKg: 0,
    powerHp: 169,
    torqueNm: 205,
    cylinders: 4,
    idleRpm: 750,
    stallRpm: 520,
    redlineRpm: 6800,
    soundProfile: 'i4_na',
    torqueCurve: [
      { rpm: 750, torqueNm: 118 },
      { rpm: 1500, torqueNm: 145 },
      { rpm: 2500, torqueNm: 168 },
      { rpm: 3500, torqueNm: 186 },
      { rpm: 4400, torqueNm: 205 },
      { rpm: 5000, torqueNm: 202 },
      { rpm: 6000, torqueNm: 188 },
      { rpm: 6600, torqueNm: 179 },
      { rpm: 6800, torqueNm: 165 },
    ],
    defaultTransmission: '6MT',
    availableTransmissions: ['6MT', 'CVT'],
    gearRatios: [3.733, 2.125, 1.375, 1.0, 0.75, 0.6],
    reverseRatio: 3.545,
    finalDriveRatio: 4.3,
    defaultDriveMode: 'FWD',
    availableDriveModes: ['FWD'],
    dimensions: {
      lengthM: 4.63,
      widthM: 1.78,
      heightM: 1.435,
      wheelbaseM: 2.7,
      trackWidthM: 1.54,
      groundClearanceM: 0.135,
      cgHeightEmptyM: 0.54,
      cgHeightLoadedM: 0.54,
      frontWeightFractionEmpty: 0.6,
      frontWeightFractionLoaded: 0.6,
      ssfEmpty: 1.43,
      ssfLoaded: 1.43,
    },
    suspension: {
      wheelRadiusM: 0.315,
      wheelInertiaKgM2: 0.95,
      rollStiffnessNmPerRad: 68000,
      rollDampingNmsPerRad: 5200,
      frontBrakeBias: 0.68,
      maxBrakeTorquePerAxleNm: 2600,
      maxSteerDeg: 34,
      crr: 0.012,
      dragCdA: 0.62,
    },
    accentHex: '#38bdf8',
  },

  'suv-rav4': {
    id: 'suv-rav4',
    category: 'suv',
    name: 'SUV Compacta AWD',
    oemReference: 'Toyota RAV4 2.5L AWD',
    description:
      'Referencia OEM Toyota RAV4 2.5L AWD. Mayor despeje (0.213 m), centro de gravedad elevado (0.66 m) y SSF ~1.22 con hasta 497 kg de pasajeros y equipaje.',
    curbMassKg: 1594,
    riderOrPassengerMassKg: 0,
    powerHp: 203,
    torqueNm: 249,
    cylinders: 4,
    idleRpm: 750,
    stallRpm: 520,
    redlineRpm: 6700,
    soundProfile: 'i4_na',
    torqueCurve: [
      { rpm: 750, torqueNm: 145 },
      { rpm: 1500, torqueNm: 178 },
      { rpm: 2500, torqueNm: 204 },
      { rpm: 3500, torqueNm: 224 },
      { rpm: 5000, torqueNm: 249 },
      { rpm: 6000, torqueNm: 232 },
      { rpm: 6600, torqueNm: 215 },
      { rpm: 6700, torqueNm: 198 },
    ],
    defaultTransmission: '8AT',
    availableTransmissions: ['8AT', '6MT'],
    // 1ª 5.25, 2ª 3.03, 3ª–6ª interpoladas suavemente entre 2.05 y 1.00, 7ª 0.81, 8ª 0.67
    gearRatios: [5.25, 3.03, 2.05, 1.62, 1.3, 1.0, 0.81, 0.67],
    alternateManualRatios: [3.733, 2.125, 1.375, 1.0, 0.78, 0.64],
    reverseRatio: 4.01,
    finalDriveRatio: 3.18,
    defaultDriveMode: 'AWD',
    availableDriveModes: ['AWD'],
    dimensions: {
      lengthM: 4.6,
      widthM: 1.855,
      heightM: 1.7,
      wheelbaseM: 2.69,
      trackWidthM: 1.609,
      groundClearanceM: 0.213,
      cgHeightEmptyM: 0.66,
      cgHeightLoadedM: 0.71,
      frontWeightFractionEmpty: 0.58,
      frontWeightFractionLoaded: 0.53,
      ssfEmpty: 1.22,
      ssfLoaded: 1.13,
    },
    bed: {
      payloadOptionsKg: [0, 250, 497],
      cgFromFrontAxleM: 1.75,
      cgHeightM: 0.88,
      maxSquatM: 0.04,
    },
    suspension: {
      wheelRadiusM: 0.355,
      wheelInertiaKgM2: 1.2,
      rollStiffnessNmPerRad: 62000,
      rollDampingNmsPerRad: 5600,
      frontBrakeBias: 0.65,
      maxBrakeTorquePerAxleNm: 3200,
      maxSteerDeg: 33,
      crr: 0.012,
      dragCdA: 0.79,
    },
    accentHex: '#34d399',
  },

  'pickup-hilux': {
    id: 'pickup-hilux',
    category: 'pickup',
    name: 'Pick-Up 4x4 Diésel',
    oemReference: 'Toyota Hilux Doble Cabina 2.8D',
    description:
      'Referencia OEM Toyota Hilux Doble Cabina 2.8D. Carga variable en batea (0/450/850 kg), reductora 4L 2.57:1, driveline binding en 4H seco y ballestas con rear squat.',
    curbMassKg: 2200,
    riderOrPassengerMassKg: 0,
    powerHp: 201,
    torqueNm: 500,
    cylinders: 4,
    idleRpm: 700,
    stallRpm: 480,
    redlineRpm: 4400,
    soundProfile: 'i4_turbo_diesel',
    torqueCurve: [
      { rpm: 700, torqueNm: 260 },
      { rpm: 1200, torqueNm: 390 },
      { rpm: 1600, torqueNm: 500 },
      { rpm: 2400, torqueNm: 500 },
      { rpm: 2800, torqueNm: 500 },
      { rpm: 3400, torqueNm: 420 },
      { rpm: 4000, torqueNm: 340 },
      { rpm: 4400, torqueNm: 270 },
    ],
    defaultTransmission: '6AT',
    availableTransmissions: ['6AT', '6MT'],
    gearRatios: [3.6, 2.09, 1.488, 1.0, 0.687, 0.58],
    alternateManualRatios: [4.313, 2.33, 1.436, 1.0, 0.838, 0.69],
    reverseRatio: 3.732,
    finalDriveRatio: 3.909,
    lowRangeRatio: 2.57,
    defaultDriveMode: '2H',
    availableDriveModes: ['2H', '4H', '4L'],
    dimensions: {
      lengthM: 5.325,
      widthM: 1.855,
      heightM: 1.815,
      wheelbaseM: 3.085,
      trackWidthM: 1.545,
      groundClearanceM: 0.312,
      cgHeightEmptyM: 0.68,
      cgHeightLoadedM: 0.78,
      frontWeightFractionEmpty: 0.58,
      frontWeightFractionLoaded: 0.431,
      ssfEmpty: 1.14,
      ssfLoaded: 0.99,
    },
    bed: {
      payloadOptionsKg: [0, 450, 850],
      cgFromFrontAxleM: 2.95,
      cgHeightM: 1.05,
      maxSquatM: 0.11,
    },
    suspension: {
      wheelRadiusM: 0.39,
      wheelInertiaKgM2: 1.65,
      rollStiffnessNmPerRad: 72000,
      rollDampingNmsPerRad: 6800,
      frontBrakeBias: 0.62,
      maxBrakeTorquePerAxleNm: 4500,
      maxSteerDeg: 32,
      crr: 0.012,
      dragCdA: 1.02,
    },
    accentHex: '#fbbf24',
  },

  'pickup-chevy': {
    id: 'pickup-chevy',
    category: 'pickup',
    name: 'Pick-Up 4x2/4x4 Gasolina',
    oemReference: 'Chevrolet Colorado Crew Cab 2.7T',
    description:
      'Referencia OEM Chevrolet Colorado Crew Cab 2.7T. Batalla larga (3.337 m), variantes 2WD/4WD, sobreviraje realista RWD vacía en lluvia y perfil acústico V8 opcional.',
    curbMassKg: 1907,
    curbMass4wdKg: 2109,
    groundClearance4wdM: 0.241,
    riderOrPassengerMassKg: 0,
    powerHp: 310,
    torqueNm: 583,
    cylinders: 4,
    idleRpm: 720,
    stallRpm: 500,
    redlineRpm: 5900,
    soundProfile: 'i4_turbo_gas',
    torqueCurve: [
      { rpm: 720, torqueNm: 260 },
      { rpm: 1400, torqueNm: 410 },
      { rpm: 2200, torqueNm: 545 },
      { rpm: 3000, torqueNm: 583 },
      { rpm: 4000, torqueNm: 530 },
      { rpm: 5000, torqueNm: 440 },
      { rpm: 5600, torqueNm: 390 },
      { rpm: 5900, torqueNm: 350 },
    ],
    optionalV8Profile: {
      name: 'V8 5.3L (ref. Silverado 1500)',
      powerHp: 355,
      torqueNm: 519,
      redlineRpm: 5800,
      torqueCurve: [
        { rpm: 700, torqueNm: 280 },
        { rpm: 1500, torqueNm: 380 },
        { rpm: 2500, torqueNm: 450 },
        { rpm: 3500, torqueNm: 495 },
        { rpm: 4100, torqueNm: 519 },
        { rpm: 5000, torqueNm: 470 },
        { rpm: 5600, torqueNm: 445 },
        { rpm: 5800, torqueNm: 410 },
      ],
    },
    defaultTransmission: '8AT',
    availableTransmissions: ['8AT', '6MT'],
    gearRatios: [4.56, 2.97, 2.08, 1.69, 1.27, 1.0, 0.85, 0.65],
    alternateManualRatios: [4.02, 2.31, 1.48, 1.0, 0.8, 0.66],
    reverseRatio: 4.56,
    finalDriveRatio: 3.42,
    lowRangeRatio: 2.62,
    defaultDriveMode: 'RWD',
    availableDriveModes: ['RWD', '2H', '4H', '4L'],
    dimensions: {
      lengthM: 5.41,
      widthM: 1.9,
      heightM: 1.795,
      wheelbaseM: 3.337,
      trackWidthM: 1.595,
      groundClearanceM: 0.201,
      cgHeightEmptyM: 0.67,
      cgHeightLoadedM: 0.77,
      frontWeightFractionEmpty: 0.56,
      frontWeightFractionLoaded: 0.422,
      ssfEmpty: 1.19,
      ssfLoaded: 1.04,
    },
    bed: {
      payloadOptionsKg: [0, 400, 750],
      cgFromFrontAxleM: 3.1,
      cgHeightM: 1.025,
      maxSquatM: 0.095,
    },
    suspension: {
      wheelRadiusM: 0.385,
      wheelInertiaKgM2: 1.6,
      rollStiffnessNmPerRad: 70000,
      rollDampingNmsPerRad: 6500,
      frontBrakeBias: 0.63,
      maxBrakeTorquePerAxleNm: 4400,
      maxSteerDeg: 31,
      crr: 0.012,
      dragCdA: 1.05,
    },
    accentHex: '#60a5fa',
  },

  'moto-cb300r': {
    id: 'moto-cb300r',
    category: 'motorcycle',
    name: 'Motocicleta Escuela',
    oemReference: 'Honda CB300R ABS',
    description:
      'Referencia OEM Honda CB300R ABS (143 kg + 75 kg piloto = 218 kg). Rake 24.7°, trail 94 mm, neumático trasero 150 mm con corrección Cossalter y corte por pata lateral.',
    curbMassKg: 143,
    riderOrPassengerMassKg: 75,
    powerHp: 31,
    torqueNm: 27.5,
    cylinders: 1,
    idleRpm: 1400,
    stallRpm: 950,
    redlineRpm: 10500,
    soundProfile: 'single_moto',
    torqueCurve: [
      { rpm: 1400, torqueNm: 13.5 },
      { rpm: 2500, torqueNm: 17.5 },
      { rpm: 4000, torqueNm: 21.5 },
      { rpm: 6000, torqueNm: 25.0 },
      { rpm: 7500, torqueNm: 27.5 },
      { rpm: 9000, torqueNm: 24.2 },
      { rpm: 10000, torqueNm: 21.0 },
      { rpm: 10500, torqueNm: 18.5 },
    ],
    defaultTransmission: '6MT_SEQ',
    availableTransmissions: ['6MT_SEQ', 'AUTO_SCOOTER'],
    gearRatios: [3.416, 2.25, 1.65, 1.35, 1.166, 1.038],
    reverseRatio: 0,
    primaryReduction: 2.807,
    finalDriveRatio: 2.571,
    defaultDriveMode: 'RWD',
    availableDriveModes: ['RWD'],
    dimensions: {
      lengthM: 2.012,
      widthM: 0.802,
      heightM: 1.052,
      wheelbaseM: 1.352,
      trackWidthM: 0.15,
      groundClearanceM: 0.151,
      cgHeightEmptyM: 0.64,
      cgHeightLoadedM: 0.64,
      frontWeightFractionEmpty: 0.488,
      frontWeightFractionLoaded: 0.488,
      rakeDeg: 24.7,
      trailMm: 94,
      rearTireWidthM: 0.15,
    },
    suspension: {
      wheelRadiusM: 0.305,
      wheelInertiaKgM2: 0.45,
      rollStiffnessNmPerRad: 0,
      rollDampingNmsPerRad: 0,
      frontBrakeBias: 0.72,
      maxBrakeTorquePerAxleNm: 1200,
      maxSteerDeg: 36,
      crr: 0.012,
      dragCdA: 0.38,
    },
    hasSideStandCutoff: true,
    stoppieLimitG: 1.03,
    accentHex: '#f43f5e',
  },
};

export const VEHICLE_LIST: readonly VehicleSpec[] = [
  VEHICLES['sedan-corolla'],
  VEHICLES['suv-rav4'],
  VEHICLES['pickup-hilux'],
  VEHICLES['pickup-chevy'],
  VEHICLES['moto-cb300r'],
];

export interface LoadedVehicleMetrics {
  baseMassKg: number;
  payloadKg: number;
  totalMassKg: number;
  groundClearanceM: number;
  cgFromFrontAxleM: number;
  cgHeightM: number;
  frontWeightFraction: number;
  rearWeightFraction: number;
  rearSquatM: number;
  ssf: number;
}

/**
 * Calcula por estática exacta de cuerpo rígido la masa total, posición del CG,
 * reparto de pesos F/R, hundimiento trasero (rear squat) y SSF = T / (2 * h_CG).
 */
export function computeLoadedVehicleMetrics(
  spec: VehicleSpec,
  options?: { payloadKg?: number; driveMode?: DriveMode4x4 }
): LoadedVehicleMetrics {
  const driveMode = options?.driveMode ?? spec.defaultDriveMode;
  const is4wdVariant =
    spec.curbMass4wdKg !== undefined && (driveMode === '4H' || driveMode === '4L');

  const curbMass = is4wdVariant ? (spec.curbMass4wdKg ?? spec.curbMassKg) : spec.curbMassKg;
  const baseMassKg = curbMass + spec.riderOrPassengerMassKg;
  const groundClearanceM = is4wdVariant
    ? (spec.groundClearance4wdM ?? spec.dimensions.groundClearanceM)
    : spec.dimensions.groundClearanceM;

  const bed = spec.bed;
  const maxPayloadKg = bed ? (bed.payloadOptionsKg[bed.payloadOptionsKg.length - 1] ?? 0) : 0;
  const payloadKg = bed
    ? Math.max(0, Math.min(maxPayloadKg, options?.payloadKg ?? 0))
    : 0;

  const totalMassKg = baseMassKg + payloadKg;
  const L = spec.dimensions.wheelbaseM;
  const a0 = (1 - spec.dimensions.frontWeightFractionEmpty) * L;
  const h0 = spec.dimensions.cgHeightEmptyM;

  const cgFromFrontAxleM =
    bed && payloadKg > 0
      ? (baseMassKg * a0 + payloadKg * bed.cgFromFrontAxleM) / totalMassKg
      : a0;

  const cgHeightM =
    bed && payloadKg > 0
      ? (baseMassKg * h0 + payloadKg * bed.cgHeightM) / totalMassKg
      : h0;

  const rearWeightFraction = cgFromFrontAxleM / L;
  const frontWeightFraction = 1 - rearWeightFraction;
  const rearSquatM =
    bed && maxPayloadKg > 0 ? bed.maxSquatM * (payloadKg / maxPayloadKg) : 0;

  const ssf = spec.dimensions.trackWidthM / (2 * cgHeightM);

  return {
    baseMassKg,
    payloadKg,
    totalMassKg,
    groundClearanceM,
    cgFromFrontAxleM,
    cgHeightM,
    frontWeightFraction,
    rearWeightFraction,
    rearSquatM,
    ssf,
  };
}
