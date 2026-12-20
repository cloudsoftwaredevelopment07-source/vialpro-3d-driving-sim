import { describe, expect, it } from 'vitest';
import {
  VEHICLES,
  VEHICLE_LIST,
  computeLoadedVehicleMetrics,
} from '../data/vehicles';
import {
  CLUTCH_FRICTION_ZONE_FULL,
  CLUTCH_FRICTION_ZONE_START,
  COUNTERSTEER_THRESHOLD_KMH,
  LOW_SPEED_THRESHOLD_MS,
  PHYSICS_DT,
  computeClutchEngagement,
  computeCossalterLeanCorrectionDeg,
  computeMotorcycleBrakingLoadTransfer,
  createInitialDrivetrainState,
  createInitialFourWheelState,
  createInitialMotorcycleState,
  evaluateTirePacejka,
  getSurfaceProperties,
  queryTrackSurfaceAt,
  regularizeLowSpeed,
  stepDrivetrain,
  stepFourWheelDynamics,
  stepMotorcycleDynamics,
} from '../core/physics';

describe('M1 — Motor Físico Vehicular Puro (240 Hz)', () => {
  it('1. Catálogo y estática de carga: SSF Hilux vacía (1.14±0.03) vs cargada +850 kg (0.99±0.03)', () => {
    expect(VEHICLE_LIST).toHaveLength(5);

    const hilux = VEHICLES['pickup-hilux'];
    const empty = computeLoadedVehicleMetrics(hilux, { payloadKg: 0, driveMode: '2H' });
    const loaded = computeLoadedVehicleMetrics(hilux, { payloadKg: 850, driveMode: '2H' });

    expect(empty.ssf).toBeGreaterThanOrEqual(1.14 - 0.03);
    expect(empty.ssf).toBeLessThanOrEqual(1.14 + 0.03);
    expect(empty.frontWeightFraction).toBeCloseTo(0.58, 2);
    expect(empty.rearWeightFraction).toBeCloseTo(0.42, 2);

    expect(loaded.totalMassKg).toBe(3050);
    expect(loaded.cgHeightM).toBeCloseTo(0.78, 2);
    expect(loaded.frontWeightFraction).toBeCloseTo(0.431, 2);
    expect(loaded.rearWeightFraction).toBeCloseTo(0.569, 2);
    expect(loaded.ssf).toBeGreaterThanOrEqual(0.99 - 0.03);
    expect(loaded.ssf).toBeLessThanOrEqual(0.99 + 0.03);
    expect(loaded.rearSquatM).toBeGreaterThan(0.08);

    // Chevrolet Colorado 2WD vs 4WD + carga +750 kg + perfil V8
    const chevy = VEHICLES['pickup-chevy'];
    const chevy2wd = computeLoadedVehicleMetrics(chevy, { payloadKg: 0, driveMode: 'RWD' });
    const chevy4wd = computeLoadedVehicleMetrics(chevy, { payloadKg: 0, driveMode: '4H' });
    const chevyLoaded = computeLoadedVehicleMetrics(chevy, { payloadKg: 750, driveMode: 'RWD' });

    expect(chevy2wd.totalMassKg).toBe(1907);
    expect(chevy4wd.totalMassKg).toBe(2109);
    expect(chevy2wd.ssf).toBeCloseTo(1.19, 2);
    expect(chevyLoaded.ssf).toBeCloseTo(1.04, 2);
    expect(chevyLoaded.cgHeightM).toBeCloseTo(0.77, 2);
    expect(chevyLoaded.frontWeightFraction).toBeCloseTo(0.422, 2);
    expect(chevy.optionalV8Profile?.powerHp).toBe(355);

    // Sedán Corolla y SUV RAV4
    const corolla = computeLoadedVehicleMetrics(VEHICLES['sedan-corolla']);
    const rav4 = computeLoadedVehicleMetrics(VEHICLES['suv-rav4']);
    expect(corolla.ssf).toBeCloseTo(1.43, 2);
    expect(rav4.ssf).toBeCloseTo(1.22, 2);
  });

  it('2. SurfaceMap: μ exactos (0.90 seco, 0.55 mojado, 0.35 pintura/grava) y pendiente 12%', () => {
    expect(getSurfaceProperties('asphalt_dry').muPeak).toBeCloseTo(0.9, 4);
    expect(getSurfaceProperties('asphalt_wet').muPeak).toBeCloseTo(0.55, 4);
    expect(getSurfaceProperties('road_paint').muPeak).toBeCloseTo(0.35, 4);
    expect(getSurfaceProperties('gravel').muPeak).toBeCloseTo(0.35, 4);

    const rampDry = getSurfaceProperties('ramp_12pct', 'dry');
    const rampWet = getSurfaceProperties('ramp_12pct', 'rain');
    expect(rampDry.slopeGrade).toBeCloseTo(0.12, 4);
    expect(rampDry.muPeak).toBeCloseTo(0.9, 4);
    expect(rampWet.muPeak).toBeCloseTo(0.55, 4);

    expect(queryTrackSurfaceAt(0, 50, 'dry').type).toBe('ramp_12pct');
    expect(queryTrackSurfaceAt(40, 0, 'dry').type).toBe('gravel');
    expect(queryTrackSurfaceAt(0, 16, 'dry').type).toBe('road_paint');
    expect(queryTrackSurfaceAt(0, 0, 'rain').type).toBe('asphalt_wet');
  });

  it('3. TirePacejka: regularización v_th=3.0 m/s, sensibilidad a carga y círculo de Kamm', () => {
    expect(LOW_SPEED_THRESHOLD_MS).toBe(3.0);
    expect(regularizeLowSpeed(0)).toBeCloseTo(1.5, 4);
    expect(regularizeLowSpeed(3.0)).toBeCloseTo(3.0, 4);
    expect(regularizeLowSpeed(2.9999)).toBeCloseTo(3.0, 3);
    expect(Math.abs(regularizeLowSpeed(2.999) - regularizeLowSpeed(3.0))).toBeLessThan(0.0011);

    // En reposo absoluto no debe producir NaN ni Infinity
    const zeroRes = evaluateTirePacejka({
      vx: 0,
      vy: 0,
      wheelOmega: 0,
      wheelRadiusM: 0.32,
      normalLoadN: 3500,
      nominalLoadN: 3500,
      surfaceMu: 0.9,
    });
    expect(Number.isFinite(zeroRes.fx)).toBe(true);
    expect(Number.isFinite(zeroRes.fy)).toBe(true);

    // Sensibilidad a carga: mayor carga -> menor μ efectivo
    const light = evaluateTirePacejka({
      vx: 15,
      vy: 1.5,
      wheelOmega: 15 / 0.32,
      wheelRadiusM: 0.32,
      normalLoadN: 2000,
      nominalLoadN: 3500,
      surfaceMu: 0.9,
    });
    const heavy = evaluateTirePacejka({
      vx: 15,
      vy: 1.5,
      wheelOmega: 15 / 0.32,
      wheelRadiusM: 0.32,
      normalLoadN: 5500,
      nominalLoadN: 3500,
      surfaceMu: 0.9,
    });
    expect(heavy.effectiveMu).toBeLessThan(light.effectiveMu);

    // Círculo de Kamm: frenar fuerte en curva reduce la fuerza lateral disponible
    const pureCorner = evaluateTirePacejka({
      vx: 18,
      vy: 2.2,
      wheelOmega: 18 / 0.32,
      wheelRadiusM: 0.32,
      normalLoadN: 3500,
      nominalLoadN: 3500,
      surfaceMu: 0.9,
    });
    const trailBrakeCorner = evaluateTirePacejka({
      vx: 18,
      vy: 2.2,
      wheelOmega: 12 / 0.32, // fuerte deslizamiento longitudinal de frenada
      wheelRadiusM: 0.32,
      normalLoadN: 3500,
      nominalLoadN: 3500,
      surfaceMu: 0.9,
    });

    const combinedMag = Math.hypot(trailBrakeCorner.fx, trailBrakeCorner.fy);
    expect(combinedMag).toBeLessThanOrEqual(trailBrakeCorner.maxForceN + 1e-3);
    expect(Math.abs(trailBrakeCorner.fy)).toBeLessThan(Math.abs(pureCorner.fy));
  });

  it('4. DrivetrainEngine: zona de fricción 0.65–0.28, calado manual, AT sin calado, 4L y binding 4H seco', () => {
    expect(CLUTCH_FRICTION_ZONE_START).toBe(0.65);
    expect(CLUTCH_FRICTION_ZONE_FULL).toBe(0.28);

    expect(computeClutchEngagement(0.8).engagement).toBe(0);
    expect(computeClutchEngagement(0.8).inFrictionZone).toBe(false);
    expect(computeClutchEngagement(0.45).inFrictionZone).toBe(true);
    expect(computeClutchEngagement(0.45).engagement).toBeGreaterThan(0);
    expect(computeClutchEngagement(0.45).engagement).toBeLessThan(1);
    expect(computeClutchEngagement(0.15).engagement).toBe(1);
    expect(computeClutchEngagement(0.15).inFrictionZone).toBe(false);

    // Calado real en Sedán 6MT: soltar embrague de golpe en 1ª sin acelerador y con freno pisado
    const corolla = VEHICLES['sedan-corolla'];
    let manualState = createInitialDrivetrainState(corolla);
    for (let i = 0; i < 180; i += 1) {
      const res = stepDrivetrain(corolla, manualState, {
        throttle: 0,
        clutchPedal: 0,
        brake: 0.8,
        requestedGear: 1,
        transmission: '6MT',
        driveMode: 'FWD',
        vehicleSpeedMs: 0,
        wheelSteerRad: 0,
        surfaceMu: 0.9,
        dt: PHYSICS_DT,
      });
      manualState = res.nextState;
    }
    expect(manualState.stalled).toBe(true);
    expect(manualState.engineRunning).toBe(false);
    expect(manualState.rpm).toBe(0);

    // Transmisión automática 6AT no cala aunque esté frenado en 1ª sin gas
    const hilux = VEHICLES['pickup-hilux'];
    let autoState = createInitialDrivetrainState(hilux);
    for (let i = 0; i < 180; i += 1) {
      const res = stepDrivetrain(hilux, autoState, {
        throttle: 0,
        clutchPedal: 0,
        brake: 1,
        requestedGear: 1,
        transmission: '6AT',
        driveMode: '2H',
        vehicleSpeedMs: 0,
        wheelSteerRad: 0,
        surfaceMu: 0.9,
        dt: PHYSICS_DT,
      });
      autoState = res.nextState;
    }
    expect(autoState.stalled).toBe(false);
    expect(autoState.engineRunning).toBe(true);
    expect(autoState.rpm).toBeGreaterThanOrEqual(hilux.idleRpm * 0.98);

    // Multiplicación de reductora 4L (2.57:1) frente a 4H en Hilux
    const baseDt = createInitialDrivetrainState(hilux);
    const res4H = stepDrivetrain(hilux, baseDt, {
      throttle: 0.5,
      clutchPedal: 0,
      brake: 0,
      requestedGear: 1,
      transmission: '6AT',
      driveMode: '4H',
      vehicleSpeedMs: 2,
      wheelSteerRad: 0.35,
      surfaceMu: 0.9,
      dt: PHYSICS_DT,
    });
    const res4L = stepDrivetrain(hilux, baseDt, {
      throttle: 0.5,
      clutchPedal: 0,
      brake: 0,
      requestedGear: 1,
      transmission: '6AT',
      driveMode: '4L',
      vehicleSpeedMs: 2,
      wheelSteerRad: 0,
      surfaceMu: 0.9,
      dt: PHYSICS_DT,
    });
    const res2H = stepDrivetrain(hilux, baseDt, {
      throttle: 0.5,
      clutchPedal: 0,
      brake: 0,
      requestedGear: 1,
      transmission: '6AT',
      driveMode: '2H',
      vehicleSpeedMs: 2,
      wheelSteerRad: 0.35,
      surfaceMu: 0.9,
      dt: PHYSICS_DT,
    });

    expect(res4L.totalGearRatio / res4H.totalGearRatio).toBeCloseTo(2.57, 2);
    expect(res4H.drivelineBindingActive).toBe(true);
    expect(res4H.bindingDragForceN).toBeGreaterThan(0);
    expect(res2H.drivelineBindingActive).toBe(false);
    expect(res2H.bindingDragForceN).toBe(0);
  });

  it('5. Rampa 12%: rollback ~0.51 m en 1 s en neutro y retención/salida en zona de fricción', () => {
    const corolla = VEHICLES['sedan-corolla'];
    let rollbackState = createInitialFourWheelState(corolla);

    // 1.0 s a 240 Hz en punto muerto y sin frenos sobre rampa 12%
    for (let i = 0; i < 240; i += 1) {
      rollbackState = stepFourWheelDynamics(
        corolla,
        rollbackState,
        {
          throttle: 0,
          brake: 0,
          clutchPedal: 1,
          steerInput: 0,
          gear: 0,
          surface: 'ramp_12pct',
        },
        PHYSICS_DT
      );
    }

    expect(rollbackState.x).toBeLessThan(0);
    expect(Math.abs(rollbackState.x)).toBeGreaterThanOrEqual(0.51 - 0.04);
    expect(Math.abs(rollbackState.x)).toBeLessThanOrEqual(0.51 + 0.04);

    // Arranque controlado en pendiente 12% usando zona de fricción (0.42) + acelerador suave
    let hillStart = createInitialFourWheelState(corolla);
    for (let i = 0; i < 240; i += 1) {
      hillStart = stepFourWheelDynamics(
        corolla,
        hillStart,
        {
          throttle: 0.48,
          brake: 0,
          clutchPedal: 0.42,
          steerInput: 0,
          gear: 1,
          transmission: '6MT',
          surface: 'ramp_12pct',
        },
        PHYSICS_DT
      );
    }

    expect(hillStart.drivetrain.stalled).toBe(false);
    expect(hillStart.inFrictionZone).toBe(true);
    expect(hillStart.x).toBeGreaterThan(0);
  });

  it('6. Dinámica 4 ruedas: mayor LTR con Hilux +850 kg y sobreviraje RWD Chevy vacía en mojado', () => {
    const hilux = VEHICLES['pickup-hilux'];
    let sEmpty = createInitialFourWheelState(hilux, {
      payloadKg: 0,
      driveMode: '2H',
      initialSpeedMs: 16,
    });
    let sLoaded = createInitialFourWheelState(hilux, {
      payloadKg: 850,
      driveMode: '2H',
      initialSpeedMs: 16,
    });

    for (let i = 0; i < 180; i += 1) {
      sEmpty = stepFourWheelDynamics(
        hilux,
        sEmpty,
        {
          throttle: 0.25,
          brake: 0,
          clutchPedal: 0,
          steerInput: 0.45,
          gear: 3,
          transmission: '6AT',
          driveMode: '2H',
          payloadKg: 0,
          surface: 'asphalt_dry',
        },
        PHYSICS_DT
      );
      sLoaded = stepFourWheelDynamics(
        hilux,
        sLoaded,
        {
          throttle: 0.25,
          brake: 0,
          clutchPedal: 0,
          steerInput: 0.45,
          gear: 3,
          transmission: '6AT',
          driveMode: '2H',
          payloadKg: 850,
          surface: 'asphalt_dry',
        },
        PHYSICS_DT
      );
    }

    expect(Math.abs(sLoaded.ltr)).toBeGreaterThan(Math.abs(sEmpty.ltr));
    expect(Math.abs(sLoaded.rollRad)).toBeGreaterThan(Math.abs(sEmpty.rollRad));

    // Chevrolet Colorado vacía RWD en lluvia acelera fuerte en curva -> mayor deslizamiento trasero / guiñada que 4H
    const chevy = VEHICLES['pickup-chevy'];
    let rwdWet = createInitialFourWheelState(chevy, {
      payloadKg: 0,
      driveMode: 'RWD',
      initialSpeedMs: 14,
    });
    let awdWet = createInitialFourWheelState(chevy, {
      payloadKg: 0,
      driveMode: '4H',
      initialSpeedMs: 14,
    });

    for (let i = 0; i < 200; i += 1) {
      rwdWet = stepFourWheelDynamics(
        chevy,
        rwdWet,
        {
          throttle: 0.95,
          brake: 0,
          clutchPedal: 0,
          steerInput: 0.35,
          gear: 2,
          transmission: '8AT',
          driveMode: 'RWD',
          payloadKg: 0,
          surface: 'asphalt_wet',
        },
        PHYSICS_DT
      );
      awdWet = stepFourWheelDynamics(
        chevy,
        awdWet,
        {
          throttle: 0.95,
          brake: 0,
          clutchPedal: 0,
          steerInput: 0.35,
          gear: 2,
          transmission: '8AT',
          driveMode: '4H',
          payloadKg: 0,
          surface: 'asphalt_wet',
        },
        PHYSICS_DT
      );
    }

    expect(rwdWet.rearSlipAngleDeg).toBeGreaterThan(awdWet.rearSlipAngleDeg);
    expect(Math.abs(rwdWet.yawRate)).toBeGreaterThan(Math.abs(awdWet.yawRate));
  });

  it('7. Motocicleta single-track: contramanillar >15 km/h, Cossalter, 70/30–80/20, stoppie 1.03 g, Kamm μ=0.35 y pata lateral', () => {
    const moto = VEHICLES['moto-cb300r'];
    expect(COUNTERSTEER_THRESHOLD_KMH).toBe(15.0);

    // 7a. Corrección de Cossalter para neumático de 150 mm
    const cossalter30 = computeCossalterLeanCorrectionDeg(30, 0.15, 0.64);
    expect(cossalter30.cossalterShiftDeg).toBeGreaterThan(3.0);
    expect(cossalter30.effectiveLeanDeg).toBeGreaterThan(33.0);

    // 7b. Dirección directa (<15 km/h) vs contramanillar (>15 km/h)
    let lowSpeed = createInitialMotorcycleState(moto, { initialSpeedMs: 10 / 3.6 });
    for (let i = 0; i < 60; i += 1) {
      lowSpeed = stepMotorcycleDynamics(
        moto,
        lowSpeed,
        {
          throttle: 0.15,
          frontBrake: 0,
          rearBrake: 0,
          clutchPedal: 0,
          steerInput: 0.5, // giro directo a derecha
          gear: 1,
          steeringMode: 'countersteer_real',
        },
        PHYSICS_DT
      );
    }
    expect(lowSpeed.isCountersteerRegime).toBe(false);
    expect(lowSpeed.yawRate).toBeGreaterThan(0);

    let highSpeed = createInitialMotorcycleState(moto, { initialSpeedMs: 60 / 3.6 });
    for (let i = 0; i < 120; i += 1) {
      highSpeed = stepMotorcycleDynamics(
        moto,
        highSpeed,
        {
          throttle: 0.25,
          frontBrake: 0,
          rearBrake: 0,
          clutchPedal: 0,
          steerInput: -0.6, // empuje derecho -> manillar izquierda -> inclinación y giro derecha
          gear: 3,
          steeringMode: 'countersteer_real',
        },
        PHYSICS_DT
      );
    }
    expect(highSpeed.isCountersteerRegime).toBe(true);
    expect(highSpeed.idealLeanDeg).toBeGreaterThan(10);
    expect(highSpeed.effectiveLeanDeg).toBeGreaterThan(highSpeed.idealLeanDeg);
    expect(highSpeed.yawRate).toBeGreaterThan(0);

    // 7c. Transferencia de frenado 70/30–80/20 y límite stoppie ~1.03 g
    const transferFirm = computeMotorcycleBrakingLoadTransfer(moto, 0.55);
    expect(transferFirm.frontLoadFraction).toBeGreaterThanOrEqual(0.7);
    expect(transferFirm.frontLoadFraction).toBeLessThanOrEqual(0.8);
    expect(transferFirm.rearLoadFraction).toBeGreaterThanOrEqual(0.2);
    expect(transferFirm.rearLoadFraction).toBeLessThanOrEqual(0.3);
    expect(transferFirm.stoppieActive).toBe(false);

    expect(transferFirm.stoppieThresholdG).toBeGreaterThanOrEqual(1.03 - 0.03);
    expect(transferFirm.stoppieThresholdG).toBeLessThanOrEqual(1.03 + 0.03);

    const stoppieCheck = computeMotorcycleBrakingLoadTransfer(moto, 1.04);
    expect(stoppieCheck.stoppieActive).toBe(true);
    expect(stoppieCheck.rearNormalLoadN).toBe(0);

    // 7d. Pérdida severa de margen de frenado en curva sobre pintura/grava (μ=0.35)
    const dryCorner = stepMotorcycleDynamics(
      moto,
      createInitialMotorcycleState(moto, { initialSpeedMs: 45 / 3.6, initialLeanDeg: 16 }),
      {
        throttle: 0,
        frontBrake: 0.45,
        rearBrake: 0,
        clutchPedal: 1,
        steerInput: -0.42,
        gear: 3,
        surface: 'asphalt_dry',
      },
      PHYSICS_DT
    );
    const paintCorner = stepMotorcycleDynamics(
      moto,
      createInitialMotorcycleState(moto, { initialSpeedMs: 45 / 3.6, initialLeanDeg: 16 }),
      {
        throttle: 0,
        frontBrake: 0.45,
        rearBrake: 0,
        clutchPedal: 1,
        steerInput: -0.42,
        gear: 3,
        surface: 'road_paint',
      },
      PHYSICS_DT
    );
    expect(paintCorner.frontBrakingMarginN).toBeLessThan(dryCorner.frontBrakingMarginN * 0.3);
    expect(paintCorner.lowsideFell).toBe(true);
    expect(dryCorner.lowsideFell).toBe(false);

    // 7e. Corte inmediato de motor al meter 1ª con pata lateral bajada
    const sideStandState = stepMotorcycleDynamics(
      moto,
      createInitialMotorcycleState(moto, { initialSpeedMs: 0 }),
      {
        throttle: 0.2,
        frontBrake: 0,
        rearBrake: 0,
        clutchPedal: 1,
        steerInput: 0,
        gear: 1,
        sideStandDown: true,
      },
      PHYSICS_DT
    );
    expect(sideStandState.sideStandCutoffTriggered).toBe(true);
    expect(sideStandState.drivetrain.engineRunning).toBe(false);
    expect(sideStandState.drivetrain.stalled).toBe(true);
    expect(sideStandState.drivetrain.rpm).toBe(0);
  });
});
