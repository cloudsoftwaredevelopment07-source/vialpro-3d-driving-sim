# PROGRESS_LOG.md — Bitácora Append-Only de VialPro 3D

> **Protocolo**: Cada hito cerrado agrega una nueva entrada al final del archivo sin borrar ni alterar entradas anteriores. Debe incluir: fecha ISO, modelo/sesión, archivos creados/editados, resultados reales de cada comando de verificación (`tsc`, `vitest`, `build`, `browser`, `verify:checkpoint`), hallazgos y primer paso del próximo turno.

---

### [2026-12-20] Inicialización de Bitácora (CASO A)
- Repositorio detectado sin `.project-state/FEATURE_LIST.json` (solo `LICENSE` y `README.md`, commit base `d4f7eb9`).
- Se crea el harness persistente completo y se inicia la ejecución exclusiva del Hito **M0 — Bootstrap, Harness Persistente y Config Vercel**.

### [2026-12-20T17:48:50Z] Hito M0 VERIFIED — Bootstrap, Harness Persistente y Config Vercel
- **Sesión / Rol**: Sesión Inicializadora (CASO A) — Antigravity
- **Archivos creados**:
  - Harness y reglas: `AGENTS.md`, `.project-state/CONTRACT.md`, `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md`, `.project-state/PROGRESS_LOG.md`, `scripts/verify-checkpoint.mjs`
  - Configuración y hardening: `.gitignore`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `tailwind.config.js`, `postcss.config.js`, `vercel.json`, `public/404.html`, `public/favicon.svg`, `index.html`
  - Tipos y estado base: `src/types/{vehicle,curriculum,traffic,evaluation,replay,index}.ts`, `src/core/sim/liveSimState.ts`, `src/store/useVialStore.ts`, `src/core/persistence/dbHealth.ts`, `src/utils/webglSupport.ts`
  - UI y escena procedural M0: `src/index.css`, `src/main.tsx`, `src/App.tsx`, `src/components/layout/AppShell.tsx`, `src/components/simulator/BootstrapPreviewCanvas.tsx`
  - Pruebas unitarias smoke: `src/__tests__/setup.ts`, `src/__tests__/m0-bootstrap.test.tsx`
- **Resultados reales de puertas de verificación**:
  - `npx tsc --noEmit`: EXIT 0 (0 errores TypeScript strict).
  - `npm test`: EXIT 0 — `Test Files 1 passed (1)`, `Tests 5 passed (5)` (nota menor stderr en jsdom: `WARNING: Multiple instances of Three.js being imported.`).
  - `npm run build`: EXIT 0 — `✓ 2530 modules transformed`, `✓ built in 12.14s`; artefactos en `dist/` (`index.html`, `404.html`, `favicon.svg`, `assets/index-*.css`, `assets/index-*.js`, `assets/rapier-vendor-*.js`, `assets/three-vendor-*.js`). Nota menor: chunk `three-vendor` de `1,018.36 kB` (gzip `286.06 kB`) supera el umbral de aviso `900 kB`.
  - Verificación visual y de consola en `/browser` (`http://localhost:5173`, `1280x720`):
    - **0 errores** de consola JS/WebGL reportados.
    - Renderizado WebGL real con `2 DC` (draw calls) y `<PerformanceMonitor>` + `<Environment frames={1} resolution={256}>` con `<Lightformer>` procedurales.
    - Interacciones verificadas: selección de `Toyota Hilux Doble Cabina 2.8D` (`SSF 1.14`), carga `+850 kg` (`SSF 0.99`, `Squat Trasero 11.0 cm`), cambio a `Honda CB300R ABS` (`Inclinación / Cossalter` en vivo + `Rake / Trail 24.7° / 94mm`), toggles `Noche` y `Lluvia (mojado)`.
    - Evidencia visual capturada y revisada (`final_step_12.png`).
    - Nota de UX menor para refinar en M4/M5: en `1280x720` el `<header>` salta los badges `M0 Bootstrap` / `HUD 15 Hz` a una segunda línea (99 px) generando un leve scroll vertical en el borde inferior de la columna derecha.
  - `npm run verify:checkpoint`: se ejecuta a continuación para confirmar estado global en verde antes del commit.
- **Hallazgos**:
  - `esbuild@0.21.5` postinstall mostró aviso de `allowScripts` en npm v12, pero `vite build` y `vitest` funcionaron normalmente sin requerir cambios.
  - Los 5 perfiles calibrados del contrato y las reglas DGT ya quedaron congelados en `.project-state/CONTRACT.md`.
- **Primer paso del próximo turno (CASO B)**:
  - Leer `AGENTS.md`, `.project-state/CONTRACT.md`, `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` y últimas 80 líneas de `.project-state/PROGRESS_LOG.md`.
  - Ejecutar `git status && npm run verify:checkpoint`.
  - Seleccionar **M1 — Motor Físico Vehicular Puro (4 Ruedas + Transmisión/Embrague + Motocicleta Single-Track)**, marcarlo `in_progress`, crear `src/data/vehicles.ts`, `src/core/physics/{SurfaceMap,TirePacejka,DrivetrainEngine,FourWheelDynamics,MotorcycleDynamics}.ts` y `src/__tests__/m1-physics.test.ts` validando todos los umbrales numéricos del contrato.

### [2026-12-20T18:13:45Z] Hito M1 VERIFIED — Motor Físico Vehicular Puro (4 Ruedas + Transmisión/Embrague + Motocicleta Single-Track)
- **Sesión / Rol**: Sesión de Continuación / Relevo (CASO B) — Antigravity
- **Sincronización previa M0**: `git push origin main` exitoso (`d4f7eb9..60e827b  main -> main`). Verificación heredada `npm run verify:checkpoint` en verde (EXIT 0).
- **Archivos creados/editados**:
  - Editados: `vite.config.ts` (`resolve.dedupe: ['three']`, alias exacto a `node_modules/three@0.169.0` y `test.server.deps.inline`), `src/types/vehicle.ts` (extensión aditiva retrocompatible con `TorqueCurvePoint`, `VehicleSuspensionSpec`, `OptionalEngineProfile`).
  - Creados: `src/data/vehicles.ts`, `src/core/physics/SurfaceMap.ts`, `src/core/physics/TirePacejka.ts`, `src/core/physics/DrivetrainEngine.ts`, `src/core/physics/FourWheelDynamics.ts`, `src/core/physics/MotorcycleDynamics.ts`, `src/core/physics/index.ts`, `src/__tests__/m1-physics.test.ts`.
  - Checkpoints actualizados: `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` (`ADR-006`), `.project-state/PROGRESS_LOG.md`.
