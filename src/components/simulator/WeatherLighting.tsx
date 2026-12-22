import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { getLightingPreset } from '../../core/graphics/CameraMath';
import { RAIN_DROP_COUNT, generateRainDrops } from '../../core/graphics/SceneLayout';
import { liveSimState } from '../../core/sim/liveSimState';
import { useVialStore } from '../../store/useVialStore';

const RAIN_HALF_EXTENT_M = 30;
const RAIN_HEIGHT_M = 24;
const RAIN_FALL_SPEED_MS = 18;

export function WeatherLighting() {
  const timeOfDay = useVialStore((s) => s.timeOfDay);
  const weather = useVialStore((s) => s.weather);
  const preset = useMemo(() => getLightingPreset(timeOfDay, weather), [timeOfDay, weather]);

  const sunRef = useRef<THREE.DirectionalLight>(null);
  const rainRef = useRef<THREE.InstancedMesh>(null);
  const sunTarget = useMemo(() => new THREE.Object3D(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const initialRainDrops = useMemo(
    () => generateRainDrops(RAIN_DROP_COUNT, 7, RAIN_HALF_EXTENT_M, RAIN_HEIGHT_M),
    []
  );
  const rainOffsetsRef = useRef<Float32Array>(new Float32Array(initialRainDrops));

  const rainGeo = useMemo(() => new THREE.BoxGeometry(0.025, 0.55, 0.025), []);
  const rainMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: timeOfDay === 'night' ? '#7dd3fc' : '#cbd5e1',
        transparent: true,
        opacity: timeOfDay === 'night' ? 0.5 : 0.42,
        depthWrite: false,
      }),
    [timeOfDay]
  );

  useEffect(() => {
    if (sunRef.current) {
      sunRef.current.target = sunTarget;
    }
  }, [sunTarget]);

  useEffect(() => {
    return () => {
      rainGeo.dispose();
    };
  }, [rainGeo]);

  useEffect(() => {
    return () => {
      rainMat.dispose();
    };
  }, [rainMat]);

  useLayoutEffect(() => {
    const mesh = rainRef.current;
    if (!mesh) return;
    const drops = rainOffsetsRef.current;
    for (let i = 0; i < RAIN_DROP_COUNT; i += 1) {
      dummy.position.set(
        drops[i * 3] ?? 0,
        drops[i * 3 + 1] ?? 0,
        drops[i * 3 + 2] ?? 0
      );
      dummy.rotation.set(0.08, 0, -0.05);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  useFrame((state, delta) => {
    const dt = Math.min(0.05, Math.max(0, delta));

    // Seguir al vehículo con la única DirectionalLight y su mapa de sombra 1024x1024
    if (sunRef.current) {
      sunRef.current.position.set(
        liveSimState.x + preset.sunOffset[0],
        preset.sunOffset[1],
        liveSimState.z + preset.sunOffset[2]
      );
      sunTarget.position.set(liveSimState.x, 0, liveSimState.z);
      sunTarget.updateMatrixWorld();
    }

    // Animar partículas de lluvia instanciadas sin tocar React/Zustand
    const mesh = rainRef.current;
    if (weather === 'rain' && mesh) {
      const drops = rainOffsetsRef.current;
      const cx = state.camera.position.x;
      const cz = state.camera.position.z;
      for (let i = 0; i < RAIN_DROP_COUNT; i += 1) {
        const base = i * 3;
        let y = (drops[base + 1] ?? 0) - RAIN_FALL_SPEED_MS * dt;
        if (y < 0) y += RAIN_HEIGHT_M;
        drops[base + 1] = y;
        dummy.position.set(cx + (drops[base] ?? 0), y, cz + (drops[base + 2] ?? 0));
        dummy.rotation.set(0.08, 0, -0.05);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <color attach="background" args={[preset.backgroundColor]} />
      <fog attach="fog" args={[preset.fogColor, preset.fogNear, preset.fogFar]} />

      <ambientLight intensity={preset.ambientIntensity} />
      <hemisphereLight
        args={[preset.hemiSkyColor, preset.hemiGroundColor, preset.hemiIntensity]}
      />

      <primitive object={sunTarget} />
      <directionalLight
        ref={sunRef}
        position={[preset.sunOffset[0], preset.sunOffset[1], preset.sunOffset[2]]}
        intensity={preset.sunIntensity}
        color={preset.sunColor}
        castShadow
        shadow-mapSize={[preset.shadowMapSize, preset.shadowMapSize]}
        shadow-camera-near={1}
        shadow-camera-far={160}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={40}
        shadow-camera-bottom={-40}
        shadow-bias={-0.0005}
      />

      {/* Environment 100 % procedural sin HDR externos */}
      <Environment
        key={timeOfDay}
        frames={preset.envFrames}
        resolution={preset.envResolution}
      >
        <Lightformer
          form="rect"
          intensity={preset.lightformerTopIntensity}
          color={preset.lightformerTopColor}
          scale={[18, 18, 1]}
          position={[0, 8, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="ring"
          intensity={preset.lightformerRingIntensity}
          color="#38bdf8"
          scale={[12, 12, 1]}
          position={[8, 4, 8]}
          rotation={[0, -Math.PI / 4, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.55}
          color="#334155"
          scale={[22, 22, 1]}
          position={[0, -4, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </Environment>

      <instancedMesh
        ref={rainRef}
        args={[rainGeo, rainMat, RAIN_DROP_COUNT]}
        frustumCulled={false}
        visible={weather === 'rain'}
      />
    </>
  );
}
