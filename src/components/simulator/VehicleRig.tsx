import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getLightingPreset } from '../../core/graphics/CameraMath';
import { createProceduralPbrSet } from '../../core/graphics/ProceduralPBR';
import {
  SHOWCASE_SPEED_MS,
  computeBedCargoCrates,
  computeRigBodyOffsets,
  computeShowcasePose,
} from '../../core/graphics/SceneLayout';
import {
  BOOTSTRAP_VEHICLE_PROFILES,
  liveSimState,
  stepPreviewIdleTelemetry,
} from '../../core/sim/liveSimState';
import { useVialStore } from '../../store/useVialStore';

const GRAVITY_MS2 = 9.80665;
const CRATE_SLOTS: readonly [number, number, number][] = [
  [-0.45, 0.17, -0.34],
  [-0.45, 0.17, 0.34],
  [0.25, 0.17, -0.34],
  [0.25, 0.17, 0.34],
  [-0.1, 0.5, -0.22],
  [-0.1, 0.5, 0.22],
];

const BED_PANEL_SPECS: readonly {
  readonly pos: [number, number, number];
  readonly size: [number, number, number];
}[] = [
  // Piso de batea
  { pos: [0, 0, 0], size: [1.7, 0.08, 1.56] },
  // Pared frontal
  { pos: [0.81, 0.28, 0], size: [0.08, 0.56, 1.56] },
  // Compuerta trasera
  { pos: [-0.81, 0.28, 0], size: [0.08, 0.56, 1.56] },
  // Lateral izquierdo (-Z) y derecho (+Z)
  { pos: [0, 0.28, -0.74], size: [1.7, 0.56, 0.08] },
  { pos: [0, 0.28, 0.74], size: [1.7, 0.56, 0.08] },
];