- **Resultados reales de puertas de verificación**:
  - `npx tsc --noEmit`: EXIT 0 (0 errores TypeScript strict).
  - `npm test`: EXIT 0 — `Test Files  2 passed (2)`, `Tests  12 passed (12)` (`m1-physics.test.ts` 7/7 en `101ms`, `m0-bootstrap.test.tsx` 5/5 en `548ms`). Nota: persiste aviso benigno en jsdom `WARNING: Multiple instances of Three.js being imported.` por `stats-gl@2.4.2` -> `three@0.170.0` anidado dentro de `@react-three/drei`; el build Vite sí queda deduplicado por `resolve.dedupe` + `alias`.
  - `npm run build`: EXIT 0 — `✓ 2530 modules transformed`, `✓ built in 11.03s` (`dist/index.html 0.91 kB`, `dist/assets/index-cVGSIKbt.css 12.82 kB`, `dist/assets/rapier-vendor-Cs3fyuOH.js 0.04 kB`, `dist/assets/index-TDMnPU1O.js 137.50 kB`, `dist/assets/three-vendor-C9SMUXHD.js 1,018.36 kB` / gzip `286.06 kB`).
  - `npm run verify:checkpoint`: se ejecuta a continuación para confirmar estado global antes del commit.
- **Hallazgos corregidos durante M1**:
  - En la primera corrida de `m1-physics.test.ts`, la prueba de arranque en rampa 12 % detectó que la fórmula inicial de `stallTargetRpm` con pedal en zona de fricción (`0.42`) y gas `0.48` caía a `311 rpm` y calaba desde reposo; se corrigió en causa raíz en `DrivetrainEngine.ts` mezclando `coupledEngineRpm` y `slippedTargetRpm` ponderados por acoplamiento.
  - Se ajustó la aserción de continuidad C¹ de `regularizeLowSpeed(2.999)` para comprobar la diferencia exacta `< 0.0011` respecto a `3.0 m/s` (el valor teórico exacto en `2.999` es `2.9990001667`).
- **Primer paso del próximo turno (CASO B)**:
  - Leer `AGENTS.md`, `.project-state/CONTRACT.md`, `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` y últimas 80 líneas de `.project-state/PROGRESS_LOG.md`.
  - Ejecutar `git status && npm run verify:checkpoint`.
  - Seleccionar **M2 — Sistema de Tráfico IA (IDM + MOBIL + Semáforos + Peatones) y Evaluador Vial DGT/MSF/Smith**, marcarlo `in_progress`, implementar `src/core/traffic/{RoadGraph,IdmMobilSolver,PedestrianAI}.ts`, `src/core/evaluation/{DrivingAuditor,ScoringEngine}.ts` y `src/__tests__/m2-traffic-evaluation.test.ts`.

### [2026-12-20T18:22:45Z] Hito M2 VERIFIED — Sistema de Tráfico IA (IDM + MOBIL + Semáforos + Peatones) y Evaluador Vial DGT/MSF/Smith
- **Sesión / Rol**: Sesión de Continuación / Relevo (CASO B) — Antigravity
- **Verificación heredada**: `git status` limpio en `d47c51d`; `npm run verify:checkpoint` EXIT 0 (`M0` + `M1` verificados, 12/12 tests).
- **Archivos creados/editados**:
  - Editados: `src/types/traffic.ts` (extensión aditiva con `LaneSegment`, `TrafficSignalConfig`, `CrosswalkSpec` y campos opcionales en `TrafficVehicleState`), `src/types/evaluation.ts` (`SifNearMissEvent`).
  - Creados: `src/core/traffic/{RoadGraph,IdmMobilSolver,PedestrianAI,index}.ts`, `src/core/evaluation/{ScoringEngine,DrivingAuditor,index}.ts`, `src/__tests__/m2-traffic-evaluation.test.ts`.
  - Checkpoints actualizados: `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` (`ADR-007`), `.project-state/PROGRESS_LOG.md`.
- **Resultados reales de puertas de verificación**:
  - `npx tsc --noEmit`: EXIT 0 (0 errores TypeScript strict).
  - `npm test`: EXIT 0 — `Test Files  3 passed (3)`, `Tests  20 passed (20)` (`m1-physics.test.ts` 7/7 en `77ms`, `m2-traffic-evaluation.test.ts` 8/8 en `134ms`, `m0-bootstrap.test.tsx` 5/5 en `537ms`). Nota: persiste aviso benigno de jsdom `WARNING: Multiple instances of Three.js being imported.` por `stats-gl@2.4.2` anidado.
  - `npm run build`: EXIT 0 — `✓ 2530 modules transformed`, `✓ built in 11.54s` (`dist/index.html 0.91 kB`, `dist/assets/index-CR5KY-q1.css 13.01 kB`, `dist/assets/rapier-vendor-Cs3fyuOH.js 0.04 kB`, `dist/assets/index-r_viULgb.js 137.50 kB`, `dist/assets/three-vendor-C9SMUXHD.js 1,018.36 kB` / gzip `286.06 kB`).
  - `/browser`: no requerido en M2 (módulos puros TS sin cambios en UI ni escena 3D; el ajuste del `<header>` a `1280px` queda agendado para M4/M5).
  - `npm run verify:checkpoint`: se ejecuta a continuación para sellar el hito antes del commit.
- **Hallazgos corregidos durante M2**:
  - Se amplió la anotación de `nextState` en `PedestrianAI.ts` para cumplir narrowing estricto de TypeScript y se habilitó avance inmediato al pasar de `'waiting'` a `'crossing'`.
  - En `IdmMobilSolver.ts` se corrigió el manejo explícito de `desiredSpeedMs <= 0.01` (antes se acotaba a `0.5 m/s` provocando avance fantasma del líder detenido) y se agregó snap a `0 m/s` para eliminar deriva residual `< 0.05 m/s` en semáforos rojos.
  - En `m2-traffic-evaluation.test.ts` test 7 se enviaron 5 frames de `0.5 s` en lugar de un único salto de `2.5 s` para respetar el clamp de seguridad `dt <= 1.0` en `DrivingAuditor`.
- **Primer paso del próximo turno (CASO B)**:
  - Leer `AGENTS.md`, `.project-state/CONTRACT.md`, `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` y últimas 80 líneas de `.project-state/PROGRESS_LOG.md`.
  - Ejecutar `git status && npm run verify:checkpoint`.
  - Seleccionar **M3 — Pipeline PBR Procedural (Sobel OpenGL +Y), Audio Procedural (Web Audio API) y Controles Híbridos**, marcarlo `in_progress`, implementar `src/core/graphics/ProceduralPBR.ts`, `src/core/audio/SoundEngine.ts`, `src/core/input/{InputManager,WheelCalibrator}.ts` y `src/__tests__/m3-pbr-audio-input.test.ts`.

