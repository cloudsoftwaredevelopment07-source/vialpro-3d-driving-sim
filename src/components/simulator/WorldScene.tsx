import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getLightingPreset } from '../../core/graphics/CameraMath';
import { createProceduralPbrSet } from '../../core/graphics/ProceduralPBR';
import {
  buildWorldLayout,
  type InstanceTransform,
} from '../../core/graphics/SceneLayout';
import { liveSimState } from '../../core/sim/liveSimState';
import { createDefaultRoadGraph, evaluateTrafficSignals } from '../../core/traffic/RoadGraph';
import { useVialStore } from '../../store/useVialStore';

function applyTransforms(
  mesh: THREE.InstancedMesh | null,
  items: readonly InstanceTransform[],
  dummy: THREE.Object3D,
  yOffset = 0
): void {
  if (!mesh) return;
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i]!;
    dummy.position.set(it.x, it.y + yOffset, it.z);
    dummy.rotation.set(0, it.rotY, 0);
    dummy.scale.set(it.sx, it.sy, it.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

export function WorldScene() {
  const timeOfDay = useVialStore((s) => s.timeOfDay);
  const weather = useVialStore((s) => s.weather);
  const lighting = useMemo(() => getLightingPreset(timeOfDay, weather), [timeOfDay, weather]);

  const layout = useMemo(() => buildWorldLayout(), []);
  const roadGraph = useMemo(() => createDefaultRoadGraph(), []);
  const allMarkings = useMemo(
    () => [...layout.laneDashes, ...layout.solidLines, ...layout.parkingLines],
    [layout]
  );

  // Texturas PBR procedurales creadas una sola vez y liberadas al desmontar
  const pbr = useMemo(
    () => ({
      asphaltDry: createProceduralPbrSet('asphalt_dry', {
        size: 128,
        seed: 101,
        repeatX: 6,
        repeatY: 6,
      }),
      asphaltWet: createProceduralPbrSet('asphalt_wet', {
        size: 128,
        seed: 102,
        repeatX: 6,
        repeatY: 6,
      }),
      gravel: createProceduralPbrSet('gravel', {
        size: 128,
        seed: 103,
        repeatX: 4,
        repeatY: 4,
      }),
      building: createProceduralPbrSet('building_facade', {
        size: 128,
        seed: 104,
        repeatX: 2,
        repeatY: 3,
      }),
      foliage: createProceduralPbrSet('foliage', {
        size: 128,
        seed: 105,
        repeatX: 2,
        repeatY: 2,
      }),
    }),
    []
  );

  useEffect(() => {
    return () => {
      pbr.asphaltDry.dispose();
      pbr.asphaltWet.dispose();
      pbr.gravel.dispose();
      pbr.building.dispose();
      pbr.foliage.dispose();
    };
  }, [pbr]);

  const geometries = useMemo(
    () => ({
      unitBox: new THREE.BoxGeometry(1, 1, 1),
      cone: new THREE.ConeGeometry(0.18, 0.5, 8),
      jalon: new THREE.CylinderGeometry(0.035, 0.045, 1.5, 8),
      tlPole: new THREE.CylinderGeometry(0.08, 0.11, 4.8, 8),
      tlHead: new THREE.BoxGeometry(0.46, 1.05, 0.34),
      slPole: new THREE.CylinderGeometry(0.07, 0.1, 7.0, 8),
      slLamp: new THREE.BoxGeometry(0.65, 0.18, 0.32),
      trunk: new THREE.CylinderGeometry(0.22, 0.32, 2.2, 8),
      crown: new THREE.DodecahedronGeometry(1.75, 0),
    }),
    []
  );

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [geometries]);

  const asphaltRef = useRef<THREE.InstancedMesh>(null);
  const markingsRef = useRef<THREE.InstancedMesh>(null);
  const zebraRef = useRef<THREE.InstancedMesh>(null);
  const conesRef = useRef<THREE.InstancedMesh>(null);
  const jalonesRef = useRef<THREE.InstancedMesh>(null);
  const tlPolesRef = useRef<THREE.InstancedMesh>(null);
  const tlHeadsRef = useRef<THREE.InstancedMesh>(null);
  const slPolesRef = useRef<THREE.InstancedMesh>(null);
  const slLampsRef = useRef<THREE.InstancedMesh>(null);
  const trunksRef = useRef<THREE.InstancedMesh>(null);
  const crownsRef = useRef<THREE.InstancedMesh>(null);
  const buildingsRef = useRef<THREE.InstancedMesh>(null);
  const guardrailsRef = useRef<THREE.InstancedMesh>(null);

  const lastSignalUpdateRef = useRef<number>(-1);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    applyTransforms(
      asphaltRef.current,
      layout.asphaltStrips.map((s) => ({ ...s, sy: 0.02 })),
      dummy
    );
    applyTransforms(
      markingsRef.current,
      allMarkings.map((m) => ({ ...m, sy: 0.014 })),
      dummy
    );
    applyTransforms(
      zebraRef.current,
      layout.zebraStripes.map((z) => ({ ...z, sy: 0.016 })),
      dummy
    );
    applyTransforms(conesRef.current, layout.cones, dummy);
    applyTransforms(jalonesRef.current, layout.jalones, dummy);
    applyTransforms(tlPolesRef.current, layout.trafficLightPoles, dummy);
    applyTransforms(tlHeadsRef.current, layout.trafficLightHeads, dummy);
    applyTransforms(slPolesRef.current, layout.streetlights, dummy);
    applyTransforms(slLampsRef.current, layout.streetlights, dummy, 3.45);
    applyTransforms(
      trunksRef.current,
      layout.trees.map((t) => ({ ...t, y: 1.1 * t.sy })),
      dummy
    );
    applyTransforms(
      crownsRef.current,
      layout.trees.map((t) => ({ ...t, y: 3.1 * t.sy })),
      dummy
    );
    applyTransforms(buildingsRef.current, layout.buildings, dummy);
    applyTransforms(
      guardrailsRef.current,
      layout.guardrails.map((g) => ({ ...g, sy: 0.35, sz: 0.25 })),
      dummy
    );

    // Inicializar instanceColor de semáforos antes del primer render
    const headsMesh = tlHeadsRef.current;
    if (headsMesh) {
      const states = evaluateTrafficSignals(roadGraph.signals, 0);
      for (let i = 0; i < layout.trafficLightHeads.length; i += 1) {
        const head = layout.trafficLightHeads[i]!;
        const st = states.find((s) => s.id === head.signalId);
        const hex =
          st?.phase === 'green'
            ? '#22c55e'
            : st?.phase === 'yellow'
              ? '#f59e0b'
              : '#ef4444';
        tmpColor.set(hex);
        headsMesh.setColorAt(i, tmpColor);
      }
      if (headsMesh.instanceColor) {
        headsMesh.instanceColor.needsUpdate = true;
      }
    }
  }, [allMarkings, layout, roadGraph, tmpColor]);

  useFrame(() => {
    const t = liveSimState.previewTimeS;
    if (lastSignalUpdateRef.current >= 0 && t - lastSignalUpdateRef.current < 0.25) {
      return;
    }
    lastSignalUpdateRef.current = t;
    const headsMesh = tlHeadsRef.current;
    if (!headsMesh) return;
    const states = evaluateTrafficSignals(roadGraph.signals, t);
    for (let i = 0; i < layout.trafficLightHeads.length; i += 1) {
      const head = layout.trafficLightHeads[i]!;
      const st = states.find((s) => s.id === head.signalId);
      const hex =
        st?.phase === 'green'
          ? '#22c55e'
          : st?.phase === 'yellow'
            ? '#f59e0b'
            : '#ef4444';
      tmpColor.set(hex);
      headsMesh.setColorAt(i, tmpColor);
    }
    if (headsMesh.instanceColor) {
      headsMesh.instanceColor.needsUpdate = true;
    }
  });

  const activeAsphalt =
    lighting.asphaltPreset === 'asphalt_wet' ? pbr.asphaltWet : pbr.asphaltDry;
  const rampSlopeRad = Math.atan(layout.ramp.gradient);

  return (
    <group name="world-scene">
      {/* Plano base de terreno */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[520, 520]} />
        <meshStandardMaterial color="#14221d" roughness={0.96} metalness={0.02} />
      </mesh>

      {/* Calzadas de asfalto instanciadas (Pista Cerrada, Urbana, Autopista 2x2) */}
      <instancedMesh
        ref={asphaltRef}
        args={[geometries.unitBox, undefined, layout.asphaltStrips.length]}
        receiveShadow
      >
        <meshStandardMaterial
          map={activeAsphalt.albedoMap}
          normalMap={activeAsphalt.normalMap}
          roughnessMap={activeAsphalt.roughnessMap}
          roughness={lighting.asphaltPreset === 'asphalt_wet' ? 0.48 : 0.92}
          metalness={lighting.asphaltPreset === 'asphalt_wet' ? 0.16 : 0.04}
        />
      </instancedMesh>

      {/* Líneas discontinuas, continuas y cajones de estacionamiento */}
      <instancedMesh
        ref={markingsRef}
        args={[geometries.unitBox, undefined, allMarkings.length]}
        receiveShadow
      >
        <meshStandardMaterial
          color="#e2e8f0"
          roughness={0.62}
          emissive="#94a3b8"
          emissiveIntensity={0.08}
        />
      </instancedMesh>

      {/* Pasos de cebra (3 cruces x 7 franjas) */}
      <instancedMesh
        ref={zebraRef}
        args={[geometries.unitBox, undefined, layout.zebraStripes.length]}
        receiveShadow
      >
        <meshStandardMaterial
          color="#f8fafc"
          roughness={0.55}
          emissive="#cbd5e1"
          emissiveIntensity={0.1}
        />
      </instancedMesh>

      {/* Rotonda (anillo + isleta central) */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[layout.roundabout.cx, 0.014, layout.roundabout.cz]}
        receiveShadow
      >
        <ringGeometry args={[layout.roundabout.innerR, layout.roundabout.outerR, 40]} />
        <meshStandardMaterial
          map={activeAsphalt.albedoMap}
          normalMap={activeAsphalt.normalMap}
          roughnessMap={activeAsphalt.roughnessMap}
          roughness={lighting.asphaltPreset === 'asphalt_wet' ? 0.48 : 0.9}
        />
      </mesh>
      <mesh
        position={[layout.roundabout.cx, 0.18, layout.roundabout.cz]}
        receiveShadow
      >
        <cylinderGeometry args={[layout.roundabout.innerR - 0.15, layout.roundabout.innerR, 0.36, 32]} />
        <meshStandardMaterial color="#1f3b2c" roughness={0.92} />
      </mesh>

      {/* Rampa de pendiente 12 % */}
      <mesh
        position={[layout.ramp.x, layout.ramp.riseM * 0.5, layout.ramp.z]}
        rotation={[0, 0, rampSlopeRad]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[layout.ramp.lengthM, 0.28, layout.ramp.widthM]} />
        <meshStandardMaterial color="#475569" roughness={0.85} metalness={0.12} />
      </mesh>

      {/* Zona de grava (mu = 0.35) */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[layout.gravelPad.x, 0.018, layout.gravelPad.z]}
        receiveShadow
      >
        <planeGeometry args={[layout.gravelPad.widthM, layout.gravelPad.depthM]} />
        <meshStandardMaterial
          map={pbr.gravel.albedoMap}
          normalMap={pbr.gravel.normalMap}
          roughnessMap={pbr.gravel.roughnessMap}
          roughness={0.96}
        />
      </mesh>

      {/* Zona mojada / baja adherencia */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[layout.wetPad.x, 0.02, layout.wetPad.z]}
        receiveShadow
      >
        <planeGeometry args={[layout.wetPad.widthM, layout.wetPad.depthM]} />
        <meshStandardMaterial
          map={pbr.asphaltWet.albedoMap}
          normalMap={pbr.asphaltWet.normalMap}
          roughnessMap={pbr.asphaltWet.roughnessMap}
          roughness={0.22}
          metalness={0.28}
        />
      </mesh>

      {/* Conos DGT A2 */}
      <instancedMesh
        ref={conesRef}
        args={[geometries.cone, undefined, layout.cones.length]}
        castShadow
      >
        <meshStandardMaterial color="#f97316" roughness={0.55} />
      </instancedMesh>

      {/* 5 Jalones de slalom en pista cerrada */}
      <instancedMesh
        ref={jalonesRef}
        args={[geometries.jalon, undefined, layout.jalones.length]}
        castShadow
      >
        <meshStandardMaterial
          color="#fbbf24"
          roughness={0.4}
          emissive="#f59e0b"
          emissiveIntensity={0.2}
        />
      </instancedMesh>

      {/* Postes y cabezales de semáforos sincronizados con RoadGraph */}
      <instancedMesh
        ref={tlPolesRef}
        args={[geometries.tlPole, undefined, layout.trafficLightPoles.length]}
        castShadow
      >
        <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.4} />
      </instancedMesh>
      <instancedMesh
        ref={tlHeadsRef}
        args={[geometries.tlHead, undefined, layout.trafficLightHeads.length]}
      >
        <meshStandardMaterial
          color="#ffffff"
          roughness={0.3}
          emissive="#1e293b"
          emissiveIntensity={0.4}
        />
      </instancedMesh>

      {/* Farolas urbanas y autopista */}
      <instancedMesh
        ref={slPolesRef}
        args={[geometries.slPole, undefined, layout.streetlights.length]}
      >
        <meshStandardMaterial color="#475569" metalness={0.65} roughness={0.38} />
      </instancedMesh>
      <instancedMesh
        ref={slLampsRef}
        args={[geometries.slLamp, undefined, layout.streetlights.length]}
      >
        <meshStandardMaterial
          color="#f8fafc"
          emissive="#fef08a"
          emissiveIntensity={lighting.streetlightEmissive}
        />
      </instancedMesh>

      {/* Árboles (troncos y copas) */}
      <instancedMesh
        ref={trunksRef}
        args={[geometries.trunk, undefined, layout.trees.length]}
        castShadow
      >
        <meshStandardMaterial color="#5c4033" roughness={0.94} />
      </instancedMesh>
      <instancedMesh
        ref={crownsRef}
        args={[geometries.crown, undefined, layout.trees.length]}
        castShadow
      >
        <meshStandardMaterial
          map={pbr.foliage.albedoMap}
          normalMap={pbr.foliage.normalMap}
          roughnessMap={pbr.foliage.roughnessMap}
          roughness={0.88}
        />
      </instancedMesh>

      {/* Edificios urbanos */}
      <instancedMesh
        ref={buildingsRef}
        args={[geometries.unitBox, undefined, layout.buildings.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          map={pbr.building.albedoMap}
          normalMap={pbr.building.normalMap}
          roughnessMap={pbr.building.roughnessMap}
          roughness={0.78}
          metalness={0.18}
        />
      </instancedMesh>

      {/* Guardarraíles de autopista */}
      <instancedMesh
        ref={guardrailsRef}
        args={[geometries.unitBox, undefined, layout.guardrails.length]}
      >
        <meshStandardMaterial color="#94a3b8" metalness={0.72} roughness={0.35} />
      </instancedMesh>
    </group>
  );
}
