import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { MISSIONS_BY_ID } from '../../data/missions';
import { queryWorldElevationAt } from '../../core/physics/SurfaceMap';
import { liveSimState } from '../../core/sim/liveSimState';
import { useVialStore } from '../../store/useVialStore';

const MAX_TRAFFIC_VEHICLES = 16;
const MAX_PEDESTRIANS = 6;
const PED_COLORS = ['#f59e0b', '#38bdf8', '#fb7185', '#a78bfa', '#34d399', '#e2e8f0'] as const;

export function TrafficAgents3D() {
  const activeMissionId = useVialStore((s) => s.activeMissionId);
  const officialExamMode = useVialStore((s) => s.officialExamMode);
  const mission = MISSIONS_BY_ID[activeMissionId];

  const bodiesRef = useRef<THREE.InstancedMesh>(null);
  const cabinsRef = useRef<THREE.InstancedMesh>(null);
  const wheelsRef = useRef<THREE.InstancedMesh>(null);
  const brakeLightsRef = useRef<THREE.InstancedMesh>(null);
  const pedBodiesRef = useRef<THREE.InstancedMesh>(null);
  const pedHeadsRef = useRef<THREE.InstancedMesh>(null);
  const beaconRef = useRef<THREE.Mesh>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  const geometries = useMemo(
    () => ({
      unitBox: new THREE.BoxGeometry(1, 1, 1),
      wheel: new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12),
      lightBar: new THREE.BoxGeometry(0.08, 0.14, 1.35),
      pedBody: new THREE.CylinderGeometry(0.2, 0.22, 1.15, 10),
      pedHead: new THREE.SphereGeometry(0.16, 10, 8),
      beaconRing: new THREE.RingGeometry(2.1, 2.55, 32),
    }),
    []
  );

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [geometries]);

  useLayoutEffect(() => {
    // Inicializar instanceColor antes del primer render
    if (bodiesRef.current) {
      for (let i = 0; i < MAX_TRAFFIC_VEHICLES; i += 1) {
        tmpColor.set('#94a3b8');
        bodiesRef.current.setColorAt(i, tmpColor);
      }
      if (bodiesRef.current.instanceColor) {
        bodiesRef.current.instanceColor.needsUpdate = true;
      }
    }
    if (brakeLightsRef.current) {
      for (let i = 0; i < MAX_TRAFFIC_VEHICLES; i += 1) {
        tmpColor.set('#7f1d1d');
        brakeLightsRef.current.setColorAt(i, tmpColor);
      }
      if (brakeLightsRef.current.instanceColor) {
        brakeLightsRef.current.instanceColor.needsUpdate = true;
      }
    }
    if (pedBodiesRef.current) {
      for (let i = 0; i < MAX_PEDESTRIANS; i += 1) {
        tmpColor.set(PED_COLORS[i % PED_COLORS.length]!);
        pedBodiesRef.current.setColorAt(i, tmpColor);
      }
      if (pedBodiesRef.current.instanceColor) {
        pedBodiesRef.current.instanceColor.needsUpdate = true;
      }
    }
  }, [tmpColor]);

  useFrame(() => {
    const vehicles = liveSimState.trafficVehicles;
    const peds = liveSimState.pedestrians;
    const t = liveSimState.simTimeS;

    // 1. Vehículos IA instanciados (cuerpo, cabina, ruedas y luces de freno)
    const bodies = bodiesRef.current;
    const cabins = cabinsRef.current;
    const wheels = wheelsRef.current;
    const brakes = brakeLightsRef.current;
    if (bodies && cabins && wheels && brakes) {
      let bodyColorDirty = false;
      let brakeColorDirty = false;

      for (let i = 0; i < MAX_TRAFFIC_VEHICLES; i += 1) {
        const ai = vehicles[i];
        if (!ai) {
          dummy.position.set(0, -60, 0);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(0.001, 0.001, 0.001);
          dummy.updateMatrix();
          bodies.setMatrixAt(i, dummy.matrix);
          cabins.setMatrixAt(i, dummy.matrix);
          brakes.setMatrixAt(i, dummy.matrix);
          for (let w = 0; w < 4; w += 1) {
            wheels.setMatrixAt(i * 4 + w, dummy.matrix);
          }
          continue;
        }

        const yawThree = -ai.yawRad;
        const len = ai.lengthM || 4.4;
        const wid = ai.widthM || 1.82;
        const cosY = Math.cos(ai.yawRad);
        const sinY = Math.sin(ai.yawRad);
        // Derecha local (+Z) en convención física (cos ψ, sin ψ) es (-sin ψ, cos ψ)
        const rightX = -sinY;
        const rightZ = cosY;

        // Carrocería principal
        dummy.position.set(ai.x, 0.62, ai.z);
        dummy.rotation.set(0, yawThree, 0);
        dummy.scale.set(len, 0.64, wid);
        dummy.updateMatrix();
        bodies.setMatrixAt(i, dummy.matrix);
        tmpColor.set(ai.colorHex);
        bodies.setColorAt(i, tmpColor);
        bodyColorDirty = true;

        // Cabina
        dummy.position.set(ai.x - cosY * 0.2, 1.18, ai.z - sinY * 0.2);
        dummy.rotation.set(0, yawThree, 0);
        dummy.scale.set(len * 0.52, 0.56, wid * 0.84);
        dummy.updateMatrix();
        cabins.setMatrixAt(i, dummy.matrix);

        // Barra trasera de freno
        const braking = ai.accelerationMs2 < -1.0 || ai.isStoppedForSignal || ai.speedMs < 0.4;
        dummy.position.set(ai.x - cosY * (len * 0.505), 0.72, ai.z - sinY * (len * 0.505));
        dummy.rotation.set(0, yawThree, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        brakes.setMatrixAt(i, dummy.matrix);
        tmpColor.set(braking ? '#ff2e4c' : '#7f1d1d');
        brakes.setColorAt(i, tmpColor);
        brakeColorDirty = true;

        // 4 ruedas
        const wheelOffX = len * 0.31;
        const wheelOffZ = wid * 0.46;
        const wheelOffsets: readonly [number, number][] = [
          [wheelOffX, wheelOffZ],
          [wheelOffX, -wheelOffZ],
          [-wheelOffX, wheelOffZ],
          [-wheelOffX, -wheelOffZ],
        ];
        for (let w = 0; w < 4; w += 1) {
          const [ox, oz] = wheelOffsets[w]!;
          dummy.position.set(
            ai.x + cosY * ox + rightX * oz,
            0.32,
            ai.z + sinY * ox + rightZ * oz
          );
          dummy.rotation.set(Math.PI / 2, yawThree, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          wheels.setMatrixAt(i * 4 + w, dummy.matrix);
        }
      }

      bodies.instanceMatrix.needsUpdate = true;
      cabins.instanceMatrix.needsUpdate = true;
      brakes.instanceMatrix.needsUpdate = true;
      wheels.instanceMatrix.needsUpdate = true;
      if (bodyColorDirty && bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
      if (brakeColorDirty && brakes.instanceColor) brakes.instanceColor.needsUpdate = true;
    }

    // 2. Peatones reactivos instanciados
    const pBodies = pedBodiesRef.current;
    const pHeads = pedHeadsRef.current;
    if (pBodies && pHeads) {
      for (let i = 0; i < MAX_PEDESTRIANS; i += 1) {
        const ped = peds[i];
        if (!ped || ped.state === 'cleared') {
          dummy.position.set(0, -50, 0);
          dummy.scale.set(0.001, 0.001, 0.001);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          pBodies.setMatrixAt(i, dummy.matrix);
          pHeads.setMatrixAt(i, dummy.matrix);
          continue;
        }
        const bob = ped.state === 'crossing' ? Math.abs(Math.sin(t * 7.5 + i)) * 0.06 : 0;
        dummy.position.set(ped.x, 0.58 + bob, ped.z);
        dummy.rotation.set(0, -ped.headingRad, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pBodies.setMatrixAt(i, dummy.matrix);

        dummy.position.set(ped.x, 1.32 + bob, ped.z);
        dummy.updateMatrix();
        pHeads.setMatrixAt(i, dummy.matrix);
      }
      pBodies.instanceMatrix.needsUpdate = true;
      pHeads.instanceMatrix.needsUpdate = true;
    }

    // 3. Baliza objetivo de misión
    if (beaconRef.current && mission) {
      const pulse = 1 + Math.sin(t * 3.8) * 0.1;
      beaconRef.current.scale.set(pulse, pulse, 1);
    }
  });

  const targetElev = mission ? queryWorldElevationAt(mission.targetX, mission.targetZ) : 0;

  return (
    <group name="traffic-agents-3d">
      <instancedMesh
        ref={bodiesRef}
        args={[geometries.unitBox, undefined, MAX_TRAFFIC_VEHICLES]}
        castShadow
        receiveShadow
        frustumCulled={false}
      >
        <meshStandardMaterial color="#ffffff" metalness={0.35} roughness={0.4} />
      </instancedMesh>

      <instancedMesh
        ref={cabinsRef}
        args={[geometries.unitBox, undefined, MAX_TRAFFIC_VEHICLES]}
        frustumCulled={false}
      >
        <meshStandardMaterial color="#1e293b" metalness={0.28} roughness={0.18} />
      </instancedMesh>

      <instancedMesh
        ref={wheelsRef}
        args={[geometries.wheel, undefined, MAX_TRAFFIC_VEHICLES * 4]}
        frustumCulled={false}
      >
        <meshStandardMaterial color="#0f172a" roughness={0.88} />
      </instancedMesh>

      <instancedMesh
        ref={brakeLightsRef}
        args={[geometries.lightBar, undefined, MAX_TRAFFIC_VEHICLES]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#ffffff"
          emissive="#ef4444"
          emissiveIntensity={0.65}
          roughness={0.3}
        />
      </instancedMesh>

      <instancedMesh
        ref={pedBodiesRef}
        args={[geometries.pedBody, undefined, MAX_PEDESTRIANS]}
        castShadow
        frustumCulled={false}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.75} />
      </instancedMesh>

      <instancedMesh
        ref={pedHeadsRef}
        args={[geometries.pedHead, undefined, MAX_PEDESTRIANS]}
        frustumCulled={false}
      >
        <meshStandardMaterial color="#f1f5f9" roughness={0.7} />
      </instancedMesh>

      {!officialExamMode && mission && (
        <mesh
          ref={beaconRef}
          geometry={geometries.beaconRing}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[mission.targetX, 0.06 + targetElev, mission.targetZ]}
        >
          <meshBasicMaterial
            color="#34d399"
            transparent
            opacity={0.78}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}