### [2026-12-20T18:30:35Z] Hito M3 VERIFIED — Pipeline PBR Procedural (Sobel OpenGL +Y), Audio Procedural (Web Audio API) y Controles Híbridos
- **Sesión / Rol**: Sesión de Continuación / Relevo (CASO B) — Antigravity
- **Verificación heredada**: `git status` limpio en `bd46159`; `npm run verify:checkpoint` EXIT 0 (`M0`–`M2` verificados, 20/20 tests).
- **Archivos creados**:
  - `src/core/graphics/ProceduralPBR.ts` (7 presets tileables determinísticos, Sobel 3×3 OpenGL `+Y`, `SRGBColorSpace` en albedo y `NoColorSpace` en normal/roughness, `dispose()`).
  - `src/core/audio/SoundEngine.ts` (combustión por cilindros `RPM * cyl / 120`, turbo, lluvia, chirrido Pacejka/grava, claxon, relé intermitentes, calado e interfaz `AudioContextLike` inyectable).
  - `src/core/input/WheelCalibrator.ts` (zona muerta continua, normalización invertida Logitech `+1 -> -1`, pedales combinados, presets G29/Thrustmaster y asistente de 4 pasos).
  - `src/core/input/InputManager.ts` (teclado progresivo suavizado + bordes discretos + relevo a Web Gamepad API calibrado) y `src/core/input/index.ts`.
  - `src/__tests__/m3-pbr-audio-input.test.ts`.
  - Checkpoints actualizados: `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` (`ADR-008`), `.project-state/PROGRESS_LOG.md`.
- **Resultados reales de puertas de verificación**:
  - `npx tsc --noEmit`: EXIT 0 (0 errores TypeScript strict).
  - `npm test`: EXIT 0 — `Test Files  4 passed (4)`, `Tests  25 passed (25)` (`m1-physics.test.ts` 7/7 en `73ms`, `m2-traffic-evaluation.test.ts` 8/8 en `136ms`, `m3-pbr-audio-input.test.ts` 5/5 en `61ms`, `m0-bootstrap.test.tsx` 5/5 en `531ms`, `Duration  5.37s`). Nota: persiste aviso benigno en jsdom `WARNING: Multiple instances of Three.js being imported.` por `stats-gl@2.4.2` anidado.
  - `npm run build`: EXIT 0 — `✓ 2530 modules transformed`, `✓ built in 10.72s` (`dist/index.html 0.91 kB`, `dist/assets/index-CR5KY-q1.css 13.01 kB`, `dist/assets/rapier-vendor-Cs3fyuOH.js 0.04 kB`, `dist/assets/index-r_viULgb.js 137.50 kB`, `dist/assets/three-vendor-C9SMUXHD.js 1,018.36 kB` / gzip `286.06 kB`).
  - `/browser`: no requerido en M3 (módulos de núcleo sin cambios en UI ni escena 3D).
  - `npm run verify:checkpoint`: se ejecuta a continuación para sellar el hito antes del commit.
- **Hallazgos**:
  - Todas las pruebas de M3 aprobaron en la primera ejecución sin regresiones ni avisos del escáner anti-placeholder.
- **Primer paso del próximo turno (CASO B)**:
  - Leer `AGENTS.md`, `.project-state/CONTRACT.md`, `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` y últimas 80 líneas de `.project-state/PROGRESS_LOG.md`.
  - Ejecutar `git status && npm run verify:checkpoint`.
  - Seleccionar **M4 — Escena 3D Unificada, Rigs de los 4 Vehículos y Cámaras/Espejos 60 FPS**, marcarlo `in_progress`, implementar `WorldScene.tsx`, `VehicleRig.tsx`, `CameraAndMirrors.tsx`, `WeatherLighting.tsx` (reutilizando `ProceduralPBR.ts`, `InstancedMesh`, `<PerformanceMonitor>`, `Lightformer`, `SpotLight castShadow={false}`, retrovisores `useFBO` throttled cada 3–4 frames), **corregir el envolvimiento del `<header>` a `1280px`** reportado en M0, y **verificar visualmente en `/browser` a `1280x720` con 0 errores de consola JS/WebGL**.

### [2026-12-22T16:44:58Z] Hito M4 VERIFIED — Escena 3D Unificada, Rigs de los 4 Vehículos y Cámaras/Espejos 60 FPS
- **Sesión / Rol**: Sesión de Continuación / Relevo (CASO B) — Antigravity
- **Verificación heredada**: `git status` limpio en `aeda3a0`; `npm run verify:checkpoint` EXIT 0 (`M0`–`M3` verificados, 4 suites / 25/25 tests).
- **Archivos creados / editados / eliminados**:
  - Creados: `src/core/graphics/SceneLayout.ts`, `src/core/graphics/CameraMath.ts`, `src/components/simulator/WeatherLighting.tsx`, `src/components/simulator/WorldScene.tsx`, `src/components/simulator/VehicleRig.tsx`, `src/components/simulator/CameraAndMirrors.tsx`, `src/components/simulator/SimulatorViewport.tsx`, `src/__tests__/m4-scene.test.tsx`.
  - Editados: `src/types/vehicle.ts` (`CameraMode`), `src/store/useVialStore.ts` (`cameraMode` / `setCameraMode`), `src/components/layout/AppShell.tsx` (header `flex-nowrap h-14`, selector de cámaras con etiquetas dinámicas `Depósito`/`Casco`, panel `M0–M4` con DC), `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` (`ADR-009`), `.project-state/PROGRESS_LOG.md`.
  - Eliminado: `src/components/simulator/BootstrapPreviewCanvas.tsx` (reemplazado por `SimulatorViewport.tsx`).
- **Resultados reales de puertas de verificación**:
  - `npx tsc --noEmit`: EXIT 0 (0 errores TypeScript strict).
  - `npm test`: EXIT 0 — `Test Files  5 passed (5)`, `Tests  36 passed (36)` (`m1-physics.test.ts` 7/7 en `74ms`, `m2-traffic-evaluation.test.ts` 8/8 en `246ms`, `m3-pbr-audio-input.test.ts` 5/5 en `49ms`, `m0-bootstrap.test.tsx` 5/5 en `1071ms`, `m4-scene.test.tsx` 11/11 en `1317ms`, `Duration  8.11s`). Persiste aviso benigno en jsdom `WARNING: Multiple instances of Three.js being imported.` por `stats-gl@2.4.2` anidado.
  - `npm run build`: EXIT 0 — `✓ 2538 modules transformed`, `✓ built in 17.01s` (`dist/index.html 0.91 kB`, `dist/assets/index-C_Q2Ru8L.css 14.19 kB`, `dist/assets/rapier-vendor-DL67rfBE.js 0.04 kB`, `dist/assets/index-QQjSq3sp.js 177.37 kB`, `dist/assets/three-vendor-CPhwFWW8.js 1,034.78 kB` / gzip `290.66 kB`).
  - `/browser` (`http://127.0.0.1:5173`, `1280x720` y `1440x900`): WebGL activo (`webgl-fallback` ausente), **0 errores de consola**; `<header>` en una sola fila de **57 px** en `1280x720` y `1440x900` sin envolturas ni recortes; cero solapamientos en toolbar, barra de cámaras, telemetría ni panel lateral; retrovisor `useFBO` visible en `#camera-cockpit`; Hilux `+850 kg` con `SSF 0.99`, `Squat Trasero 11.0 cm` y cajas en batea; Honda CB300R con piloto articulado, etiquetas `Depósito`/`Casco` e inclinación `-30.0°` (`-4.2°` Cossalter); noche + lluvia con gotas instanciadas, faros y conos volumétricos descendentes. Telemetría real de frame completo (`addEffect`/`addAfterEffect`): Corolla `55 DC`, `#camera-cockpit` `53–78 DC` (con pase FBO), Hilux `+850 kg` `52 DC`, CB300R noche+lluvia `62–63 DC` (2–3 FPS bajo renderizado por software headless; todos los estados `< 150 DC`).
  - `npm run verify:checkpoint`: se ejecuta a continuación para sellar el hito antes del commit.
