import { useEffect, useRef, useState } from 'react';
import { Gauge, Pause, Play, RotateCcw, StepForward } from 'lucide-react';
import { VEHICLES } from '../../data/vehicles';
import {
  CLUTCH_FRICTION_ZONE_FULL,
  CLUTCH_FRICTION_ZONE_START,
  computeClutchEngagement,
} from '../../core/physics/DrivetrainEngine';
import {
  createInitialFourWheelState,
  stepFourWheelDynamics,
  type FourWheelState,
} from '../../core/physics/FourWheelDynamics';
import {
  createInitialMotorcycleState,
  stepMotorcycleDynamics,
  type MotorcycleState,
} from '../../core/physics/MotorcycleDynamics';
import type { SurfaceType, VehicleId } from '../../types';

const LAB_VEHICLES: readonly { id: VehicleId; label: string; payloadKg: number }[] = [
  { id: 'sedan-corolla', label: 'Sedán 6MT', payloadKg: 0 },
  { id: 'pickup-hilux', label: 'Pick-Up Diésel 6MT (+850 kg)', payloadKg: 850 },
  { id: 'moto-cb300r', label: 'Motocicleta 6MT Secuencial', payloadKg: 0 },
];

export function ClutchFrictionLab() {
  const [vehicleId, setVehicleId] = useState<VehicleId>('sedan-corolla');
  const [surface, setSurface] = useState<SurfaceType>('asphalt_dry');
  const [clutchPedal, setClutchPedal] = useState(1.0);
  const [throttle, setThrottle] = useState(0.2);
  const [brake, setBrake] = useState(0.0);
  const [gear, setGear] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);

  const spec = VEHICLES[vehicleId];
  const isMoto = spec.category === 'motorcycle';
  const payloadKg = vehicleId === 'pickup-hilux' ? 850 : 0;

  const fourWheelRef = useRef<FourWheelState>(
    createInitialFourWheelState(VEHICLES['sedan-corolla'], { payloadKg: 0, driveMode: 'FWD' })
  );
  const motoRef = useRef<MotorcycleState>(
    createInitialMotorcycleState(VEHICLES['moto-cb300r'])
  );

  const [telemetry, setTelemetry] = useState({
    rpm: spec.idleRpm,
    speedKmh: 0,
    distanceM: 0,
    stalled: false,
    elapsedS: 0,
  });

  const resetBank = (nextVehicleId: VehicleId = vehicleId) => {
    const nextSpec = VEHICLES[nextVehicleId];
    setIsPlaying(false);
    if (nextSpec.category === 'motorcycle') {
      motoRef.current = createInitialMotorcycleState(nextSpec);
    } else {
      fourWheelRef.current = createInitialFourWheelState(nextSpec, {
        payloadKg: nextVehicleId === 'pickup-hilux' ? 850 : 0,
        driveMode: nextSpec.defaultDriveMode,
      });
    }
    setTelemetry({
      rpm: nextSpec.idleRpm,
      speedKmh: 0,
      distanceM: 0,
      stalled: false,
      elapsedS: 0,
    });
  };

  const advanceSeconds = (durationS: number) => {
    const chunk = 0.025;
    const iterations = Math.max(1, Math.round(durationS / chunk));
    for (let i = 0; i < iterations; i += 1) {
      if (isMoto) {
        motoRef.current = stepMotorcycleDynamics(
          spec,
          motoRef.current,
          {
            throttle,
            frontBrake: brake,
            rearBrake: brake * 0.4,
            clutchPedal,
            steerInput: 0,
            gear,
            transmission: '6MT_SEQ',
            surface,
          },
          chunk
        );
      } else {
        fourWheelRef.current = stepFourWheelDynamics(
          spec,
          fourWheelRef.current,
          {
            throttle,
            brake,
            clutchPedal,
            steerInput: 0,
            gear,
            transmission: '6MT',
            driveMode: spec.defaultDriveMode,
            payloadKg,
            surface,
          },
          chunk
        );
      }
    }

    if (isMoto) {
      const m = motoRef.current;
      setTelemetry((prev) => ({
        rpm: Math.round(m.drivetrain.rpm),
        speedKmh: Number((m.speedMs * 3.6).toFixed(1)),
        distanceM: Number(m.x.toFixed(2)),
        stalled: m.drivetrain.stalled,
        elapsedS: Number((prev.elapsedS + durationS).toFixed(2)),
      }));
    } else {
      const f = fourWheelRef.current;
      setTelemetry((prev) => ({
        rpm: Math.round(f.drivetrain.rpm),
        speedKmh: Number((f.vx * 3.6).toFixed(1)),
        distanceM: Number(f.x.toFixed(2)),
        stalled: f.drivetrain.stalled,
        elapsedS: Number((prev.elapsedS + durationS).toFixed(2)),
      }));
    }
  };

  // Bucle interactivo throttled (~15 Hz)
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      advanceSeconds(0.066);
    }, 66);
    return () => window.clearInterval(id);
  });

  const clutchInfo = computeClutchEngagement(clutchPedal);
  const discGapPx = Math.round(clutchPedal * 44);
  const engagementPct = Math.round(clutchInfo.engagement * 100);

  return (
    <div data-testid="clutch-friction-lab" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Controles interactivos */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-5">
        <div>
          <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-100">
            <Gauge className="h-4 w-4 text-sky-400" />
            Lab 1 — Embrague y Zona de Fricción (240 Hz)
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Experimenta el punto de mordida entre{' '}
            <strong className="text-amber-300">{CLUTCH_FRICTION_ZONE_FULL.toFixed(2)}</strong> y{' '}
            <strong className="text-amber-300">{CLUTCH_FRICTION_ZONE_START.toFixed(2)}</strong>{' '}
            sobre llano o rampa del 12 % usando el solver real de transmisión.
          </p>
        </div>

        {/* Selector de banco */}
        <div className="flex flex-wrap gap-1.5">
          {LAB_VEHICLES.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                setVehicleId(v.id);
                setGear(1);
                resetBank(v.id);
              }}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                vehicleId === v.id
                  ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        {/* Pendiente */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setSurface('asphalt_dry');
              resetBank();
            }}
            className={`rounded-md border px-2.5 py-1.5 text-xs font-medium ${
              surface === 'asphalt_dry'
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-800 bg-slate-950 text-slate-400'
            }`}
          >
            Asfalto Plano (0 %)
          </button>
          <button
            type="button"
            onClick={() => {
              setSurface('ramp_12pct');
              resetBank();
            }}
            className={`rounded-md border px-2.5 py-1.5 text-xs font-medium ${
              surface === 'ramp_12pct'
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                : 'border-slate-800 bg-slate-950 text-slate-400'
            }`}
          >
            Rampa Pendiente 12 %
          </button>
        </div>

        {/* Marcha */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-300">Marcha seleccionada</span>
          <div className="flex gap-1.5">
            {[0, 1, 2].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGear(g)}
                className={`h-8 w-10 rounded-md border text-xs font-semibold ${
                  gear === g
                    ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                    : 'border-slate-800 bg-slate-950 text-slate-400'
                }`}
              >
                {g === 0 ? 'N' : `${g}ª`}
              </button>
            ))}
          </div>
        </div>

        {/* Sliders de pedales */}
        <label className="space-y-1 text-xs">
          <div className="flex justify-between tabular-nums">
            <span className="text-slate-300">Pedal de Embrague (1.00 = pisado)</span>
            <span className={clutchInfo.inFrictionZone ? 'font-semibold text-amber-300' : 'text-sky-300'}>
              {clutchPedal.toFixed(2)} {clutchInfo.inFrictionZone ? '· BITE' : ''}
            </span>
          </div>
          <input
            id="clutch-lab-slider"
            aria-label="Pedal de embrague"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={clutchPedal}
            onChange={(e) => setClutchPedal(Number(e.target.value))}
            className="w-full accent-amber-400"
          />
        </label>

        <label className="space-y-1 text-xs">
          <div className="flex justify-between tabular-nums">
            <span className="text-slate-300">Acelerador</span>
            <span className="text-emerald-300">{Math.round(throttle * 100)} %</span>
          </div>
          <input
            aria-label="Acelerador"
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={throttle}
            onChange={(e) => setThrottle(Number(e.target.value))}
            className="w-full accent-emerald-400"
          />
        </label>

        <label className="space-y-1 text-xs">
          <div className="flex justify-between tabular-nums">
            <span className="text-slate-300">Freno</span>
            <span className="text-rose-300">{Math.round(brake * 100)} %</span>
          </div>
          <input
            aria-label="Freno"
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={brake}
            onChange={(e) => setBrake(Number(e.target.value))}
            className="w-full accent-rose-500"
          />
        </label>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            id="clutch-lab-step"
            type="button"
            onClick={() => advanceSeconds(0.25)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/25"
          >
            <StepForward className="h-3.5 w-3.5" />
            Avanzar +0.25 s
          </button>
          <button
            id="clutch-lab-play"
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
              isPlaying
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
            }`}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? 'Pausar' : 'Simulación Continua'}
          </button>
          <button
            id="clutch-lab-reset"
            type="button"
            onClick={() => resetBank()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reiniciar Banco
          </button>
        </div>
      </div>

      {/* Diagrama mecánico SVG y telemetría */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-7">
        <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
          <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
            <span>Sección Esquemática del Embrague</span>
            <span className="tabular-nums">t = {telemetry.elapsedS.toFixed(2)} s</span>
          </div>
          <svg viewBox="0 0 420 150" className="h-[155px] w-full" role="img" aria-label="Diagrama de embrague">
            {/* Banda Zona de Fricción */}
            <rect x="148" y="12" width="124" height="10" rx="3" fill="#451a03" />
            <rect x="183" y="12" width="46" height="10" rx="2" fill="#f59e0b" opacity="0.65" />
            <circle cx={148 + (1 - clutchPedal) * 124} cy="17" r="6" fill={clutchInfo.inFrictionZone ? '#34d399' : '#38bdf8'} />
            <text x="148" y="34" fontSize="9" fill="#94a3b8">1.00 (Pisado)</text>
            <text x="232" y="34" fontSize="9" fill="#94a3b8">0.00 (Suelto)</text>

            {/* Eje motor */}
            <rect x="24" y="74" width="122" height="18" rx="3" fill="#475569" />
            <text x="36" y="64" fontSize="10" fill="#cbd5e1">Motor / Volante</text>
            {/* Volante motor */}
            <rect x="142" y="46" width="22" height="74" rx="4" fill="#64748b" stroke="#94a3b8" strokeWidth="1.5" />

            {/* Disco de fricción desplazable */}
            <g transform={`translate(${discGapPx}, 0)`}>
              <rect
                x="166"
                y="50"
                width="16"
                height="66"
                rx="3"
                fill={clutchInfo.inFrictionZone ? '#f59e0b' : engagementPct === 100 ? '#10b981' : '#38bdf8'}
              />
              <rect x="182" y="76" width="150" height="14" rx="3" fill="#334155" />
              <text x="195" y="64" fontSize="10" fill="#cbd5e1">
                Disco · Acople {engagementPct} %
              </text>
            </g>

            {/* Caja / Ruedas */}
            <rect x="330" y="54" width="66" height="58" rx="6" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
            <text x="342" y="80" fontSize="10" fill="#7dd3fc">Caja</text>
            <text x="340" y="95" fontSize="11" fontWeight="bold" fill="#f8fafc">
              {gear === 0 ? 'N' : `${gear}ª`}
            </text>
          </svg>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">RPM Motor</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-100">{telemetry.rpm}</p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Acople Disco</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-amber-300">{engagementPct} %</p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Estado Motor</p>
            <p
              className={`mt-1 text-sm font-bold ${
                telemetry.stalled ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              {telemetry.stalled ? 'CALADO' : 'ACTIVO'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Velocidad</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-sky-300">
              {telemetry.speedKmh.toFixed(1)} <span className="text-xs font-normal text-slate-400">km/h</span>
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Avance / Rollback</p>
            <p
              className={`mt-1 text-lg font-bold tabular-nums ${
                telemetry.distanceM < -0.05 ? 'text-rose-400' : 'text-emerald-300'
              }`}
            >
              {telemetry.distanceM >= 0 ? '+' : ''}
              {telemetry.distanceM.toFixed(2)} m
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Zona de Fricción</p>
            <p
              className={`mt-1 text-sm font-bold ${
                clutchInfo.inFrictionZone ? 'text-emerald-400' : 'text-slate-300'
              }`}
            >
              {clutchInfo.inFrictionZone ? 'EN BITE' : 'FUERA'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
