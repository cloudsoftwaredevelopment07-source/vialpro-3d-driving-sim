import { useMemo } from 'react';
import { Compass } from 'lucide-react';
import { MISSIONS_BY_ID } from '../../data/missions';
import { createDefaultRoadGraph } from '../../core/traffic/RoadGraph';
import { liveSimState } from '../../core/sim/liveSimState';
import { useVialStore } from '../../store/useVialStore';

export interface MinimapPoint {
  readonly x: number;
  readonly y: number;
  readonly clamped: boolean;
}

/**
 * Proyecta coordenadas del mundo (X, Z) al plano 2D del minimapa centrado en el vehículo ego.
 * Mundo +X -> derecha (+x SVG); Mundo +Z -> abajo (+y SVG).
 */
export function projectWorldToMinimap(
  wx: number,
  wz: number,
  egoX: number,
  egoZ: number,
  rangeM = 85,
  sizePx = 128
): MinimapPoint {
  const half = sizePx / 2;
  const safeRange = Math.max(10, rangeM);
  const scale = half / safeRange;
  const rawX = half + (wx - egoX) * scale;
  const rawY = half + (wz - egoZ) * scale;
  const margin = 5;
  const clampedX = Math.max(margin, Math.min(sizePx - margin, rawX));
  const clampedY = Math.max(margin, Math.min(sizePx - margin, rawY));
  return {
    x: Number(clampedX.toFixed(2)),
    y: Number(clampedY.toFixed(2)),
    clamped: clampedX !== rawX || clampedY !== rawY,
  };
}

const ZONE_LABELS: Record<'closed_track' | 'urban' | 'highway', string> = {
  closed_track: 'Pista',
  urban: 'Urbana',
  highway: 'Autopista',
};

export function TacticalMinimap() {
  const activeMissionId = useVialStore((s) => s.activeMissionId);
  const officialExamMode = useVialStore((s) => s.officialExamMode);
  const hud = useVialStore((s) => s.hud);
  const mission = MISSIONS_BY_ID[activeMissionId];
  const graph = useMemo(() => createDefaultRoadGraph(), []);

  const size = 128;
  const rangeM = mission?.zone === 'highway' ? 115 : 80;
  const egoX = hud.x;
  const egoZ = hud.z;

  const lanes = useMemo(() => Object.values(graph.lanes), [graph]);
  const roundaboutPt = projectWorldToMinimap(110, 0, egoX, egoZ, rangeM, size);
  const rbRadiusPx = (14 / rangeM) * (size / 2);

  const targetPt = mission
    ? projectWorldToMinimap(mission.targetX, mission.targetZ, egoX, egoZ, rangeM, size)
    : null;

  // En Three.js rotation.y = yawRad envía +X hacia (cos, -sin). En SVG +Y es abajo (+Z).
  const egoHeadingDeg = (-hud.yawDeg) % 360;

  return (
    <div
      data-testid="tactical-minimap"
      className="pointer-events-none absolute right-3 top-3 z-10 w-[138px] rounded-lg border border-slate-700/80 bg-slate-950/88 p-1.5 backdrop-blur xl:w-[150px]"
    >
      <div className="mb-1 flex items-center justify-between px-0.5 text-[10px] font-medium text-slate-300">
        <span className="inline-flex items-center gap-1">
          <Compass className="h-3 w-3 text-sky-400" />
          {mission ? ZONE_LABELS[mission.zone] : 'Mapa'}
        </span>
        <span className="text-slate-400">N ↑</span>
      </div>

      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="block h-[124px] w-full rounded border border-slate-800 bg-slate-900/95 xl:h-[136px]"
        role="img"
        aria-label="Minimapa táctico 2D"
      >
        {/* Red vial */}
        {lanes.map((lane) => {
          const from = graph.nodes[lane.fromNodeId];
          const to = graph.nodes[lane.toNodeId];
          if (!from || !to) return null;
          const p1 = projectWorldToMinimap(from.x, from.z, egoX, egoZ, rangeM, size);
          const p2 = projectWorldToMinimap(to.x, to.z, egoX, egoZ, rangeM, size);
          return (
            <line
              key={lane.id}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke="#334155"
              strokeWidth={lane.zone === 'highway' ? 4 : 3.2}
              strokeLinecap="round"
            />
          );
        })}

        {/* Anillo de glorieta */}
        <circle
          cx={roundaboutPt.x}
          cy={roundaboutPt.y}
          r={rbRadiusPx}
          fill="none"
          stroke="#475569"
          strokeWidth={3}
        />

        {/* Semáforos en vivo */}
        {liveSimState.signals.map((sig) => {
          const pt = projectWorldToMinimap(sig.x, sig.z, egoX, egoZ, rangeM, size);
          const color =
            sig.phase === 'green'
              ? '#22c55e'
              : sig.phase === 'yellow'
                ? '#f59e0b'
                : '#ef4444';
          return (
            <circle
              key={sig.id}
              cx={pt.x}
              cy={pt.y}
              r={3}
              fill={color}
              stroke="#020617"
              strokeWidth={0.8}
            />
          );
        })}

        {/* Peatones reactivos */}
        {liveSimState.pedestrians.map((ped) => {
          if (ped.state === 'cleared') return null;
          const pt = projectWorldToMinimap(ped.x, ped.z, egoX, egoZ, rangeM, size);
          return <circle key={ped.id} cx={pt.x} cy={pt.y} r={2} fill="#fbbf24" />;
        })}

        {/* Tráfico IA */}
        {liveSimState.trafficVehicles.map((ai) => {
          const pt = projectWorldToMinimap(ai.x, ai.z, egoX, egoZ, rangeM, size);
          if (pt.clamped) return null;
          return (
            <rect
              key={ai.id}
              x={pt.x - 2.1}
              y={pt.y - 2.1}
              width={4.2}
              height={4.2}
              rx={0.8}
              fill={ai.colorHex}
            />
          );
        })}

        {/* Línea y objetivo de misión (oculta en examen oficial sin ayudas) */}
        {!officialExamMode && targetPt && (
          <>
            <line
              x1={size / 2}
              y1={size / 2}
              x2={targetPt.x}
              y2={targetPt.y}
              stroke="#34d399"
              strokeWidth={1}
              strokeDasharray="3 2"
              opacity={0.75}
            />
            <circle
              cx={targetPt.x}
              cy={targetPt.y}
              r={4.2}
              fill="none"
              stroke="#34d399"
              strokeWidth={1.6}
            />
          </>
        )}

        {/* Vehículo ego centrado */}
        <g transform={`translate(${size / 2}, ${size / 2}) rotate(${egoHeadingDeg})`}>
          <polygon points="6,0 -4.2,-3.6 -2.4,0 -4.2,3.6" fill="#38bdf8" stroke="#020617" strokeWidth={0.7} />
        </g>
      </svg>
    </div>
  );
}