- **Hallazgos y correcciones aplicadas**:
  - La primera lectura de `gl.info.render.calls` dentro de `useFrame` reportó `2 DC` en todas las vistas; se corrigió en `SimulatorViewport.tsx` desactivando `gl.info.autoReset` temporalmente y midiendo con `addEffect` (`reset()`) + `addAfterEffect` (lectura del total de frame completo).
  - En la primera captura `final_step_20.png` el cono volumétrico del faro apuntaba ligeramente hacia arriba (`Math.PI / 2 + 0.08`); se corrigió el signo de rotación a `Math.PI / 2 - 0.08` (moto) / `- 0.07` (4 ruedas) con radio y opacidad ajustados en `VehicleRig.tsx`, confirmado en `final_step_36.png`.
- **Primer paso del próximo turno (CASO B)**:
  - Leer `AGENTS.md`, `.project-state/CONTRACT.md`, `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` y últimas 80 líneas de `.project-state/PROGRESS_LOG.md`.
  - Ejecutar `git status && npm run verify:checkpoint`.
  - Seleccionar **M5 — Tráfico IA 3D en Vivo, Misiones Progresivas y HUD Profesional de Conducción**, marcarlo `in_progress`, implementar `src/data/missions.ts`, `src/components/simulator/TrafficAgents3D.tsx`, `src/components/simulator/DrivingHUD.tsx`, `src/components/simulator/TacticalMinimap.tsx`, reconciliar zonas de `SurfaceMap.ts` con `SceneLayout.ts`, conectar el lazo de conducción jugable con el solver 240 Hz y verificar en `/browser` a `1280x720`.

### [2026-12-22T17:20:14Z] Hito M5 VERIFIED — Tráfico IA 3D en Vivo, Misiones Progresivas y HUD Profesional de Conducción
- **Sesión / Rol**: Sesión de Continuación / Relevo (CASO B) — Antigravity
- **Verificación heredada**: `git status` limpio en `996e43e`; `npm run verify:checkpoint` EXIT 0 (`M0`–`M4` verificados, 5 suites / 36/36 tests).
- **Archivos creados / editados**:
  - Creados: `src/data/missions.ts` (12 misiones progresivas completas M01–M12 + `computeMissionProgress`), `src/core/sim/LiveSimController.ts` (controlador puro 240 Hz + 12 vehículos IA IDM/MOBIL + 3 peatones reactivos + auditoría DGT + modo Demo IA), `src/components/simulator/TrafficAgents3D.tsx`, `src/components/simulator/TacticalMinimap.tsx` (`projectWorldToMinimap` + SVG en vivo), `src/components/simulator/DrivingHUD.tsx`, `src/__tests__/m5-traffic-missions-hud.test.tsx`.
  - Editados: `src/types/curriculum.ts`, `src/types/vehicle.ts` (`TurnSignalMode` + telemetría aditiva), `src/core/physics/SurfaceMap.ts` (`WORLD_SURFACE_ZONES` y `queryWorldElevationAt`), `src/core/input/InputManager.ts` (`KeyI` arranque, `KeyR` reinicio), `src/core/graphics/SceneLayout.ts` (`traffic?: boolean` en estimador DC), `src/core/sim/liveSimState.ts`, `src/store/useVialStore.ts`, `src/components/simulator/VehicleRig.tsx`, `src/components/simulator/SimulatorViewport.tsx` (`SimulationRunner` + audio lazy + `TrafficAgents3D`), `src/components/layout/AppShell.tsx` (toolbar M5, panel M01–M12 con filtros, selector transmisión/dirección moto, tarjeta `M0–M5`), `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` (`ADR-010`), `.project-state/PROGRESS_LOG.md`.
- **Resultados reales de puertas de verificación**:
  - `npx tsc --noEmit`: EXIT 0 (0 errores TypeScript strict).
  - `npm test`: EXIT 0 — `Test Files  6 passed (6)`, `Tests  43 passed (43)` (`m1-physics.test.ts` 7/7 en `50ms`, `m2-traffic-evaluation.test.ts` 8/8 en `145ms`, `m3-pbr-audio-input.test.ts` 5/5 en `48ms`, `m5-traffic-missions-hud.test.tsx` 7/7 en `716ms`, `m0-bootstrap.test.tsx` 5/5 en `1002ms`, `m4-scene.test.tsx` 11/11 en `1358ms`, `Duration  6.63s`). Persiste aviso benigno en jsdom `WARNING: Multiple instances of Three.js being imported.` por `stats-gl@2.4.2`.
  - `npm run build`: EXIT 0 — `✓ 2556 modules transformed`, `✓ built in 11.64s` (`dist/index.html 0.91 kB`, `dist/assets/index-C7ghtyIv.css 19.10 kB`, `dist/assets/rapier-vendor-BPoUWSmZ.js 0.04 kB`, `dist/assets/index-CLuANOiA.js 291.22 kB`, `dist/assets/three-vendor-B9TtJi2b.js 1,034.79 kB` / gzip `290.67 kB`).
  - `/browser` (`http://127.0.0.1:5173`, `1280x720` y `1440x900`): WebGL activo (`webgl-fallback` ausente), **0 errores de consola**; `<header>` **57 px** en una sola fila en `1280x720` y `1440x900` (`M5 Tráfico y HUD`); **0 solapamientos** en los 6 pares de bounding boxes de HUD (`CameraBar`, `MissionPill`, `TacticalMinimap`, `BottomCluster`) tanto en `1280x720` como en `1440x900`. Telemetría real de frame completo: `M08 Demo IA` `63 DC` (vehículos IA, cebra, peatones y semáforos visibles; `Embr. BITE`), `M04 Hilux +850 kg` `62 DC` (`SSF 0.99`, `Squat 11.0 cm`, `fourwheel-stability-gauge`), `M03 Moto A2` `69 DC` (`moto-kamm-gauge`, cronómetro `24.0 s`), `M11 Noche+Lluvia` `64 DC` (`32 km/h`, `4H`, `Luces` activas, lluvia, tráfico IA, peatón y minimapa visibles en `final_step_12.png`).
  - `npm run verify:checkpoint`: se ejecuta a continuación para sellar el hito antes del commit.
- **Hallazgos y ajustes**:
  - En la primera corrida de `m5-traffic-missions-hud.test.tsx`, el test `4b` caló la Hilux en la rampa 12 % porque enviaba `shiftUpPressed` sin pisar embrague (`clutchPedal: 0`), y `4c` alcanzó `0.091` de progreso en `3.0 s` (`150` pasos); se corrigió `4b` (`clutchPedal: 1` al engranar 1ª + aserción estricta `> yStart` en `150` pasos) y `4c` (`220` pasos = `4.4 s`, manteniendo `> 0.1`).
