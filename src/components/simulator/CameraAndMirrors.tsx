import { useEffect, useMemo, useRef } from 'react';
import type { ComponentRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useFBO } from '@react-three/drei';
import type { CameraMode, VehicleId } from '../../types';
import {
  MIRROR_FBO_SIZE,
  MIRROR_UPDATE_INTERVAL,
  computeCameraPose,
  shouldRenderMirror,
} from '../../core/graphics/CameraMath';
import { BOOTSTRAP_VEHICLE_PROFILES, liveSimState } from '../../core/sim/liveSimState';
import { useVialStore } from '../../store/useVialStore';

/** Crea una geometría plana con U invertida para efecto espejo horizontal sin invertir normales. */
function createMirroredPlaneGeometry(width: number, height: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setX(i, 1 - uv.getX(i));
  }
  uv.needsUpdate = true;
  return geo;
}

export interface CameraAndMirrorsProps {
  cameraModeOverride?: CameraMode;
  vehicleIdOverride?: VehicleId;
}

export function CameraAndMirrors({
  cameraModeOverride,
  vehicleIdOverride,
}: CameraAndMirrorsProps = {}) {
  const storeCameraMode = useVialStore((s) => s.cameraMode);
  const storeVehicleId = useVialStore((s) => s.selectedVehicleId);
  const cameraMode = cameraModeOverride ?? storeCameraMode;
  const selectedVehicleId = vehicleIdOverride ?? storeVehicleId;
  const profile = BOOTSTRAP_VEHICLE_PROFILES[selectedVehicleId];
  const isMoto = profile.category === 'motorcycle';

  const { camera, gl, scene } = useThree();
  const mirrorFbo = useFBO(MIRROR_FBO_SIZE.width, MIRROR_FBO_SIZE.height, {
    depthBuffer: true,
    stencilBuffer: false,
  });

  const mirrorCam = useMemo(() => {
    const cam = new THREE.PerspectiveCamera(55, MIRROR_FBO_SIZE.width / MIRROR_FBO_SIZE.height, 0.2, 220);
    return cam;
  }, []);

  const carMirrorGeo = useMemo(() => createMirroredPlaneGeometry(0.28, 0.14), []);
  const motoMirrorGeo = useMemo(() => createMirroredPlaneGeometry(0.16, 0.08), []);

  useEffect(() => {
    return () => {
      carMirrorGeo.dispose();
      motoMirrorGeo.dispose();
    };
  }, [carMirrorGeo, motoMirrorGeo]);

  const mirrorGroupRef = useRef<THREE.Group>(null);
  const orbitRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const frameCounterRef = useRef(0);
  const prevModeRef = useRef(cameraMode);
  const prevVehPosRef = useRef(new THREE.Vector3(liveSimState.x, liveSimState.y, liveSimState.z));
  const smoothTargetRef = useRef(new THREE.Vector3(liveSimState.x, 1.2, liveSimState.z));
  const desiredPosRef = useRef(new THREE.Vector3());
  const desiredTargetRef = useRef(new THREE.Vector3());
  const forwardRef = useRef(new THREE.Vector3());
  const upRef = useRef(new THREE.Vector3());
  const rightRef = useRef(new THREE.Vector3());

  useFrame((_, delta) => {
    const dt = Math.min(0.05, Math.max(0, delta));
    const snap = prevModeRef.current !== cameraMode;
    prevModeRef.current = cameraMode;

    const veh = {
      x: liveSimState.x,
      y: liveSimState.y,
      z: liveSimState.z,
      yawRad: liveSimState.yawRad,
    };
    const dims = {
      lengthM: profile.lengthM,
      heightM: profile.heightM,
      category: profile.category,
    };
    const pose = computeCameraPose(cameraMode, veh, dims);

    if (cameraMode === 'orbit') {
      if (snap) {
        camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
        smoothTargetRef.current.set(veh.x, veh.y + dims.heightM * 0.65, veh.z);
        prevVehPosRef.current.set(veh.x, veh.y, veh.z);
      } else {
        // Desplazar cámara y objetivo junto con el vehículo para mantener la órbita del usuario
        const dx = veh.x - prevVehPosRef.current.x;
        const dy = veh.y - prevVehPosRef.current.y;
        const dz = veh.z - prevVehPosRef.current.z;
        camera.position.x += dx;
        camera.position.y += dy;
        camera.position.z += dz;
        prevVehPosRef.current.set(veh.x, veh.y, veh.z);
        smoothTargetRef.current.set(veh.x, veh.y + dims.heightM * 0.65, veh.z);
      }
      if (orbitRef.current) {
        orbitRef.current.target.copy(smoothTargetRef.current);
        orbitRef.current.update();
      }
    } else {
      desiredPosRef.current.set(pose.position[0], pose.position[1], pose.position[2]);
      desiredTargetRef.current.set(pose.target[0], pose.target[1], pose.target[2]);

      const alpha = snap || cameraMode === 'cockpit' || cameraMode === 'hood' ? 1 : 1 - Math.exp(-8 * dt);
      camera.position.lerp(desiredPosRef.current, alpha);
      smoothTargetRef.current.lerp(desiredTargetRef.current, alpha);
      camera.lookAt(smoothTargetRef.current);

      if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - pose.fov) > 0.1) {
        camera.fov = pose.fov;
        camera.updateProjectionMatrix();
      }
      prevVehPosRef.current.set(veh.x, veh.y, veh.z);
    }

    // Posicionar y renderizar retrovisores useFBO solo en modo cabina/casco
    const mirrorGroup = mirrorGroupRef.current;
    if (cameraMode === 'cockpit' && mirrorGroup) {
      camera.getWorldDirection(forwardRef.current);
      upRef.current.set(0, 1, 0).applyQuaternion(camera.quaternion);
      rightRef.current.crossVectors(forwardRef.current, upRef.current).normalize();

      mirrorGroup.position
        .copy(camera.position)
        .addScaledVector(forwardRef.current, 0.62)
        .addScaledVector(upRef.current, isMoto ? 0.16 : 0.21);
      mirrorGroup.quaternion.copy(camera.quaternion);
      mirrorGroup.visible = true;

      const fx = Math.cos(veh.yawRad);
      const fz = -Math.sin(veh.yawRad);
      mirrorCam.position.set(veh.x - fx * 0.6, veh.y + dims.heightM * 0.92, veh.z - fz * 0.6);
      mirrorCam.lookAt(veh.x - fx * 25, veh.y + dims.heightM * 0.72, veh.z - fz * 25);

      if (shouldRenderMirror(frameCounterRef.current, MIRROR_UPDATE_INTERVAL)) {
        // Ocultar planos del espejo durante el pase FBO para evitar WebGL feedback loop
        mirrorGroup.visible = false;
        const prevTarget = gl.getRenderTarget();
        gl.setRenderTarget(mirrorFbo);
        gl.render(scene, mirrorCam);
        gl.setRenderTarget(prevTarget);
        mirrorGroup.visible = true;
      }
      frameCounterRef.current += 1;
    } else if (mirrorGroup) {
      mirrorGroup.visible = false;
    }
  });

  return (
    <>
      {cameraMode === 'orbit' && (
        <OrbitControls
          ref={orbitRef}
          makeDefault
          enableDamping
          dampingFactor={0.08}
          maxPolarAngle={Math.PI * 0.48}
          minDistance={3}
          maxDistance={95}
        />
      )}

      <group ref={mirrorGroupRef} visible={false}>
        {isMoto ? (
          <>
            <mesh geometry={motoMirrorGeo} position={[-0.22, -0.02, 0]} renderOrder={999}>
              <meshBasicMaterial
                map={mirrorFbo.texture}
                toneMapped={false}
                depthTest={false}
              />
            </mesh>
            <mesh geometry={motoMirrorGeo} position={[0.22, -0.02, 0]} renderOrder={999}>
              <meshBasicMaterial
                map={mirrorFbo.texture}
                toneMapped={false}
                depthTest={false}
              />
            </mesh>
          </>
        ) : (
          <mesh geometry={carMirrorGeo} position={[0, 0, 0]} renderOrder={999}>
            <meshBasicMaterial
              map={mirrorFbo.texture}
              toneMapped={false}
              depthTest={false}
            />
          </mesh>
        )}
      </group>
    </>
  );
}
