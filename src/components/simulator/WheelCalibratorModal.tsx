import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Gamepad2, RotateCcw, Sliders, X } from 'lucide-react';
import {
  WheelCalibratorWizard,
  createDefaultGamepadProfile,
  createLogitechG29Profile,
  createThrustmasterProfile,
  evaluateCalibratedGamepad,
  type WheelWizardState,
} from '../../core/input/WheelCalibrator';
import { useVialStore } from '../../store/useVialStore';

interface RawGamepadReading {
  readonly connected: boolean;
  readonly name: string;
  readonly axes: readonly number[];
  readonly buttons: readonly number[];
}

function readConnectedGamepad(): RawGamepadReading {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return { connected: false, name: 'Sin periférico USB detectado', axes: [0, 0, 0, 0], buttons: [] };
  }
  const pads = navigator.getGamepads();
  for (const pad of pads) {
    if (pad && pad.connected) {
      return {
        connected: true,
        name: pad.id || 'Mando / Volante conectado',
        axes: Array.from(pad.axes),
        buttons: pad.buttons.map((b) => b.value),
      };
    }
  }
  return { connected: false, name: 'Sin periférico USB detectado', axes: [0, 0, 0, 0], buttons: [] };
}

export function WheelCalibratorModal() {
  const isOpen = useVialStore((s) => s.wheelCalibratorOpen);
  const wheelProfile = useVialStore((s) => s.wheelProfile);
  const setOpen = useVialStore((s) => s.setWheelCalibratorOpen);
  const setWheelProfile = useVialStore((s) => s.setWheelProfile);

  const wizardRef = useRef<WheelCalibratorWizard>(new WheelCalibratorWizard());
  const [wizardState, setWizardState] = useState<WheelWizardState>(() =>
    wizardRef.current.getState()
  );
  const [reading, setReading] = useState<RawGamepadReading>(() => readConnectedGamepad());
  const [simInvertSteer, setSimInvertSteer] = useState(false);
  const [simCombinedPedals, setSimCombinedPedals] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const interval = window.setInterval(() => {
      setReading(readConnectedGamepad());
    }, 75);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearInterval(interval);
    };
  }, [isOpen, setOpen]);

  const calibrated = useMemo(
    () => evaluateCalibratedGamepad(reading.axes, reading.buttons, wheelProfile),
    [reading, wheelProfile]
  );

  if (!isOpen) return null;

  const applyPreset = (name: string, next: ReturnType<typeof createDefaultGamepadProfile>) => {
    setWheelProfile(next);
    setStatusBanner(`Perfil aplicado: ${name}`);
  };

  const handleStep1Neutral = () => {
    const sample = reading.connected ? reading.axes : [0, 0, 1, 1];
    setWizardState(wizardRef.current.captureNeutral(sample));
    setStatusBanner(null);
  };

  const handleStep2SteerRight = () => {
    const sample = reading.connected
      ? reading.axes
      : [simInvertSteer ? -0.92 : 0.92, 0, 1, 1];
    setWizardState(wizardRef.current.captureSteeringRight(sample));
  };

  const handleStep3Pedals = () => {
    if (reading.connected) {
      setWizardState(wizardRef.current.captureThrottleAndBrake(reading.axes, reading.axes));
      return;
    }
    if (simCombinedPedals) {
      // Pedales combinados en eje 1 (-1 acelerador, +1 freno)
      setWizardState(
        wizardRef.current.captureThrottleAndBrake([0, -0.95, 1, 1], [0, 0.95, 1, 1])
      );
    } else {
      // Pedales independientes invertidos tipo Logitech (+1 reposo -> -1 fondo)
      setWizardState(
        wizardRef.current.captureThrottleAndBrake([0, 0, -1, 1], [0, 0, 1, -1])
      );
    }
  };

  const handleStep4Finish = (withClutch: boolean) => {
    const clutchSample = withClutch
      ? reading.connected
        ? reading.axes
        : [0, 0, 1, 1, -1]
      : null;
    const saved = wizardRef.current.captureClutchAndFinish(
      clutchSample,
      reading.connected ? reading.name : 'Volante Calibrado (Asistente 4 Pasos)'
    );
    setWheelProfile({
      ...saved,
      steerDeadzone: wheelProfile.steerDeadzone,
      pedalDeadzone: wheelProfile.pedalDeadzone,
    });
    setWizardState(wizardRef.current.getState());
    setStatusBanner(
      `Perfil guardado (${saved.steerInverted ? 'eje invertido' : 'eje directo'}, ${
        saved.combinedPedals ? 'pedales combinados' : 'pedales separados'
      }${saved.clutchAxis ? ', con embrague' : ', sin embrague'}).`
    );
  };

  const handleResetWizard = () => {
    wizardRef.current.reset();
    setWizardState(wizardRef.current.getState());
    setStatusBanner(null);
  };

  const stepIndex =
    wizardState.step === 'neutral'
      ? 1
      : wizardState.step === 'steering_right'
        ? 2
        : wizardState.step === 'pedals_throttle_brake'
          ? 3
          : 4;

  return (
    <div
      data-testid="wheel-calibrator-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Calibración de volante y mandos"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-400">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                Calibración de Volante y Pedales (Web Gamepad API)
              </h2>
              <p className="text-xs text-slate-400">
                Perfil activo: <strong className="text-sky-300">{wheelProfile.profileName}</strong> ·{' '}
                <span className={reading.connected ? 'text-emerald-400' : 'text-amber-300'}>
                  {reading.name}
                </span>
              </p>
            </div>
          </div>
          <button
            id="close-wheel-calibrator-btn"
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Cerrar calibrador"
            className="rounded-lg border border-slate-700 bg-slate-950 p-1.5 text-slate-300 hover:border-slate-500 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Presets OEM */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Perfiles Rápidos OEM
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                id="preset-gamepad-default"
                type="button"
                onClick={() => applyPreset('Gamepad Estándar', createDefaultGamepadProfile())}
                className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                  wheelProfile.profileName.includes('Gamepad')
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                }`}
              >
                Gamepad Estándar
                <span className="block text-[10px] text-slate-400">Xbox / PlayStation</span>
              </button>
              <button
                id="preset-logitech-g29"
                type="button"
                onClick={() => applyPreset('Logitech G29 / G920', createLogitechG29Profile())}
                className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                  wheelProfile.profileName.includes('Logitech')
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                }`}
              >
                Logitech G29 / G920
                <span className="block text-[10px] text-slate-400">Pedales +1 → −1 + Embrague</span>
              </button>
              <button
                id="preset-thrustmaster"
                type="button"
                onClick={() => applyPreset('Thrustmaster T150 / T300', createThrustmasterProfile())}
                className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                  wheelProfile.profileName.includes('Thrustmaster')
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                }`}
              >
                Thrustmaster T150 / T300
                <span className="block text-[10px] text-slate-400">Pedales invertidos 3 ejes</span>
              </button>
            </div>
          </div>

          {/* Asistente guiado de 4 pasos */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                <Sliders className="h-3.5 w-3.5 text-amber-400" />
                Asistente Guiado de 4 Pasos (Paso {stepIndex}/4)
              </p>
              <button
                id="wizard-reset-btn"
                type="button"
                onClick={handleResetWizard}
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] text-slate-300 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Reiniciar Asistente
              </button>
            </div>

            <div className="mb-3 grid grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className={`h-1.5 rounded-full ${
                    wizardState.step === 'completed' || n <= stepIndex
                      ? 'bg-emerald-400'
                      : 'bg-slate-800'
                  }`}
                />
              ))}
            </div>

            <p className="mb-3 text-xs text-sky-200">{wizardState.message}</p>

            {/* Opciones de banco de señal de prueba para validación sin hardware USB */}
            <div className="mb-3 flex flex-wrap gap-3 text-[11px] text-slate-300">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  id="calibrator-sim-invert"
                  type="checkbox"
                  checked={simInvertSteer}
                  onChange={(e) => setSimInvertSteer(e.target.checked)}
                  className="accent-amber-400"
                />
                Simular eje dirección invertido
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  id="calibrator-sim-combined"
                  type="checkbox"
                  checked={simCombinedPedals}
                  onChange={(e) => setSimCombinedPedals(e.target.checked)}
                  className="accent-amber-400"
                />
                Simular pedales combinados
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              {wizardState.step === 'neutral' && (
                <button
                  id="wizard-step-1-btn"
                  type="button"
                  onClick={handleStep1Neutral}
                  className="rounded-lg border border-sky-500/60 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
                >
                  1. Capturar Reposo Neutral
                </button>
              )}
              {wizardState.step === 'steering_right' && (
                <button
                  id="wizard-step-2-btn"
                  type="button"
                  onClick={handleStep2SteerRight}
                  className="rounded-lg border border-sky-500/60 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
                >
                  2. Capturar Giro Derecha
                </button>
              )}
              {wizardState.step === 'pedals_throttle_brake' && (
                <button
                  id="wizard-step-3-btn"
                  type="button"
                  onClick={handleStep3Pedals}
                  className="rounded-lg border border-sky-500/60 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
                >
                  3. Capturar Acelerador y Freno
                </button>
              )}
              {wizardState.step === 'clutch_and_verify' && (
                <>
                  <button
                    id="wizard-step-4-clutch-btn"
                    type="button"
                    onClick={() => handleStep4Finish(true)}
                    className="rounded-lg border border-emerald-500/60 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
                  >
                    4. Guardar con Embrague
                  </button>
                  <button
                    id="wizard-step-4-noclutch-btn"
                    type="button"
                    onClick={() => handleStep4Finish(false)}
                    className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Guardar sin Embrague
                  </button>
                </>
              )}
              {wizardState.step === 'completed' && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Asistente completado
                </span>
              )}
            </div>
          </div>

          {statusBanner && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              {statusBanner}
            </div>
          )}

          {/* Zonas muertas y monitor de salida normalizada */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 text-xs">
              <label className="block space-y-1">
                <div className="flex justify-between tabular-nums">
                  <span className="text-slate-300">Zona muerta dirección</span>
                  <span className="text-sky-300">{wheelProfile.steerDeadzone.toFixed(2)}</span>
                </div>
                <input
                  id="steer-deadzone-slider"
                  type="range"
                  min={0}
                  max={0.25}
                  step={0.01}
                  value={wheelProfile.steerDeadzone}
                  onChange={(e) =>
                    setWheelProfile({
                      ...wheelProfile,
                      steerDeadzone: Number(e.target.value),
                    })
                  }
                  className="w-full accent-sky-400"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between tabular-nums">
                  <span className="text-slate-300">Zona muerta pedales</span>
                  <span className="text-amber-300">{wheelProfile.pedalDeadzone.toFixed(2)}</span>
                </div>
                <input
                  id="pedal-deadzone-slider"
                  type="range"
                  min={0}
                  max={0.25}
                  step={0.01}
                  value={wheelProfile.pedalDeadzone}
                  onChange={(e) =>
                    setWheelProfile({
                      ...wheelProfile,
                      pedalDeadzone: Number(e.target.value),
                    })
                  }
                  className="w-full accent-amber-400"
                />
              </label>

              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px] text-slate-400">
                <span>Dirección: <strong className="text-slate-200">{wheelProfile.steerInverted ? 'Invertida' : 'Directa'}</strong></span>
                <span>Pedales: <strong className="text-slate-200">{wheelProfile.combinedPedals ? 'Combinados' : 'Separados'}</strong></span>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 text-xs tabular-nums">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Salida Normalizada en Vivo
              </p>
              <div>
                <div className="flex justify-between">
                  <span className="text-slate-300">Dirección</span>
                  <span className="text-sky-300">{calibrated.steer.toFixed(2)}</span>
                </div>
                <div className="relative mt-0.5 h-2 rounded bg-slate-800">
                  <div
                    className="absolute top-0 h-2 w-2 -translate-x-1/2 rounded-full bg-sky-400"
                    style={{ left: `${(calibrated.steer * 0.5 + 0.5) * 100}%` }}
                  />
                </div>
              </div>
              {[
                { label: 'Acelerador', value: calibrated.throttle, color: 'bg-emerald-400' },
                { label: 'Freno', value: calibrated.brake, color: 'bg-rose-500' },
                { label: 'Embrague', value: calibrated.clutchPedal, color: 'bg-amber-400' },
              ].map((bar) => (
                <div key={bar.label}>
                  <div className="flex justify-between">
                    <span className="text-slate-300">{bar.label}</span>
                    <span className="text-slate-200">{Math.round(bar.value * 100)} %</span>
                  </div>
                  <div className="mt-0.5 h-2 overflow-hidden rounded bg-slate-800">
                    <div
                      className={`h-full rounded ${bar.color}`}
                      style={{ width: `${Math.round(bar.value * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