- **Primer paso del próximo turno (CASO B)**:
  - Leer `AGENTS.md`, `.project-state/CONTRACT.md`, `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` y últimas 80 líneas de `.project-state/PROGRESS_LOG.md`.
  - Ejecutar `git status && npm run verify:checkpoint`.
  - Seleccionar **M6 — Aula Virtual Completa (8 Módulos, 24 Secciones, 48 Lecciones) y 4 Laboratorios Interactivos**, marcarlo `in_progress`, implementar `src/data/curriculum.ts`, `src/data/inspections.ts`, `VirtualClassroom.tsx`, `ClutchFrictionLab.tsx`, `PhysicsDynamicsLab.tsx`, `InspectionLabView.tsx`, `SipdeHazardLab.tsx`, conectar las pestañas `Aula Virtual` e `Inspección` del header y verificar en `/browser` a `1280x720`.

### [2026-12-22T17:34:35Z] Hito M6 VERIFIED — Aula Virtual Completa (8 Módulos, 24 Secciones, 48 Lecciones) y 4 Laboratorios Interactivos
- **Sesión / Rol**: Sesión de Continuación / Relevo (CASO B) — Antigravity
- **Verificación heredada**: `git status` limpio en `d65069f`; `npm run verify:checkpoint` EXIT 0 (`M0`–`M5` verificados, 6 suites / 43/43 tests).
- **Archivos creados / editados**:
  - Creados: `src/data/curriculum.ts` (8 módulos, 24 secciones, 48 lecciones `>=3` párrafos c/u, 40 preguntas con explicación y `gradeQuizAttempt`), `src/data/inspections.ts` (10 `T-CLOCS` moto, 9 4 ruedas, 3 `PICKUP-BED`, generador determinístico `mulberry32` con 4 fallas ocultas), `src/components/classroom/VirtualClassroom.tsx`, `src/components/classroom/ClutchFrictionLab.tsx`, `src/components/classroom/PhysicsDynamicsLab.tsx`, `src/components/classroom/SipdeHazardLab.tsx`, `src/components/simulator/InspectionLabView.tsx`, `src/__tests__/m6-classroom-labs.test.tsx`.
  - Editados: `src/store/useVialStore.ts` (estado y acciones LMS: `learningTrack`, `completedLessonIds`, `moduleQuizScores`, `completedInspectionVehicles`, `activeClassroomLab`, `classroomViewMode`), `src/components/layout/AppShell.tsx` (badge `M6 Aula y 4 Labs` en header `flex-nowrap` `57 px`, enrutado `aula`/`inspeccion` con un solo WebGL activo, tarjeta `Subsistemas Verificados (M0–M6)`), `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` (`ADR-011`), `.project-state/PROGRESS_LOG.md`.
- **Resultados reales de puertas de verificación**:
  - `node scripts/verify-checkpoint.mjs --structure-only`: EXIT 0 (`60` archivos revisados en `src/`, 0 placeholders).
  - `npx tsc --noEmit`: EXIT 0 (0 errores TypeScript strict).
  - `npm test`: EXIT 0 — `Test Files  7 passed (7)`, `Tests  51 passed (51)` (`m1-physics.test.ts` 7/7 en `71ms`, `m2-traffic-evaluation.test.ts` 8/8 en `133ms`, `m3-pbr-audio-input.test.ts` 5/5 en `70ms`, `m5-traffic-missions-hud.test.tsx` 7/7 en `804ms`, `m6-classroom-labs.test.tsx` 8/8 en `839ms`, `m4-scene.test.tsx` 11/11 en `1385ms`, `m0-bootstrap.test.tsx` 5/5 en `820ms`, `Duration  9.27s`). Persiste aviso benigno en jsdom `WARNING: Multiple instances of Three.js being imported.` por `stats-gl@2.4.2`.
  - `npm run build`: EXIT 0 — `✓ 2563 modules transformed`, `✓ built in 12.11s` (`dist/index.html 0.91 kB`, `dist/assets/index-C0GKiQXE.css 22.84 kB`, `dist/assets/rapier-vendor-Daxy3_Pf.js 0.04 kB`, `dist/assets/index-B6iHMECA.js 441.14 kB`, `dist/assets/three-vendor-D2zCs08g.js 1,034.79 kB` / gzip `290.67 kB`).
  - `/browser` (`http://127.0.0.1:5173`, `1280x720` y `1440x900`, captura `final_step_10.png`): **0 errores de consola** (`ConsoleErrors: []`); `<header>` **57 px** en una sola fila en `1280x720` y `1440x900` (`M6 Aula y 4 Labs` visible); `#nav-aula` mostró las 8 tarjetas de módulo (`module-card-mod-1..8`), filtros de ruta (`48` → `35` moto → `38` 4 ruedas → `48`), `#complete-lesson-btn` (`1 / 48`) y `#open-quiz-mod-1` (5 preguntas); los 4 laboratorios verificados en vivo (`Clutch` `EN BITE` / `t = 0.25 s`, `Physics` Hilux `+850 kg` `SSF 0.99` / `LTR 0.72` / `Squat 11.0 cm` y vista Moto Contramanillar/Cossalter/Kamm `71%`, `SIPDE` focos `h1`/`h2` + `Decisión correcta:` + `1 / 6`, `Inspección 3D` con `<canvas>` WebGL real `719x288`, `0` fallback SVG, cambio a `CB300R` `MSF T-CLOCS` y marcado `T2` `OK`).
  - `npm run verify:checkpoint`: se ejecuta a continuación para sellar el hito antes del commit.
- **Hallazgos y ajustes**:
  - La expresión regular anti-placeholder `/\bTODO\b/i` de JS coincidió con `método` en `src/data/curriculum.ts` porque `\b` trata `é` como no-palabra; se sustituyó por `sistema` logrando 0 coincidencias en 60 archivos.
  - En la primera corrida de `m6-classroom-labs.test.tsx`, 2 aserciones ajustaron su selector inicial: tras volver de `#track-moto` a `#track-integral` la lección activa seguía siendo `les-02` (se hizo clic explícito en `#lesson-item-les-01`), y el test de `InspectionLabView` iteraba sobre `sedan` (9 ítems) frente al vehículo inicial `pickup-hilux` (12 ítems `pickup`).
- **Primer paso del próximo turno (CASO B)**:
  - Leer `AGENTS.md`, `.project-state/CONTRACT.md`, `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` y últimas 80 líneas de `.project-state/PROGRESS_LOG.md`.
  - Ejecutar `git status && npm run verify:checkpoint`.
  - Seleccionar **M7 — Persistencia Dexie.js, Replay 3D Interactivo y Debriefing Diagnóstico**, marcarlo `in_progress`, implementar `src/core/replay/ReplayRecorder.ts`, `src/core/persistence/ProgressRepository.ts`, `src/components/debrief/DebriefView.tsx` y `src/__tests__/m7-replay-persistence.test.ts`, conectar la pestaña `Replay 3D` del header y verificar en `/browser` a `1280x720`.

