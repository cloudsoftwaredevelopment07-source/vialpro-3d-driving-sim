import { useState } from 'react';
import { Activity, Bike, Car } from 'lucide-react';
import { VEHICLES, computeLoadedVehicleMetrics } from '../../data/vehicles';
import {
  COUNTERSTEER_THRESHOLD_KMH,
  computeCossalterLeanCorrectionDeg,
  computeMotorcycleBrakingLoadTransfer,
} from '../../core/physics/MotorcycleDynamics';
import { GRAVITY, SURFACE_CATALOG } from '../../core/physics/SurfaceMap';
import type { SurfaceType, VehicleId } from '../../types';

const FOUR_WHEEL_IDS: readonly VehicleId[] = [
  'sedan-corolla',
  'suv-rav4',
  'pickup-hilux',
  'pickup-chevy',
];

export function PhysicsDynamicsLab() {
  const [tab, setTab] = useState<'fourwheel' | 'moto'>('fourwheel');

  // Estado 4 ruedas
  const [fwVehicleId, setFwVehicleId] = useState<VehicleId>('pickup-hilux');
  const [payloadKg, setPayloadKg] = useState(850);
  const [speedKmh, setSpeedKmh] = useState(60);
  const [curveRadiusM, setCurveRadiusM] = useState(40);
  const [fwSurface, setFwSurface] = useState<SurfaceType>('asphalt_dry');

  // Estado moto
  const [motoSpeedKmh, setMotoSpeedKmh] = useState(60);
  const [idealLeanDeg, setIdealLeanDeg] = useState(25);
  const [rearTireMm, setRearTireMm] = useState(150);
  const [frontBrake, setFrontBrake] = useState(0.6);
  const [rearBrake, setRearBrake] = useState(0.25);
  const [motoSurface, setMotoSurface] = useState<SurfaceType>('asphalt_dry');

  // Cálculos 4 ruedas
  const fwSpec = VEHICLES[fwVehicleId];
  const maxPayload = fwSpec.bed?.payloadOptionsKg.at(-1) ?? 0;
  const clampedPayload = Math.min(payloadKg, maxPayload);
  const metrics = computeLoadedVehicleMetrics(fwSpec, {
    payloadKg: clampedPayload,
    driveMode: fwSpec.defaultDriveMode,
  });
  const speedMs = speedKmh / 3.6;
  const lateralG = (speedMs * speedMs) / (Math.max(10, curveRadiusM) * GRAVITY);
  const muFw = SURFACE_CATALOG[fwSurface].muPeak;
  const ltr = Math.max(-1, Math.min(1, lateralG / metrics.ssf));
  const willRolloverFirst = metrics.ssf < muFw;
  const kammFw = Math.min(1.5, lateralG / muFw);

  // Cálculos moto
  const motoSpec = VEHICLES['moto-cb300r'];
  const cossalter = computeCossalterLeanCorrectionDeg(
    idealLeanDeg,
    rearTireMm / 1000,
    motoSpec.dimensions.cgHeightEmptyM
  );
  const isCountersteer = motoSpeedKmh > COUNTERSTEER_THRESHOLD_KMH;
  const muMoto = motoSurface === 'asphalt_dry' ? 1.08 : SURFACE_CATALOG[motoSurface].muPeak;
  const estDecelG = (frontBrake * 0.92 + rearBrake * 0.25) * (muMoto / 1.08);
  const brakingTransfer = computeMotorcycleBrakingLoadTransfer(motoSpec, estDecelG);
  const latFactor = Math.tan((idealLeanDeg * Math.PI) / 180);
  const motoKammUsage = Math.hypot(estDecelG, latFactor) / Math.max(0.2, muMoto);

  return (
    <div data-testid="physics-dynamics-lab" className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-100">
          <Activity className="h-4 w-4 text-emerald-400" />
          Lab 2 — Física Vehicular (SSF/Batea y Contramanillar/Cossalter)
        </h3>
        <div className="flex gap-1.5">
          <button
            id="physics-tab-fourwheel"
            type="button"
            onClick={() => setTab('fourwheel')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
              tab === 'fourwheel'
                ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                : 'border-slate-800 bg-slate-950 text-slate-400'
            }`}
          >
            <Car className="h-3.5 w-3.5" />
            4 Ruedas: SSF / LTR
          </button>
          <button
            id="physics-tab-moto"
            type="button"
            onClick={() => setTab('moto')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
              tab === 'moto'
                ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
                : 'border-slate-800 bg-slate-950 text-slate-400'
            }`}
          >
            <Bike className="h-3.5 w-3.5" />
            Moto: Cossalter / Kamm
          </button>
        </div>
      </div>

      {tab === 'fourwheel' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <div className="grid grid-cols-2 gap-1.5">
              {FOUR_WHEEL_IDS.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setFwVehicleId(id);
                    setPayloadKg(VEHICLES[id].bed?.payloadOptionsKg.at(-1) ?? 0);
                  }}
                  className={`rounded-md border px-2 py-1.5 text-left text-xs font-medium ${
                    fwVehicleId === id
                      ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                  }`}
                >
                  {VEHICLES[id].name}
                </button>
              ))}
            </div>

            {maxPayload > 0 && (
              <label className="block space-y-1 text-xs">
                <div className="flex justify-between tabular-nums">
                  <span className="text-slate-300">Carga en batea / pasajeros</span>
                  <span className="text-amber-300">{clampedPayload} kg</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={maxPayload}
                  step={50}
                  value={clampedPayload}
                  onChange={(e) => setPayloadKg(Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </label>
            )}

            <label className="block space-y-1 text-xs">
              <div className="flex justify-between tabular-nums">
                <span className="text-slate-300">Velocidad en curva</span>
                <span className="text-sky-300">{speedKmh} km/h</span>
              </div>
              <input
                type="range"
                min={20}
                max={110}
                step={2}
                value={speedKmh}
                onChange={(e) => setSpeedKmh(Number(e.target.value))}
                className="w-full accent-sky-400"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <div className="flex justify-between tabular-nums">
                <span className="text-slate-300">Radio de curva</span>
                <span className="text-slate-200">{curveRadiusM} m</span>
              </div>
              <input
                type="range"
                min={15}
                max={100}
                step={5}
                value={curveRadiusM}
                onChange={(e) => setCurveRadiusM(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </label>

            <div className="grid grid-cols-3 gap-1.5">
              {(['asphalt_dry', 'asphalt_wet', 'gravel'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setFwSurface(s)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                    fwSurface === s
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                  }`}
                >
                  {s === 'asphalt_dry' ? 'Seco 0.90' : s === 'asphalt_wet' ? 'Mojado 0.55' : 'Grava 0.35'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3 lg:col-span-7">
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
              <svg viewBox="0 0 360 155" className="h-[155px] w-full" role="img" aria-label="Diagrama SSF y centro de gravedad">
                <line x1="20" y1="130" x2="340" y2="130" stroke="#334155" strokeWidth="2" />
                {/* Carrocería vista trasera con balanceo */}
                <g transform={`translate(180, 128) rotate(${Math.min(12, ltr * 10)})`}>
                  <rect x="-56" y="-22" width="22" height="22" rx="4" fill="#0f172a" stroke="#64748b" />
                  <rect x="34" y="-22" width="22" height="22" rx="4" fill="#0f172a" stroke="#64748b" />
                  <rect
                    x="-62"
                    y={-72 + metrics.rearSquatM * 120}
                    width="124"
                    height="50"
                    rx="8"
                    fill="#1e293b"
                    stroke={ltr >= 0.8 ? '#f43f5e' : '#38bdf8'}
                    strokeWidth="2"
                  />
                  {/* CG marker */}
                  <circle cx="0" cy={-(metrics.cgHeightM * 80)} r="7" fill="#f59e0b" />
                  <line x1="-45" y1="2" x2="45" y2="2" stroke="#10b981" strokeWidth="2" />
                  <text x="12" y={-(metrics.cgHeightM * 80) + 4} fontSize="10" fill="#fde68a">
                    hCG {metrics.cgHeightM.toFixed(2)} m
                  </text>
                </g>
                <text x="24" y="22" fontSize="10" fill="#94a3b8">
                  Vía T: {fwSpec.dimensions.trackWidthM.toFixed(3)} m · Reparto F/R:{' '}
                  {Math.round(metrics.frontWeightFraction * 100)}/{Math.round(metrics.rearWeightFraction * 100)}%
                </text>
              </svg>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs tabular-nums">
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                <p className="text-[10px] text-slate-400">SSF Estático</p>
                <p className={`text-lg font-bold ${metrics.ssf < 1.05 ? 'text-amber-300' : 'text-emerald-300'}`}>
                  {metrics.ssf.toFixed(2)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                <p className="text-[10px] text-slate-400">Acel. Lateral</p>
                <p className="text-lg font-bold text-sky-300">{lateralG.toFixed(2)} g</p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                <p className="text-[10px] text-slate-400">LTR Dinámico</p>
                <p className={`text-lg font-bold ${ltr >= 0.8 ? 'text-rose-400' : 'text-slate-100'}`}>
                  {ltr.toFixed(2)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                <p className="text-[10px] text-slate-400">Squat Trasero</p>
                <p className="text-lg font-bold text-amber-300">
                  {(metrics.rearSquatM * 100).toFixed(1)} cm
                </p>
              </div>
            </div>

            <p className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-300">
              <strong className={kammFw > 1 ? 'text-rose-400' : willRolloverFirst ? 'text-amber-300' : 'text-emerald-300'}>
                Diagnóstico:
              </strong>{' '}
              {ltr >= 0.8
                ? 'LTR crítico (>= 0.80): riesgo elevado de vuelco / pérdida de apoyo interior.'
                : kammFw > 1
                  ? 'Satura adherencia lateral: el vehículo derrapará antes de completar el giro.'
                  : willRolloverFirst
                    ? 'Margen SSF menor que μ: exige moderar giros bruscos en seco.'
                    : 'Margen estable dentro del Círculo de Kamm y umbral SSF.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <label className="block space-y-1 text-xs">
              <div className="flex justify-between tabular-nums">
                <span className="text-slate-300">Velocidad</span>
                <span className={isCountersteer ? 'text-rose-300 font-semibold' : 'text-sky-300'}>
                  {motoSpeedKmh} km/h · {isCountersteer ? 'Contramanillar' : 'Directa'}
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={110}
                step={1}
                value={motoSpeedKmh}
                onChange={(e) => setMotoSpeedKmh(Number(e.target.value))}
                className="w-full accent-rose-400"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <div className="flex justify-between tabular-nums">
                <span className="text-slate-300">Inclinación ideal (φ_ideal)</span>
                <span className="text-sky-300">{idealLeanDeg}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={42}
                step={1}
                value={idealLeanDeg}
                onChange={(e) => setIdealLeanDeg(Number(e.target.value))}
                className="w-full accent-sky-400"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <div className="flex justify-between tabular-nums">
                <span className="text-slate-300">Ancho neumático trasero</span>
                <span className="text-amber-300">{rearTireMm} mm</span>
              </div>
              <input
                type="range"
                min={110}
                max={190}
                step={10}
                value={rearTireMm}
                onChange={(e) => setRearTireMm(Number(e.target.value))}
                className="w-full accent-amber-400"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs">
                <span className="text-slate-300">Freno Del. {Math.round(frontBrake * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={frontBrake}
                  onChange={(e) => setFrontBrake(Number(e.target.value))}
                  className="w-full accent-sky-400"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-300">Freno Tras. {Math.round(rearBrake * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={rearBrake}
                  onChange={(e) => setRearBrake(Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(['asphalt_dry', 'asphalt_wet', 'road_paint'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setMotoSurface(s)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                    motoSurface === s
                      ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                  }`}
                >
                  {s === 'asphalt_dry' ? 'Seco' : s === 'asphalt_wet' ? 'Mojado 0.55' : 'Pintura 0.35'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3 lg:col-span-7">
            <div className="grid grid-cols-2 gap-3">
              {/* Perfil Cossalter */}
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                <p className="mb-1 text-[10px] text-slate-400">Corrección de Cossalter</p>
                <svg viewBox="0 0 160 120" className="h-[115px] w-full">
                  <line x1="15" y1="105" x2="145" y2="105" stroke="#334155" strokeWidth="2" />
                  <line x1="80" y1="105" x2="80" y2="20" stroke="#1e293b" strokeDasharray="3 3" />
                  <g transform={`translate(80, 105) rotate(${idealLeanDeg})`}>
                    <line x1="0" y1="0" x2="0" y2="-75" stroke="#38bdf8" strokeWidth="2" strokeDasharray="3 2" />
                  </g>
                  <g transform={`translate(80, 105) rotate(${cossalter.effectiveLeanDeg})`}>
                    <line x1="0" y1="0" x2="0" y2="-75" stroke="#f43f5e" strokeWidth="3" />
                    <circle cx="0" cy="-75" r="5" fill="#f43f5e" />
                  </g>
                  <text x="8" y="16" fontSize="9" fill="#38bdf8">φ ideal {idealLeanDeg}°</text>
                  <text x="8" y="28" fontSize="9" fill="#fb7185">
                    φ real {cossalter.effectiveLeanDeg.toFixed(1)}° (+{cossalter.cossalterShiftDeg.toFixed(1)}°)
                  </text>
                </svg>
              </div>

              {/* Círculo de Kamm */}
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                <p className="mb-1 text-[10px] text-slate-400">Círculo de Kamm ({Math.round(motoKammUsage * 100)}%)</p>
                <svg viewBox="0 0 120 120" className="h-[115px] w-full">
                  <circle cx="60" cy="60" r="46" fill="#0f172a" stroke="#334155" strokeWidth="2" />
                  <line x1="14" y1="60" x2="106" y2="60" stroke="#1e293b" />
                  <line x1="60" y1="14" x2="60" y2="106" stroke="#1e293b" />
                  <circle
                    cx="60"
                    cy="60"
                    r={Math.min(50, Math.max(4, motoKammUsage * 46))}
                    fill="none"
                    stroke={motoKammUsage > 1 ? '#f43f5e' : motoKammUsage > 0.78 ? '#f59e0b' : '#34d399'}
                    strokeWidth="2.5"
                  />
                  <line
                    x1="60"
                    y1="60"
                    x2={60 + Math.min(46, (latFactor / muMoto) * 46)}
                    y2={60 + Math.min(46, (estDecelG / muMoto) * 46)}
                    stroke="#38bdf8"
                    strokeWidth="2.5"
                  />
                </svg>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                <p className="text-[10px] text-slate-400">Reparto Frenada</p>
                <p className="text-sm font-bold text-sky-300">
                  {Math.round(brakingTransfer.frontLoadFraction * 100)} /{' '}
                  {Math.round(brakingTransfer.rearLoadFraction * 100)} %
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                <p className="text-[10px] text-slate-400">Deceleración</p>
                <p className={`text-sm font-bold ${brakingTransfer.stoppieActive ? 'text-rose-400' : 'text-emerald-300'}`}>
                  {estDecelG.toFixed(2)} g {brakingTransfer.stoppieActive ? 'STOPPIE' : ''}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                <p className="text-[10px] text-slate-400">Riesgo Lowside</p>
                <p className={`text-sm font-bold ${motoKammUsage > 1 ? 'text-rose-400' : 'text-emerald-300'}`}>
                  {motoKammUsage > 1 ? 'ALTO (>100%)' : 'Controlado'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