export function VehicleRig() {
  const selectedVehicleId = useVialStore((s) => s.selectedVehicleId);
  const payloadKg = useVialStore((s) => s.payloadKg);
  const motoSteeringMode = useVialStore((s) => s.motoSteeringMode);
  const timeOfDay = useVialStore((s) => s.timeOfDay);
  const weather = useVialStore((s) => s.weather);

  const profile = BOOTSTRAP_VEHICLE_PROFILES[selectedVehicleId];
  const lighting = useMemo(() => getLightingPreset(timeOfDay, weather), [timeOfDay, weather]);
  const isMoto = profile.category === 'motorcycle';
  const isPickup = profile.category === 'pickup';
  const isSuv = profile.category === 'suv';
  const maxPayloadKg = profile.payloadOptionsKg[profile.payloadOptionsKg.length - 1] ?? 0;
  const crateCount = isPickup ? computeBedCargoCrates(payloadKg, maxPayloadKg) : 0;

  const paintPbr = useMemo(
    () =>
      createProceduralPbrSet('car_paint', {
        size: 128,
        seed: 42,
        baseColorHex: profile.accentHex,
      }),
    [profile.accentHex]
  );

  useEffect(() => {
    return () => {
      paintPbr.dispose();
    };
  }, [paintPbr]);

  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const steerGroupRef = useRef<THREE.Group>(null);
  const arrowRef = useRef<THREE.Group>(null);
  const sideStandRef = useRef<THREE.Mesh>(null);
  const tiresRef = useRef<THREE.InstancedMesh>(null);
  const rimsRef = useRef<THREE.InstancedMesh>(null);
  const frontLightsRef = useRef<THREE.InstancedMesh>(null);
  const rearLightsRef = useRef<THREE.InstancedMesh>(null);
  const bedPanelsRef = useRef<THREE.InstancedMesh>(null);
  const cratesRef = useRef<THREE.InstancedMesh>(null);
  const roofRailsRef = useRef<THREE.InstancedMesh>(null);
  const claddingRef = useRef<THREE.InstancedMesh>(null);
  const riderRef = useRef<THREE.InstancedMesh>(null);

  const wheelSpinRef = useRef(0);
  const smoothLeanDegRef = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const headlightTargetL = useMemo(() => new THREE.Object3D(), []);
  const headlightTargetR = useMemo(() => new THREE.Object3D(), []);
  const headlightRefL = useRef<THREE.SpotLight>(null);
  const headlightRefR = useRef<THREE.SpotLight>(null);

  const wheelRadius = isPickup ? 0.39 : isSuv ? 0.36 : 0.32;
  const halfTrack = profile.trackWidthM / 2;
  const halfWb = profile.wheelbaseM / 2;

  const geometries = useMemo(
    () => ({
      unitBox: new THREE.BoxGeometry(1, 1, 1),
      tire: new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.24, 20),
      rim: new THREE.CylinderGeometry(wheelRadius * 0.56, wheelRadius * 0.56, 0.26, 12),
      lightBox: new THREE.BoxGeometry(0.08, 0.14, 0.32),
      riderPart: new THREE.BoxGeometry(1, 1, 1),
    }),
    [wheelRadius]
  );

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [geometries]);

  useEffect(() => {
    if (headlightRefL.current) headlightRefL.current.target = headlightTargetL;
    if (headlightRefR.current) headlightRefR.current.target = headlightTargetR;
  }, [headlightTargetL, headlightTargetR, selectedVehicleId]);

  // Inicializar sub-mallas instanciadas del rig
  useLayoutEffect(() => {
    if (isMoto) {
      if (riderRef.current) {
        const parts: readonly { p: [number, number, number]; s: [number, number, number]; rx?: number; rz?: number }[] = [
          // Torso
          { p: [-0.08, 1.24, 0], s: [0.3, 0.52, 0.34], rz: -0.22 },
          // Casco
          { p: [0.0, 1.62, 0], s: [0.24, 0.24, 0.22] },
          // Brazo izquierdo (-Z) y derecho (+Z)
          { p: [0.16, 1.22, -0.21], s: [0.44, 0.1, 0.1], rz: -0.35 },
          { p: [0.16, 1.22, 0.21], s: [0.44, 0.1, 0.1], rz: -0.35 },
          // Muslos
          { p: [-0.04, 0.9, -0.18], s: [0.38, 0.13, 0.13], rz: -0.28 },
          { p: [-0.04, 0.9, 0.18], s: [0.38, 0.13, 0.13], rz: -0.28 },
          // Pantorrillas
          { p: [-0.14, 0.62, -0.2], s: [0.12, 0.36, 0.12], rz: 0.24 },
          { p: [-0.14, 0.62, 0.2], s: [0.12, 0.36, 0.12], rz: 0.24 },
        ];
        parts.forEach((pt, i) => {
          dummy.position.set(pt.p[0], pt.p[1], pt.p[2]);
          dummy.rotation.set(pt.rx ?? 0, 0, pt.rz ?? 0);
          dummy.scale.set(pt.s[0], pt.s[1], pt.s[2]);
          dummy.updateMatrix();
          riderRef.current!.setMatrixAt(i, dummy.matrix);
        });
        riderRef.current.instanceMatrix.needsUpdate = true;
      }
      return;
    }

    const bodyFrontX = profile.lengthM * 0.435;
    const bodyRearX = -profile.lengthM * 0.435;
    const lightY = wheelRadius + profile.heightM * 0.24;

    if (frontLightsRef.current) {
      for (const [i, zSign] of [
        [0, -1],
        [1, 1],
      ] as const) {
        dummy.position.set(bodyFrontX, lightY, zSign * profile.widthM * 0.3);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        frontLightsRef.current.setMatrixAt(i, dummy.matrix);
      }
      frontLightsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (rearLightsRef.current) {
      for (const [i, zSign] of [
        [0, -1],
        [1, 1],
      ] as const) {
        dummy.position.set(bodyRearX, lightY, zSign * profile.widthM * 0.31);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rearLightsRef.current.setMatrixAt(i, dummy.matrix);
      }
      rearLightsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (isPickup && bedPanelsRef.current) {
      const bedCenterX = -profile.lengthM * 0.245;
      const bedBaseY = wheelRadius + profile.heightM * 0.36;
      BED_PANEL_SPECS.forEach((sp, i) => {
        dummy.position.set(bedCenterX + sp.pos[0], bedBaseY + sp.pos[1], sp.pos[2]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(sp.size[0], sp.size[1], sp.size[2]);
        dummy.updateMatrix();
        bedPanelsRef.current!.setMatrixAt(i, dummy.matrix);
      });
      bedPanelsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (isPickup && cratesRef.current) {
      const bedCenterX = -profile.lengthM * 0.245;
      const bedBaseY = wheelRadius + profile.heightM * 0.4;
      for (let i = 0; i < CRATE_SLOTS.length; i += 1) {
        const slot = CRATE_SLOTS[i]!;
        if (i < crateCount) {
          dummy.position.set(bedCenterX + slot[0], bedBaseY + slot[1], slot[2]);
          dummy.scale.set(0.56, 0.32, 0.56);
        } else {
          dummy.position.set(0, -10, 0);
          dummy.scale.set(0.001, 0.001, 0.001);
        }
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        cratesRef.current.setMatrixAt(i, dummy.matrix);
      }
      cratesRef.current.instanceMatrix.needsUpdate = true;
    }

    if (isSuv && roofRailsRef.current) {
      const railY = wheelRadius + profile.heightM * 0.72;
      for (const [i, zSign] of [
        [0, -1],
        [1, 1],
      ] as const) {
        dummy.position.set(-0.22, railY, zSign * profile.widthM * 0.34);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(profile.lengthM * 0.56, 0.055, 0.06);
        dummy.updateMatrix();
        roofRailsRef.current.setMatrixAt(i, dummy.matrix);
      }
      roofRailsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (isSuv && claddingRef.current) {
      const coords: readonly [number, number][] = [
        [halfWb, halfTrack + 0.04],
        [halfWb, -(halfTrack + 0.04)],
        [-halfWb, halfTrack + 0.04],
        [-halfWb, -(halfTrack + 0.04)],
      ];
      coords.forEach(([wx, wz], i) => {
        dummy.position.set(wx, wheelRadius + 0.14, wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(wheelRadius * 2.15, 0.16, 0.09);
        dummy.updateMatrix();
        claddingRef.current!.setMatrixAt(i, dummy.matrix);
      });
      claddingRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [crateCount, dummy, halfTrack, halfWb, isMoto, isPickup, isSuv, profile, wheelRadius]);

  useFrame((_, delta) => {
    const dt = Math.min(0.05, Math.max(0, delta));
    stepPreviewIdleTelemetry(dt);

    const speedMs = isMoto ? SHOWCASE_SPEED_MS.moto : SHOWCASE_SPEED_MS.car;
    const pose = computeShowcasePose(liveSimState.previewTimeS, isMoto);
    liveSimState.x = pose.x;
    liveSimState.y = 0;
    liveSimState.z = pose.z;
    liveSimState.yawRad = pose.yawRad;
    liveSimState.speedKmh = speedMs * 3.6;

    if (isMoto) {
      // Giro izquierdo (curvature > 0) => inclinación izquierda (-rollRad sobre +X)
      const targetLeanDeg = Math.max(
        -30,
        Math.min(30, (-Math.atan((speedMs * speedMs * pose.curvature) / GRAVITY_MS2) * 180) / Math.PI)
      );
      const blend = 1 - Math.exp(-6 * dt);
      smoothLeanDegRef.current += (targetLeanDeg - smoothLeanDegRef.current) * blend;
      liveSimState.leanDeg = smoothLeanDegRef.current;
      liveSimState.rollRad = (smoothLeanDegRef.current * Math.PI) / 180;
      liveSimState.cossalterShiftDeg = smoothLeanDegRef.current * 0.14;
      liveSimState.pitchRad = 0;
      liveSimState.steeringRad = Math.max(
        -0.35,
        Math.min(0.35, Math.atan(profile.wheelbaseM * pose.curvature) * 0.65)
      );
    } else {
      const steer = Math.max(
        -0.45,
        Math.min(0.45, Math.atan(profile.wheelbaseM * pose.curvature))
      );
      const squatOffsets = computeRigBodyOffsets(profile, liveSimState.rearSquatM);
      liveSimState.steeringRad = steer;
      liveSimState.leanDeg = 0;
      liveSimState.cossalterShiftDeg = 0;
      liveSimState.rollRad = -speedMs * speedMs * pose.curvature * 0.012;
      liveSimState.pitchRad = squatOffsets.pitchRad;
      wheelSpinRef.current = (wheelSpinRef.current + (speedMs * dt) / wheelRadius) % (Math.PI * 2);
    }

    if (rootRef.current) {
      rootRef.current.position.set(liveSimState.x, liveSimState.y, liveSimState.z);
      rootRef.current.rotation.set(0, liveSimState.yawRad, 0);
    }

    if (bodyRef.current) {
      if (isMoto) {
        bodyRef.current.rotation.set(liveSimState.rollRad, 0, 0);
        bodyRef.current.position.set(0, 0, 0);
      } else {
        const offsets = computeRigBodyOffsets(profile, liveSimState.rearSquatM);
        bodyRef.current.rotation.set(liveSimState.rollRad, 0, offsets.pitchRad);
        bodyRef.current.position.set(0, -offsets.bodyDropM, 0);
      }
    }

    if (isMoto) {
      if (steerGroupRef.current) {
        steerGroupRef.current.rotation.y = liveSimState.steeringRad;
      }
      if (arrowRef.current) {
        const showArrow =
          motoSteeringMode === 'countersteer_real' && liveSimState.speedKmh > 15;
        arrowRef.current.visible = showArrow;
        if (showArrow) {
          const pushSide = liveSimState.leanDeg <= 0 ? -0.3 : 0.3;
          arrowRef.current.position.set(0.56, 1.24, pushSide);
        }
      }
      if (sideStandRef.current) {
        const deployed = liveSimState.sideStandDown || liveSimState.speedKmh < 0.5;
        sideStandRef.current.rotation.z = deployed ? 0.55 : -1.25;
      }
    } else if (tiresRef.current && rimsRef.current) {
      const wheelCoords: readonly [number, number, boolean][] = [
        [halfWb, halfTrack, true],
        [halfWb, -halfTrack, true],
        [-halfWb, halfTrack, false],
        [-halfWb, -halfTrack, false],
      ];
      for (let i = 0; i < 4; i += 1) {
        const [wx, wz, isFront] = wheelCoords[i]!;
        dummy.position.set(wx, wheelRadius, wz);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(Math.PI / 2, isFront ? liveSimState.steeringRad : 0, -wheelSpinRef.current);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tiresRef.current.setMatrixAt(i, dummy.matrix);
        rimsRef.current.setMatrixAt(i, dummy.matrix);
      }
      tiresRef.current.instanceMatrix.needsUpdate = true;
      rimsRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const beamVisible = lighting.headlightIntensity > 0;

  if (isMoto) {
    return (
      <group ref={rootRef} name="vehicle-rig-moto">
        {/* Grupo inclinado desde la línea de contacto de neumáticos */}
        <group ref={bodyRef}>
          {/* Chasis y motor */}
          <mesh position={[-0.04, 0.58, 0]} castShadow>
            <boxGeometry args={[0.88, 0.36, 0.28]} />
            <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
          </mesh>

          {/* Depósito y asiento */}
          <mesh position={[0.06, 0.86, 0]} castShadow>
            <boxGeometry args={[0.72, 0.22, 0.34]} />
            <meshStandardMaterial
              map={paintPbr.albedoMap}
              normalMap={paintPbr.normalMap}
              roughnessMap={paintPbr.roughnessMap}
              metalness={0.45}
              roughness={0.3}
            />
          </mesh>

          {/* Rueda trasera + basculante */}
          <mesh position={[-0.676, 0.31, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.31, 0.31, 0.15, 22]} />
            <meshStandardMaterial color="#111827" roughness={0.88} />
          </mesh>

          {/* Horquilla / dirección con rake 24.7° */}
          <group position={[0.5, 0.72, 0]} rotation={[0, 0, ((profile.rakeDeg ?? 24.7) * Math.PI) / 180]}>
            <group ref={steerGroupRef}>
              <mesh position={[0, -0.14, 0]} castShadow>
                <cylinderGeometry args={[0.045, 0.045, 0.76, 12]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.78} roughness={0.22} />
              </mesh>
              <mesh position={[0, -0.44, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[0.31, 0.31, 0.11, 20]} />
                <meshStandardMaterial color="#111827" roughness={0.88} />
              </mesh>
              <mesh position={[-0.02, 0.28, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[0.024, 0.024, 0.74, 10]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.62} roughness={0.32} />
              </mesh>
            </group>
          </group>

          {/* Faro y piloto trasero */}
          <mesh position={[0.58, 0.9, 0]}>
            <boxGeometry args={[0.1, 0.15, 0.18]} />
            <meshStandardMaterial
              color="#f8fafc"
              emissive="#bae6fd"
              emissiveIntensity={beamVisible ? 2.4 : 0.7}
            />
          </mesh>
          <mesh position={[-0.78, 0.84, 0]}>
            <boxGeometry args={[0.08, 0.08, 0.18]} />
            <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.2} />
          </mesh>

          {/* Piloto articulado (8 segmentos instanciados) */}
          <instancedMesh ref={riderRef} args={[geometries.riderPart, undefined, 8]} castShadow>
            <meshStandardMaterial color="#1e293b" roughness={0.58} metalness={0.18} />
          </instancedMesh>

          {/* Guía 3D de contramanillar (eje + punta) */}
          <group ref={arrowRef} position={[0.56, 1.24, -0.3]} visible={false}>
            <mesh rotation={[0, 0, -Math.PI / 2]}>
              <cylinderGeometry args={[0.028, 0.028, 0.38, 8]} />
              <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.8} />
            </mesh>
            <mesh position={[0.25, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
              <coneGeometry args={[0.075, 0.18, 10]} />
              <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={2.0} />
            </mesh>
          </group>

          {/* Pata lateral */}
          <mesh ref={sideStandRef} position={[-0.12, 0.24, -0.2]} rotation={[0.15, 0, -1.25]}>
            <boxGeometry args={[0.04, 0.34, 0.04]} />
            <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.35} />
          </mesh>
        </group>

        {/* Único SpotLight frontal sin sombra + cono volumétrico ligero */}
        <primitive object={headlightTargetL} position={[14, 0.1, 0]} />
        <spotLight
          ref={headlightRefL}
          position={[0.64, 0.9, 0]}
          intensity={lighting.headlightIntensity * 1.4}
          angle={0.42}
          penumbra={0.5}
          distance={32}
          color="#e0f2fe"
          castShadow={false}
        />
        {beamVisible && (
          <mesh position={[3.85, 0.56, 0]} rotation={[0, 0, Math.PI / 2 - 0.08]}>
            <coneGeometry args={[0.92, 6.5, 12, 1, true]} />
            <meshBasicMaterial
              color="#bae6fd"
              transparent
              opacity={0.055}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}
      </group>
    );
  }

  return (
    <group ref={rootRef} name={`vehicle-rig-${profile.category}`}>
      <group ref={bodyRef}>
        {/* Carrocería inferior */}
        <mesh position={[0, wheelRadius + profile.heightM * 0.22, 0]} castShadow receiveShadow>
          <boxGeometry
            args={[profile.lengthM * 0.88, profile.heightM * 0.32, profile.widthM * 0.96]}
          />
          <meshStandardMaterial
            map={paintPbr.albedoMap}
            normalMap={paintPbr.normalMap}
            roughnessMap={paintPbr.roughnessMap}
            metalness={0.5}
            roughness={0.3}
          />
        </mesh>

        {/* Cabina diferenciada por arquetipo */}
        <mesh
          position={[
            isPickup ? 0.38 : isSuv ? -0.18 : -0.08,
            wheelRadius + profile.heightM * (isSuv ? 0.54 : 0.51),
            0,
          ]}
          castShadow
        >
          <boxGeometry
            args={[
              isPickup
                ? profile.lengthM * 0.42
                : isSuv
                  ? profile.lengthM * 0.62
                  : profile.lengthM * 0.5,
              profile.heightM * (isSuv ? 0.36 : 0.32),
              profile.widthM * 0.84,
            ]}
          />
          <meshStandardMaterial color="#1e293b" metalness={0.3} roughness={0.12} />
        </mesh>

        {/* Detalle específico: maletero sedán, parrilla pick-up, rieles SUV */}
        {profile.category === 'sedan' && (
          <mesh position={[-profile.lengthM * 0.33, wheelRadius + profile.heightM * 0.36, 0]} castShadow>
            <boxGeometry args={[profile.lengthM * 0.22, 0.14, profile.widthM * 0.9]} />
            <meshStandardMaterial color={profile.accentHex} metalness={0.5} roughness={0.28} />
          </mesh>
        )}

        {isPickup && (
          <>
            <mesh position={[profile.lengthM * 0.445, wheelRadius + profile.heightM * 0.2, 0]}>
              <boxGeometry
                args={[0.1, profile.heightM * 0.24, profile.widthM * 0.72]}
              />
              <meshStandardMaterial
                color={profile.id === 'pickup-chevy' ? '#0f172a' : '#334155'}
                metalness={0.62}
                roughness={0.36}
              />
            </mesh>
            <instancedMesh
              ref={bedPanelsRef}
              args={[geometries.unitBox, undefined, BED_PANEL_SPECS.length]}
              castShadow
            >
              <meshStandardMaterial color={profile.accentHex} metalness={0.42} roughness={0.36} />
            </instancedMesh>
            <instancedMesh
              ref={cratesRef}
              args={[geometries.unitBox, undefined, CRATE_SLOTS.length]}
              castShadow
            >
              <meshStandardMaterial color="#92400e" roughness={0.86} metalness={0.08} />
            </instancedMesh>
          </>
        )}

        {isSuv && (
          <>
            <instancedMesh ref={roofRailsRef} args={[geometries.unitBox, undefined, 2]}>
              <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.28} />
            </instancedMesh>
            <instancedMesh ref={claddingRef} args={[geometries.unitBox, undefined, 4]}>
              <meshStandardMaterial color="#0f172a" roughness={0.85} />
            </instancedMesh>
          </>
        )}

        {/* Ópticas delanteras y traseras instanciadas */}
        <instancedMesh ref={frontLightsRef} args={[geometries.lightBox, undefined, 2]}>
          <meshStandardMaterial
            color="#f8fafc"
            emissive="#bae6fd"
            emissiveIntensity={beamVisible ? 2.4 : 0.75}
          />
        </instancedMesh>
        <instancedMesh ref={rearLightsRef} args={[geometries.lightBox, undefined, 2]}>
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.25} />
        </instancedMesh>
      </group>

      {/* 4 neumáticos y 4 rines instanciados */}
      <instancedMesh ref={tiresRef} args={[geometries.tire, undefined, 4]} castShadow>
        <meshStandardMaterial color="#0f172a" roughness={0.88} metalness={0.08} />
      </instancedMesh>
      <instancedMesh ref={rimsRef} args={[geometries.rim, undefined, 4]}>
        <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.82} />
      </instancedMesh>

      {/* Dos SpotLights delanteros con castShadow={false} (cantidad constante de luces) */}
      <primitive object={headlightTargetL} position={[16, 0.1, -profile.widthM * 0.3]} />
      <primitive object={headlightTargetR} position={[16, 0.1, profile.widthM * 0.3]} />
      <spotLight
        ref={headlightRefL}
        position={[profile.lengthM * 0.45, wheelRadius + profile.heightM * 0.24, -profile.widthM * 0.3]}
        intensity={lighting.headlightIntensity}
        angle={0.44}
        penumbra={0.5}
        distance={36}
        color="#e0f2fe"
        castShadow={false}
      />
      <spotLight
        ref={headlightRefR}
        position={[profile.lengthM * 0.45, wheelRadius + profile.heightM * 0.24, profile.widthM * 0.3]}
        intensity={lighting.headlightIntensity}
        angle={0.44}
        penumbra={0.5}
        distance={36}
        color="#e0f2fe"
        castShadow={false}
      />
      {beamVisible && (
        <mesh
          position={[profile.lengthM * 0.45 + 3.8, wheelRadius + 0.2, 0]}
          rotation={[0, 0, Math.PI / 2 - 0.07]}
        >
          <coneGeometry args={[1.35, 7.6, 14, 1, true]} />
          <meshBasicMaterial
            color="#bae6fd"
            transparent
            opacity={0.055}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  );
}