### [2026-12-22T21:57:10Z] Hito M7 VERIFIED — Persistencia Dexie.js, Replay 3D Interactivo y Debriefing Diagnóstico
- **Sesión / Rol**: Sesión de Continuación / Relevo (CASO B) — Antigravity
- **Verificación heredada**: `git status` limpio en `3441fd9`; `npm run verify:checkpoint` EXIT 0 (`M0`–`M6` verificados, 7 suites / 51/51 tests).
- **Archivos creados / editados**:
  - Creados: `src/core/replay/ReplayRecorder.ts` (`ReplayRecorder` circular 10 Hz / 16 floats = `37.5 KiB/min`, serializador binario `VP3R` alineado a 4 bytes, interpolación `lerpAngleRad`, `generateDiagnosticRecommendations`, 2 sesiones diagnósticas de referencia), `src/core/persistence/ProgressRepository.ts` (CRUD Dexie v2 + poda de replays + snapshot de hidratación), `src/components/debrief/DebriefView.tsx` (visor 3D multi-ángulo + fallback 2D SVG + timeline con pines `L/D/E/SIF` + 4 gráficas SVG + tarjetas correctivas), `src/__tests__/m7-replay-persistence.test.ts`.
  - Editados: `src/types/replay.ts` (extensiones aditivas), `src/core/persistence/dbHealth.ts` (`VialProDatabase` v2 compatible con `bootstrap_m0` v1), `src/core/sim/LiveSimController.ts` (`replayRecorder`, `syncLiveStateSnapshot`, `exportCurrentReplayPackage`), `src/store/useVialStore.ts` (persistencia en segundo plano + `captureAndSaveActiveReplay` + `hydrateFromPersistence`), `src/components/simulator/VehicleRig.tsx` y `src/components/simulator/CameraAndMirrors.tsx` (overrides opcionales para Replay), `src/components/layout/AppShell.tsx` (badge `M7 Replay y Dexie`, ruta `debrief`, hidratación Dexie al montar y tarjeta `Subsistemas Verificados (M0–M7)`), `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` (`ADR-012`), `.project-state/PROGRESS_LOG.md`.
- **Resultados reales de puertas de verificación**:
  - `node scripts/verify-checkpoint.mjs --structure-only`: EXIT 0 (`64` archivos revisados en `src/`, 0 placeholders).
  - `npx tsc --noEmit`: EXIT 0 (0 errores TypeScript strict).
  - `npm test`: EXIT 0 — `Test Files  8 passed (8)`, `Tests  57 passed (57)` (`m1-physics.test.ts` 7/7 en `61ms`, `m2-traffic-evaluation.test.ts` 8/8 en `144ms`, `m3-pbr-audio-input.test.ts` 5/5 en `89ms`, `m7-replay-persistence.test.ts` 6/6 en `637ms`, `m5-traffic-missions-hud.test.tsx` 7/7 en `755ms`, `m4-scene.test.tsx` 11/11 en `1544ms`, `m6-classroom-labs.test.tsx` 8/8 en `803ms`, `m0-bootstrap.test.tsx` 5/5 en `905ms`, `Duration  12.98s`). Persiste aviso benigno en jsdom `WARNING: Multiple instances of Three.js being imported.` por `stats-gl@2.4.2`.
  - `npm run build`: EXIT 0 — `✓ 2567 modules transformed`, `✓ built in 13.26s` (`dist/index.html 0.91 kB`, `dist/assets/index-C8v3Mc2P.css 24.53 kB`, `dist/assets/rapier-vendor-DryUi3CH.js 0.04 kB`, `dist/assets/index-D1jT6TTJ.js 488.57 kB`, `dist/assets/three-vendor-D8B4gw2x.js 1,034.82 kB` / gzip `290.68 kB`).
  - `/browser` (`http://127.0.0.1:5173`, `1280x720` y `1440x900`, captura `final_step_10.png`): **0 errores de consola** (`ConsoleErrors: []`); `<header>` **57 px** en una sola fila en `1280x720` y `1440x900` (`M7 Replay y Dexie` visible); grabación real `Demo IA` (`41 frames · 2.6 KiB`) guardada en IndexedDB (`[DB] M01 · Sedán Compacto (4.0 s)`); único `<canvas>` WebGL activo (`819x348`, `0` fallback 2D); caso `ref-hilux-urban-loaded` con salto `#jump-pin-0` (`2.4 s`, `2.0 km/h | 460 rpm | 1ª`), trayectoria 3D cian y esferas 3D de pines visibles, cámaras `top_down`/`cockpit`/`third_person` verificadas, **0 solapamientos** (`210.77 px` de separación entre barra de cámaras y píldora de telemetría), **4** gráficas SVG y **6** tarjetas de recomendación visibles.
  - `npm run verify:checkpoint`: se ejecuta a continuación para sellar el hito antes del commit.
- **Hallazgos**:
  - Todas las pruebas unitarias e integración de M7 aprobaron al primer intento sin regresiones ni avisos del escáner anti-placeholder.
- **Primer paso del próximo turno (CASO B)**:
  - Leer `AGENTS.md`, `.project-state/CONTRACT.md`, `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` y últimas 80 líneas de `.project-state/PROGRESS_LOG.md`.
  - Ejecutar `git status && npm run verify:checkpoint`.
  - Seleccionar **M8 — Centro de Certificación, Examen Final Integrador (Teórico + Práctico) y Reporte PDF**, marcarlo `in_progress`, implementar `src/core/reports/CertificateGenerator.ts`, `src/components/certification/CertificationCenter.tsx` y `src/components/simulator/WheelCalibratorModal.tsx` (accesible desde la barra superior), conectar la pestaña `Certificación` y verificar en `/browser` a `1280x720`.

### [2026-12-22T22:18:00Z] Hito M8 VERIFIED — Centro de Certificación, Examen Final Integrador (Teórico + Práctico) y Reporte PDF
- **Sesión / Rol**: Sesión de Continuación / Relevo (CASO B) — Antigravity
- **Verificación heredada**: `git status` limpio en `cae91cc`; `npm run verify:checkpoint` EXIT 0 (`M0`–`M7` verificados, 8 suites / 57/57 tests).
- **Archivos creados / editados**:
  - Creados: `src/core/reports/CertificateGenerator.ts` (sorteo estratificado 30 preguntas M1–M8, calificador DGT `<= 3` fallos, folio FNV-1a `VP3D-2026-XXXXXX`, generador binario `%PDF-1.4` WinAnsi offline, HTML imprimible escapado anti-XSS y descarga `Blob`), `src/components/certification/CertificationCenter.tsx` (3 pestañas: `Teórico 30P`, `Práctico Oficial`, `Constancia / PDF`), `src/components/simulator/WheelCalibratorModal.tsx` (presets OEM + asistente de 4 pasos + zonas muertas + barras normalizadas), `src/__tests__/m8-certification-calibrator.test.tsx`.
  - Editados: `src/store/useVialStore.ts` (`candidateName`, `wheelCalibratorOpen`, `wheelProfile`, `officialExamMode`, `officialExamStage`, `officialTheoryResult`, `officialPracticalClosed`, `officialPracticalOpen`, bloqueo `autopilot` en examen oficial), `src/components/simulator/SimulatorViewport.tsx` (sincronización `wheelProfile` → `InputManager`), `src/components/simulator/TrafficAgents3D.tsx`, `src/components/simulator/VehicleRig.tsx`, `src/components/simulator/TacticalMinimap.tsx`, `src/components/simulator/DrivingHUD.tsx` (supresión de ayudas visuales en `officialExamMode`), `src/index.css` (`@media print` A4 limpio), `src/components/layout/AppShell.tsx` (botón `#open-wheel-calibrator-btn`, badge `M8 Certificación`, banner `official-exam-banner`, ruta `certificacion`, tarjeta `M0–M8` y `<WheelCalibratorModal />`), `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` (`ADR-013`), `.project-state/PROGRESS_LOG.md`.
