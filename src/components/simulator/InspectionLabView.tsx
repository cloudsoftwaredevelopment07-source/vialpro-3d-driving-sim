import React, { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import {
  HIDDEN_FAULT_COUNT,
  evaluateInspectionSubmission,
  generateInspectionScenario,
  type EnrichedInspectionItem,
} from '../../data/inspections';
import {
  BOOTSTRAP_VEHICLE_LIST,
  BOOTSTRAP_VEHICLE_PROFILES,
} from '../../core/sim/liveSimState';
import { useVialStore } from '../../store/useVialStore';
import { detectWebGLSupport } from '../../utils/webglSupport';
import type { VehicleId } from '../../types';

class InspectionErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

function InspectionVehicle3D({
  vehicleId,
  items,
  selectedId,
  decisions,
  onSelect,
}: {
  vehicleId: VehicleId;
  items: readonly EnrichedInspectionItem[];
  selectedId: string;
  decisions: Record<string, 'ok' | 'fault'>;
  onSelect: (id: string) => void;
}) {
  const profile = BOOTSTRAP_VEHICLE_PROFILES[vehicleId];
  const isMoto = profile.category === 'motorcycle';
  const isPickup = profile.category === 'pickup';

  return (
    <Canvas
      dpr={[0.85, 1.35]}
      camera={{ position: [4.2, 2.4, 4.4], fov: 42 }}
      gl={{ antialias: true }}
    >
      <color attach="background" args={['#020617']} />
      <ambientLight intensity={0.65} />
      <directionalLight position={[5, 8, 5]} intensity={1.6} color="#f8fafc" />
      <Environment frames={1} resolution={256}>
        <Lightformer form="rect" intensity={1.8} color="#e0f2fe" scale={[12, 12, 1]} position={[0, 6, 0]} rotation={[Math.PI / 2, 0, 0]} />
        <Lightformer form="ring" intensity={1.0} color="#38bdf8" scale={[8, 8, 1]} position={[5, 3, 5]} />
      </Environment>
      <OrbitControls makeDefault enableDamping maxPolarAngle={Math.PI * 0.48} minDistance={2.2} maxDistance={10} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[4.4, 36]} />
        <meshStandardMaterial color="#0f172a" roughness={0.9} />
      </mesh>
      <gridHelper args={[10, 10, '#334155', '#1e293b']} position={[0, 0.01, 0]} />

      {/* Silueta 3D paramétrica del vehículo */}
      {isMoto ? (
        <group>
          <mesh position={[0, 0.56, 0]}>
            <boxGeometry args={[0.92, 0.36, 0.28]} />
            <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[0.1, 0.84, 0]}>
            <boxGeometry args={[0.64, 0.22, 0.34]} />
            <meshStandardMaterial color={profile.accentHex} metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[-0.68, 0.31, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.31, 0.31, 0.15, 20]} />
            <meshStandardMaterial color="#111827" roughness={0.85} />
          </mesh>
          <mesh position={[0.68, 0.31, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.31, 0.31, 0.11, 20]} />
            <meshStandardMaterial color="#111827" roughness={0.85} />
          </mesh>
        </group>
      ) : (
        <group>
          <mesh position={[0, 0.62, 0]}>
            <boxGeometry args={[profile.lengthM * 0.88, profile.heightM * 0.34, profile.widthM * 0.94]} />
            <meshStandardMaterial color={profile.accentHex} metalness={0.48} roughness={0.32} />
          </mesh>
          <mesh position={[isPickup ? 0.42 : -0.1, 1.12, 0]}>
            <boxGeometry args={[isPickup ? profile.lengthM * 0.42 : profile.lengthM * 0.54, profile.heightM * 0.34, profile.widthM * 0.82]} />
            <meshStandardMaterial color="#1e293b" metalness={0.3} roughness={0.18} />
          </mesh>
        </group>
      )}

      {/* Puntos interactivos 3D de inspección */}
      {items.map((item) => {
        const decision = decisions[item.id];
        const isSelected = item.id === selectedId;
        const color =
          decision === 'ok'
            ? '#34d399'
            : decision === 'fault'
              ? '#f43f5e'
              : isSelected
                ? '#38bdf8'
                : '#fbbf24';
        return (
          <mesh
            key={item.id}
            position={[item.anchorLocalPos[0], item.anchorLocalPos[1], item.anchorLocalPos[2]]}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(item.id);
            }}
          >
            <sphereGeometry args={[isSelected ? 0.17 : 0.12, 14, 14]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={isSelected ? 1.4 : 0.7} />
          </mesh>
        );
      })}
    </Canvas>
  );
}

export function InspectionLabView() {
  const completedInspectionVehicles = useVialStore((s) => s.completedInspectionVehicles);
  const recordInspectionPassed = useVialStore((s) => s.recordInspectionPassed);

  const [vehicleId, setVehicleId] = useState<VehicleId>('pickup-hilux');
  const [scenarioSeed, setScenarioSeed] = useState<number>(202606);
  const profile = BOOTSTRAP_VEHICLE_PROFILES[vehicleId];

  const scenario = useMemo(
    () => generateInspectionScenario(profile.category, scenarioSeed),
    [profile.category, scenarioSeed]
  );

  const [selectedItemId, setSelectedItemId] = useState<string>(scenario.items[0]?.id ?? '');
  const [decisions, setDecisions] = useState<Record<string, 'ok' | 'fault'>>({});
  const [submitted, setSubmitted] = useState(false);

  const webglAvailable = useMemo(() => detectWebGLSupport(), []);
  const activeItem =
    scenario.items.find((it) => it.id === selectedItemId) ?? scenario.items[0]!;
  const faultSet = useMemo(() => new Set(scenario.hiddenFaultIds), [scenario.hiddenFaultIds]);
  const isSelectedFault = faultSet.has(activeItem.id);

  const evaluation = useMemo(
    () => evaluateInspectionSubmission(scenario.items, scenario.hiddenFaultIds, decisions),
    [scenario, decisions]
  );

  const switchVehicle = (nextId: VehicleId) => {
    const nextCat = BOOTSTRAP_VEHICLE_PROFILES[nextId].category;
    const nextScenario = generateInspectionScenario(nextCat, scenarioSeed);
    setVehicleId(nextId);
    setDecisions({});
    setSubmitted(false);
    setSelectedItemId(nextScenario.items[0]?.id ?? '');
  };

  const resetScenario = () => {
    const nextSeed = scenarioSeed + 17;
    const nextScenario = generateInspectionScenario(profile.category, nextSeed);
    setScenarioSeed(nextSeed);
    setDecisions({});
    setSubmitted(false);
    setSelectedItemId(nextScenario.items[0]?.id ?? '');
  };

  const markDecision = (status: 'ok' | 'fault') => {
    setDecisions((prev) => ({ ...prev, [activeItem.id]: status }));
  };

  const handleValidate = () => {
    setSubmitted(true);
    if (evaluation.perfectDiagnosis || evaluation.scorePct >= 80) {
      recordInspectionPassed(vehicleId);
    }
  };

  const markedFaultCount = Object.values(decisions).filter((d) => d === 'fault').length;
  const blueprintFallback = (
    <div
      data-testid="inspection-blueprint-fallback"
      className="flex h-full min-h-[270px] flex-col items-center justify-center rounded-lg border border-slate-800 bg-slate-950 p-3"
    >
      <p className="mb-2 text-[11px] font-medium text-slate-400">
        Plano Técnico Interactivo 2D ({profile.category === 'motorcycle' ? 'T-CLOCS Moto' : 'Vista Superior 360°'})
      </p>
      <svg viewBox="0 0 360 180" className="h-[220px] w-full" role="img" aria-label="Plano técnico de inspección">
        <rect
          x={profile.category === 'motorcycle' ? 110 : 75}
          y={profile.category === 'motorcycle' ? 66 : 42}
          width={profile.category === 'motorcycle' ? 140 : 210}
          height={profile.category === 'motorcycle' ? 48 : 96}
          rx={profile.category === 'motorcycle' ? 18 : 16}
          fill="#0f172a"
          stroke="#334155"
          strokeWidth="2"
        />
        {scenario.items.map((item) => {
          const cx = 180 + item.anchorLocalPos[0] * (profile.category === 'motorcycle' ? 105 : 46);
          const cy = 90 + item.anchorLocalPos[2] * (profile.category === 'motorcycle' ? 110 : 48);
          const d = decisions[item.id];
          const fill =
            d === 'ok'
              ? '#34d399'
              : d === 'fault'
                ? '#f43f5e'
                : item.id === activeItem.id
                  ? '#38bdf8'
                  : '#fbbf24';
          return (
            <g
              key={item.id}
              onClick={() => setSelectedItemId(item.id)}
              className="cursor-pointer"
            >
              <circle cx={cx} cy={cy} r={item.id === activeItem.id ? 12 : 9.5} fill={fill} opacity="0.92" />
              <text x={cx} y={cy + 3.5} textAnchor="middle" fontSize="8" fontWeight="bold" fill="#020617">
                {item.code}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );

  return (
    <div data-testid="inspection-lab-view" className="space-y-3">
      {/* Cabecera y selector de vehículo */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-3">
        <div>
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-slate-100">
            <Wrench className="h-4 w-4 text-amber-400" />
            Inspección Pre-Operacional ({profile.category === 'motorcycle' ? 'MSF T-CLOCS' : '360° + Fluidos'})
          </h2>
          <p className="text-xs text-slate-400">
            Detecta las <strong className="text-amber-300">{HIDDEN_FAULT_COUNT} fallas ocultas</strong>{' '}
            inspeccionando cada punto antes de iniciar la ruta.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {BOOTSTRAP_VEHICLE_LIST.map((v) => {
            const passed = completedInspectionVehicles.includes(v.id);
            return (
              <button
                key={v.id}
                id={`insp-vehicle-${v.id}`}
                type="button"
                onClick={() => switchVehicle(v.id)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                  vehicleId === v.id
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                }`}
              >
                {passed && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                {v.category === 'motorcycle' ? 'CB300R' : v.id === 'sedan-corolla' ? 'Corolla' : v.id === 'suv-rav4' ? 'RAV4' : v.id === 'pickup-hilux' ? 'Hilux' : 'Colorado'}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Visor 3D / Plano Técnico + Ficha del punto */}
        <div className="flex flex-col gap-3 lg:col-span-7">
          <div className="h-[290px] w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
            {webglAvailable ? (
              <InspectionErrorBoundary fallback={blueprintFallback}>
                <InspectionVehicle3D
                  vehicleId={vehicleId}
                  items={scenario.items}
                  selectedId={activeItem.id}
                  decisions={decisions}
                  onSelect={setSelectedItemId}
                />
              </InspectionErrorBoundary>
            ) : (
              blueprintFallback
            )}
          </div>

          {/* Ficha del punto activo */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="mr-2 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                  {activeItem.code} · {activeItem.group}
                </span>
                <span className="text-sm font-semibold text-slate-100">{activeItem.label}</span>
              </div>
              <span className="text-xs text-slate-400">
                Estado:{' '}
                <strong
                  className={
                    decisions[activeItem.id] === 'ok'
                      ? 'text-emerald-400'
                      : decisions[activeItem.id] === 'fault'
                        ? 'text-rose-400'
                        : 'text-amber-300'
                  }
                >
                  {decisions[activeItem.id] === 'ok'
                    ? 'Conforme'
                    : decisions[activeItem.id] === 'fault'
                      ? 'Falla reportada'
                      : 'Pendiente'}
                </strong>
              </span>
            </div>

            <p className="mt-1.5 text-xs text-slate-400">{activeItem.description}</p>

            <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Lectura observada en el vehículo
              </p>
              <p className="mt-1 font-medium text-slate-100" data-testid="inspection-reading">
                {isSelectedFault ? activeItem.faultReading : activeItem.nominalReading}
              </p>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                id="mark-item-ok"
                type="button"
                onClick={() => markDecision('ok')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Conforme (OK)
              </button>
              <button
                id="mark-item-fault"
                type="button"
                onClick={() => markDecision('fault')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/25"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Reportar Falla
              </button>
            </div>
          </div>
        </div>

        {/* Lista de verificación y dictamen */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-5">
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="font-semibold text-slate-100">
              Inspeccionados: {evaluation.inspectedCount} / {evaluation.totalCount}
            </span>
            <span className="text-amber-300">
              Fallas marcadas: {markedFaultCount} / {HIDDEN_FAULT_COUNT}
            </span>
          </div>

          <div className="max-h-[290px] space-y-1.5 overflow-y-auto pr-1">
            {scenario.items.map((item) => {
              const d = decisions[item.id];
              const isSelected = item.id === activeItem.id;
              return (
                <button
                  key={item.id}
                  id={`insp-item-${item.id}`}
                  type="button"
                  onClick={() => setSelectedItemId(item.id)}
                  className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                    isSelected
                      ? 'border-sky-500/60 bg-sky-500/10 text-slate-100'
                      : 'border-slate-800 bg-slate-950/80 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span className="truncate">
                    <span className="mr-1.5 font-semibold text-slate-400">{item.code}</span>
                    {item.label}
                  </span>
                  <span
                    className={`ml-2 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      d === 'ok'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : d === 'fault'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {d === 'ok' ? 'OK' : d === 'fault' ? 'FALLA' : '—'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              id="validate-inspection-btn"
              type="button"
              onClick={handleValidate}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Validar Acta Pre-Operacional
            </button>
            <button
              id="new-inspection-seed"
              type="button"
              onClick={resetScenario}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-300 hover:text-slate-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Nuevo Escenario
            </button>
          </div>

          {submitted && (
            <div
              data-testid="inspection-result-card"
              className={`rounded-lg border p-3 text-xs ${
                evaluation.perfectDiagnosis || evaluation.scorePct >= 80
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              }`}
            >
              <p className="inline-flex items-center gap-1.5 font-semibold">
                {evaluation.perfectDiagnosis || evaluation.scorePct >= 80 ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <ShieldAlert className="h-4 w-4" />
                )}
                Precisión: {evaluation.scorePct} % · Fallas detectadas: {evaluation.truePositives}/
                {HIDDEN_FAULT_COUNT}
              </p>
              <p className="mt-1 text-[11px] text-slate-300">
                Omitidas (FN): {evaluation.falseNegatives} · Falsos positivos (FP):{' '}
                {evaluation.falsePositives}.
                {evaluation.perfectDiagnosis
                  ? ' Diagnóstico impecable.'
                  : ' Revisa las lecturas técnicas marcadas antes de salir.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