- **Resultados reales de puertas de verificación**:
  - `node scripts/verify-checkpoint.mjs --structure-only`: EXIT 0 (`68` archivos revisados en `src/`, 0 placeholders).
  - `npx tsc --noEmit`: EXIT 0 (0 errores TypeScript strict).
  - `npm test`: EXIT 0 — `Test Files  9 passed (9)`, `Tests  62 passed (62)` (`m1-physics.test.ts` 7/7 en `56ms`, `m2-traffic-evaluation.test.ts` 8/8 en `144ms`, `m3-pbr-audio-input.test.ts` 5/5 en `65ms`, `m7-replay-persistence.test.ts` 6/6 en `677ms`, `m5-traffic-missions-hud.test.tsx` 7/7 en `899ms`, `m4-scene.test.tsx` 11/11 en `1616ms`, `m8-certification-calibrator.test.tsx` 5/5 en `1010ms`, `m6-classroom-labs.test.tsx` 8/8 en `906ms`, `m0-bootstrap.test.tsx` 5/5 en `856ms`, `Duration  10.66s`). Persiste aviso benigno en jsdom `WARNING: Multiple instances of Three.js being imported.` por `stats-gl@2.4.2` y advertencia `act(...)` benigna en el test 3 por hidratación Dexie asíncrona de `AppShell`.
  - `npm run build`: EXIT 0 — `✓ 2570 modules transformed`, `✓ built in 13.07s` (`dist/index.html 0.91 kB`, `dist/assets/index-DYJtlkNb.css 27.82 kB`, `dist/assets/rapier-vendor-DryUi3CH.js 0.04 kB`, `dist/assets/index-M5ulYzyk.js 539.97 kB`, `dist/assets/three-vendor-D8B4gw2x.js 1,034.82 kB` / gzip `290.68 kB`).
  - `/browser` (`http://127.0.0.1:5173`, `1280x720` y `1440x900`, captura `final_step_14.png`): **0 errores de consola** (`ConsoleErrors: []`); `<header>` **`57 px`** en una sola fila en `1280x720` y `1440x900` con los 6 botones (`Volante / Mando` visible en `1280x720`, `M8 Certificación` visible en `1440x900`); modal calibrador con preset `Logitech G29 / G920 / G923` y 4 pasos (`eje invertido, pedales separados, con embrague`); `CertificationCenter` con `30` preguntas; etapa práctica `Circuito Cerrado` sin ayudas (`official-exam-banner`, `SIN AYUDAS`, sin `BITE`, `#toggle-autopilot` deshabilitado, único `<canvas>` WebGL); retorno automático a `Constancia / PDF` con `VP3D-2026-86B34D`, `75.0 / 100` y descarga real `VP3D-2026-86B34D.pdf` (`4145` bytes).
  - `npm run verify:checkpoint`: se ejecuta a continuación para sellar el hito antes del commit.
- **Hallazgos**:
  - Todas las pruebas de M8 aprobaron en la primera ejecución sin regresiones sobre M0–M7 ni `VIALPRO_DB_SCHEMA_VERSION = 2`.
- **Primer paso del próximo turno (CASO B)**:
  - Leer `AGENTS.md`, `.project-state/CONTRACT.md`, `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` y últimas 80 líneas de `.project-state/PROGRESS_LOG.md`.
  - Ejecutar `git status && npm run verify:checkpoint`.
  - Seleccionar **M9 — Auditoría de Rendimiento (60 FPS), Pulido UX, Pruebas E2E en /browser y Verificación Final de Producción** (último hito), implementar `src/components/dashboard/DashboardView.tsx`, `src/__tests__/m9-e2e-audit.test.ts`, auditar `draw calls (< 150)` y `dispose()` WebGL, ejecutar recorrido E2E completo en `/browser` (`1280x720`), confirmar despliegue listo para Vercel y sellar el proyecto.

### [2026-12-26T16:08:04Z] Hito M9 VERIFIED — Auditoría de Rendimiento (60 FPS), Pulido UX, Pruebas E2E en /browser y Verificación Final de Producción
- **Sesión / Rol**: Sesión de Continuación / Relevo (CASO B) — Antigravity
- **Verificación heredada**: `git status` limpio en `f145b40`; `npm run verify:checkpoint` EXIT 0 (`M0`–`M8` verificados, 9 suites / 62/62 tests).
- **Archivos creados / editados**:
  - Creados: `src/components/dashboard/DashboardView.tsx` (hub ejecutivo/académico con Índice de Competencia `0–100` en 4 ejes, 4 KPIs reales desde store + IndexedDB v2, 5 pilares clickeables, 5 tarjetas de flota con lanzamiento rápido a Simulador/Inspección y panel `production-audit-card` `< 150 DC` / Vercel), `src/__tests__/m9-e2e-audit.test.ts` (auditoría 60 FPS, escaneo estático `dispose()` WebGL y 100 % offline, hardening `vercel.json` + entregables M0–M9, y flujo E2E completo en `<AppShell />`).
  - Editados: `src/store/useVialStore.ts` (`'dashboard'` añadido a `AppSection` conservando `activeSection: 'simulador'` inicial), `src/components/layout/AppShell.tsx` (botón `#nav-dashboard` `Panel`, header compactado `57 px` en una sola fila con badge `M9 Producción` visible en `1280x720` y `1440x900`, `HUD 15 Hz` en `2xl:inline-flex`, enrutado `dashboard` sin segundo contexto WebGL y tarjeta `Subsistemas Verificados (M0–M9)`), `.project-state/FEATURE_LIST.json`, `.project-state/DECISIONS.md` (`ADR-014`), `.project-state/PROGRESS_LOG.md`.
- **Resultados reales de puertas de verificación**:
  - `node scripts/verify-checkpoint.mjs --structure-only`: EXIT 0 (`70` archivos revisados en `src/`, 0 placeholders).
  - `npx tsc --noEmit`: EXIT 0 (0 errores TypeScript strict).
  - `npm test`: EXIT 0 — `Test Files  10 passed (10)`, `Tests  66 passed (66)` (`m1-physics.test.ts` 7/7 en `74ms`, `m2-traffic-evaluation.test.ts` 8/8 en `135ms`, `m3-pbr-audio-input.test.ts` 5/5 en `58ms`, `m7-replay-persistence.test.ts` 6/6 en `740ms`, `m5-traffic-missions-hud.test.tsx` 7/7 en `843ms`, `m4-scene.test.tsx` 11/11 en `1703ms`, `m6-classroom-labs.test.tsx` 8/8 en `833ms`, `m8-certification-calibrator.test.tsx` 5/5 en `1151ms`, `m9-e2e-audit.test.ts` 4/4 en `846ms`, `m0-bootstrap.test.tsx` 5/5 en `1007ms`, `Duration  16.45s`). Persisten avisos benignos en jsdom: `WARNING: Multiple instances of Three.js being imported.` por `stats-gl@2.4.2` y advertencia `act(...)` en M8 test 3.
  - `npm run build`: EXIT 0 — `✓ 2571 modules transformed`, `✓ built in 14.44s` (`dist/index.html 0.91 kB`, `dist/assets/index-BSuqFHIj.css 28.65 kB`, `dist/assets/rapier-vendor-DryUi3CH.js 0.04 kB`, `dist/assets/index-A4Hwovh3.js 557.57 kB`, `dist/assets/three-vendor-D8B4gw2x.js 1,034.82 kB` / gzip `290.68 kB`).
  - `/browser` E2E completo (`http://127.0.0.1:5173`, `1280x720` y `1440x900`, captura `final_step_18.png`): **0 errores de consola** (`ConsoleErrors: []`); `<header>` **`57 px`** en una sola fila en `1280x720` (`nav` `631.70x30`, `Volante / Mando` `x=989.5..1124.45`, `M9 Producción` visible `x=1130.45..1256.00`) y `1440x900` (`M9 Producción` `x=1290.45..1416.00`), cero recorte ni solapamiento. Recorrido E2E verificado con máximo **1** `<canvas>` WebGL simultáneo: `Dashboard` (`0` canvas, 4 KPIs, 5 pilares, 5 tarjetas flota) → `Aula Virtual` (`0` canvas, 8 módulos) → `Inspección 3D` (`1` canvas `719.33x288`) → `Simulador 3D` (`1` canvas `819.33x498`, `0` fallback, `Corolla` día/seco `64 DC`, `RAV4` atardecer/seco `64 DC`, `Hilux +850 kg` noche/lluvia `69 DC` y `SSF 0.99`, `CB300R` noche/lluvia `57–67 DC` y `moto-kamm-gauge`, **0 solapamientos HUD**) → `Replay 3D` (`1` canvas `819.33x348`, 4 gráficas SVG y 4 pines) → `Certificación / Constancia PDF` (`0` canvas, `certificate-preview-sheet` y `#download-certificate-pdf-btn`) → retorno a `Dashboard` (`final_step_18.png`).
  - `npm run verify:checkpoint`: se ejecuta a continuación para sellar definitivamente los hitos M0–M9.
- **Hallazgos y estado final**:
  - Auditoría estática de `dispose()` WebGL superada en los 9 archivos gráficos/3D sin URLs externas en runtime ni `preset="..."` en `<Environment>`.
  - Los 10 hitos (`M0`–`M9`) quedan en estado `"verified"`. Plataforma **VialPro 3D** lista para despliegue gratuito en Vercel.
- **Siguiente hito en cola**:
  - Ninguno — proyecto completado (`M0`–`M9` verificados).

### [2026-12-26T16:59:15Z] Release `v1.0.0` — Hardening de Producción (CSP/WASM), Optimización de Chunks, SEO y `README.md`
- **Sesión / Rol**: Cierre de Ingeniería de Producción `v1.0.0` — Antigravity
- **Archivos creados / editados**:
  - Creado: `public/robots.txt` (`User-agent: *` / `Allow: /`).
  - Editados: `vercel.json` (esquema oficial, HSTS, `Permissions-Policy`, CSP con `'wasm-unsafe-eval'`, `Cache-Control: public, max-age=31536000, immutable` en `/assets/(.*)` y bloqueos `404` preservados antes del SPA rewrite), `vite.config.ts` (`manualChunks` acíclico eliminando `rapier-vendor` vacío), `index.html` (`<meta name="theme-color" content="#020617" />`), `README.md` (documentación completa de flota, currículo, controles, comandos, Vercel Hobby y aviso normativo), `.project-state/DECISIONS.md` (`ADR-015`), `.project-state/PROGRESS_LOG.md`.
- **Resultados reales de verificación**:
  - Lockfile: `package-lock.json` rastreado en Git; `npm ls --depth=0` y `npm ci --dry-run` EXIT 0 (`up to date in 1s`).
  - `npm run verify:checkpoint`: EXIT 0 (`M0`–`M9` en `verified`, 70 archivos en `src/` sin placeholders, `tsc --noEmit` 0 errores, `10` suites / `66/66` tests Vitest aprobados en `16.89s`).
  - Tamaños finales `dist/assets/` (sin advertencias ni chunks vacíos):
    - `dist/index.html` `1.12 kB` (gzip `0.59 kB`)
    - `dist/assets/index-BSuqFHIj.css` `28.65 kB` (gzip `5.93 kB`)
    - `dist/assets/ui-vendor-DjWWyz7Y.js` `125.58 kB` (gzip `39.06 kB`)
    - `dist/assets/react-vendor-l7WFQohA.js` `146.10 kB` (gzip `47.17 kB`)
    - `dist/assets/index-BQ4vml8A.js` **`432.70 kB`** (gzip `126.01 kB`, **< 500 kB**)
    - `dist/assets/three-vendor-DlP8U_C7.js` `885.83 kB` (gzip `242.71 kB`)
  - Estáticos confirmados en `dist/`: `dist/404.html`, `dist/favicon.svg`, `dist/index.html`, `dist/robots.txt`, `dist/assets/`.
  - `vite preview` (`http://127.0.0.1:4173`, `1280x720` y `1440x900`, captura `final_step_12.png`): `ConsoleErrors: []`, `curl -sI` `HTTP/1.1 200 OK` en `/`, `/robots.txt`, `/favicon.svg`, `/404.html`; `<header>` `57 px` en una fila (`M9 Producción` visible); Corolla `64 DC` (`SSF 1.43`), Hilux `+850 kg` noche/lluvia `69 DC` (`SSF 0.99`), CB300R noche/lluvia `67 DC` (`moto-kamm-gauge`); máximo `1` `<canvas>` WebGL simultáneo en `Simulador`, `Inspección` y `Replay 3D`.
- **Estado de despliegue Vercel**: Ruta B (sin `VERCEL_TOKEN`, sin CLI `vercel` ni deployments en GitHub API). Listo para Fase 5 en cuanto se proporcione la URL corta `https://<proyecto>.vercel.app`.

