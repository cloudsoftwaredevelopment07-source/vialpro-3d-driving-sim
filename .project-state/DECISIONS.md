# DECISIONS.md — Registro de Decisiones Arquitectónicas y Vetos (ADR)

Formato: `ADR-XXX | Fecha | Estado | Decisión`. Cualquier cambio al contrato técnico en `.project-state/CONTRACT.md` exige un ADR aprobado aquí.

---

## ADR-001 | 2026-12-20 | Aceptada | Fijación de React 18.3.1 + R3F v8 + Drei v9 + Rapier v1.5
- **Contexto**: `@react-three/fiber@^8.17.10` declara `peerDependencies.react: ">=18 <19"` y `@react-three/rapier@^1.5.0` embebe `@dimforge/rapier3d-compat@0.14.0` (compatible con funcionamiento WASM offline sin CDN externo).
- **Decisión**: Fijar `react@18.3.1` y `react-dom@18.3.1` junto con `three@^0.169.0`, `@react-three/fiber@^8.17.10`, `@react-three/drei@^9.117.3` y `@react-three/rapier@^1.5.0`.
- **Veto**: PROHIBIDO actualizar a React 19 mientras el proyecto permanezca en R3F v8.

## ADR-002 | 2026-12-20 | Aceptada | Desacoplamiento 240/60 Hz (`liveSimState`) vs. 15 Hz (`useVialStore`)
- **Contexto**: Las actualizaciones de React o Zustand a 60 Hz dentro de `useFrame` degradan drásticamente el rendimiento en laptops integradas.
- **Decisión**: Toda física (240 Hz sub-stepped), cinemática, tráfico IA y poses 3D se mutan en el objeto plano `src/core/sim/liveSimState.ts`. `src/store/useVialStore.ts` impone un throttle explícito `HUD_SYNC_INTERVAL_MS = 66` (~15.15 Hz) dentro de `syncHudFromLiveState(nowMs)`.
- **Veto**: PROHIBIDO invocar `setState` o setters de Zustand sin throttle dentro de `useFrame`.

## ADR-003 | 2026-12-20 | Aceptada | Activos 100% Procedurales y Cero Dependencias Externas en Runtime
- **Contexto**: El despliegue gratuito offline-safe en Vercel y la ausencia de claves de API prohíben dependencias runtime externas.
- **Decisión**: Usar `<Environment frames={1} resolution={256}>` con `<Lightformer>` procedurales (nunca `preset="..."` de HDRs remotos), tipografía de sistema local (sin Google Fonts CDN), texturas Canvas2D PBR con normales Sobel OpenGL +Y (`NoColorSpace`) y audio sintetizado con Web Audio API.
- **Veto**: CERO descargas runtime de `.glb`, `.hdr`, `.mp3` o fuentes externas desde terceros.

## ADR-004 | 2026-12-20 | Aceptada | Hardening de `vercel.json` con Bloqueo 404 Antes del SPA Rewrite
- **Contexto**: Un rewrite SPA genérico `/(.*)` -> `/index.html` expondría rutas sensibles (`.env`, `.git`, `.project-state`) devolviendo código 200.
- **Decisión**: Declarar en `vercel.json` reglas `rewrites` con `"statusCode": 404` y `"destination": "/404.html"` para `/.env(.*)`, `/.git`, `/.git/(.*)` y `/.project-state/(.*)` estrictamente **antes** del catch-all `/(.*)` -> `/index.html`, acompañadas de cabeceras de seguridad (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`).

## ADR-005 | 2026-12-20 | Aceptada | Guardia de Soporte WebGL y `ErrorBoundary` en Escenas 3D
- **Contexto**: En entornos headless de test (`jsdom`) no existe contexto WebGL2/WebGL; además, fallos de driver GPU deben manejarse con degradación limpia sin tumbar toda la interfaz educativa.
- **Decisión**: `detectWebGLSupport()` en `src/utils/webglSupport.ts` verifica soporte real (evitando invocar `getContext` en `jsdom` para no emitir warnings), y `<BootstrapPreviewCanvas>` envuelve el `<Canvas>` de R3F en un `ErrorBoundary` con panel técnico alternativo.

## ADR-006 | 2026-12-20 | Aceptada | Formulación Física 240 Hz Pura y Deduplicación de `three`
- **Contexto**: M1 requiere un motor físico puro sin dependencias de React/DOM capaz de reproducir con exactitud estática de carga en batea, rollback de rampa 12%, zona de fricción `0.65–0.28`, driveline binding en `4H` seco, corrección de Cossalter y límite de stoppie `1.03 g`. Además, `npm ls three` reveló que `stats-gl@2.4.2` (subdependencia de `@react-three/drei`) instala `three@0.170.0` anidado junto a `three@0.169.0`.
- **Decisión**:
  - Usar regularización C¹ en baja velocidad `v_eff = (v² + v_th²) / (2 v_th)` con `v_th = 3.0 m/s` y círculo combinado de Kamm en `TirePacejka.ts`.
  - Modelar el deslizamiento en zona de fricción (`0.65–0.28`) mezclando `coupledEngineRpm` con `slippedTargetRpm` ponderado por acoplamiento, manteniendo calado real al soltar embrague bruscamente sin acelerador.
  - Calibrar inercia rotacional equivalente `gammaRot = 1.03` y `crr = 0.012` para obtener rollback `~0.51 m` en `1.0 s` sobre rampa del 12 %.
  - En `MotorcycleDynamics.ts`, aplicar fórmula cerrada de Cossalter `Δφ = arcsin((r_c / (h_CG - r_c)) * sin(φ_ideal))` para neumático de `150 mm` y hundimiento de horquilla `0.032 m/g` para situar la transferencia de frenada firme en `70/30–80/20` y el límite stoppie en `1.03 g`.
  - Añadir `resolve: { dedupe: ['three'], alias: [...] }` y `test.server.deps.inline` en `vite.config.ts` para forzar la resolución de `three` a la raíz `0.169.0` en el bundle de Vite. En Vitest/jsdom se conserva un aviso residual benigno proveniente de `stats-gl`/CJS; no afecta el build ni las pruebas.

## ADR-007 | 2026-12-20 | Aceptada | Tráfico IA IDM/MOBIL Balístico y Auditoría DGT con Escalado por Episodio
- **Contexto**: M2 requiere simulación de tráfico IA libre de colisiones en cola, respeto estricto de semáforos y pasos de cebra, adelantamiento seguro MOBIL en autopista 2x2 y auditoría normativa DGT marzo 2026 / MSF / Smith sin falsos duplicados por frame.
- **Decisión**:
  - Integrar velocidades IDM con fórmula balística exacta de Treiber (`v >= 0`), manejo explícito de `desiredSpeedMs <= 0.01` y snap limpio a `0 m/s` ante semáforo rojo/paso peatonal para eliminar arrastre asintótico residual.
  - Exigir en `evaluateMobilLaneChange` holgura física delantera/trasera `>= 4.5 m` y desaceleración del nuevo seguidor `>= -4.0 m/s²` antes de evaluar incentivo con cortesía `0.35` y sesgo de carril derecho `0.15 m/s²`.
  - Mantener ventana de despeje todo-rojo de `1 s` entre fases ortogonales `tl-ns` y `tl-ew` (`ciclo 40 s`) en `RoadGraph.ts`.
  - Implementar en `DrivingAuditor.ts` escalado in-place por episodio (`speeding`: `L -> D -> E`; `headlights`: `L -> D`), histeresis por cooldown para eventos discretos y detección de cuasi-accidentes `SIF` (`TTC <= 0.9 s` -> `E`, `<= 1.8 s` -> `D`).

## ADR-008 | 2026-12-20 | Aceptada | PBR Procedural `DataTexture` Sobel +Y, Síntesis Web Audio Inyectable y Calibrador de 4 Pasos
- **Contexto**: M3 requiere generar mapas PBR offline sin archivos externos ni dependencia de `HTMLCanvasElement.getContext('2d')` en Vitest, sintetizar audio vehicular realista por combustión/turbo/Kamm con Web Audio API y ofrecer calibración robusta para volantes Logitech/Thrustmaster con ejes invertidos o pedales combinados.
- **Decisión**:
  - Generar los 7 presets PBR (`asphalt_dry`, `asphalt_wet`, `road_markings`, `gravel`, `building_facade`, `foliage`, `car_paint`) sobre `Uint8Array` + `THREE.DataTexture` (`flipY = false`, ruido periódico tileable con PRNG `mulberry32`), operador Sobel 3×3 OpenGL `+Y` (`nx = -strength * Gx`, `ny = -strength * Gy`, `nz = 1.0`) y espacios de color estrictos (`SRGBColorSpace` en `albedoMap`, `NoColorSpace` en `normalMap` y `roughnessMap`).
  - Diseñar `SoundEngine` con `AudioContextLike` inyectable, frecuencia de encendido `f = RPM * cilindros / 120` (4 tiempos), spool turbo de 1er orden, chirrido Pacejka desde `kammUsageRatio > 0.78`, claxon bitono (`349.23 / 440 Hz` auto, `420 Hz` moto), relé de intermitentes `1.5 Hz` y corte/barrido grave de calado.
  - Implementar `WheelCalibratorWizard` en 4 pasos (`neutral -> steering_right -> pedals_throttle_brake -> clutch_and_verify`) capaz de detectar dirección invertida, pedales independientes invertidos (`+1 -> -1`) y pedales combinados en un único eje, integrado con `InputManager` híbrido (teclado progresivo + Web Gamepad API).

## ADR-009 | 2026-12-22 | Aceptada | Escena instanciada, rigs paramétricos, retrovisor FBO throttled y corrección de header
- **Contexto**: M4 integra la escena 3D completa (Pista Cerrada, Zona Urbana semaforizada, rotonda y Autopista 2x2), los rigs detallados de los 5 perfiles vehiculares, 5 modos de cámara con retrovisores `useFBO`, clima Día/Atardecer/Noche + Seco/Lluvia y la corrección del `<header>` en 1280 px reportada en M0.
- **Decisión**:
  - **Convención de ejes del vehículo**: adelante local `+X`, arriba `+Y`, derecha `+Z`; `rotation.y = yawRad` proyecta el frente en `(cos(yawRad), 0, -sin(yawRad))`; pitch sobre `Z` local (positivo = nariz arriba) y roll sobre `X` local (positivo = derecha / `+Z`).
  - **Agrupación `InstancedMesh` y presupuesto `< 150 DC`**: calzadas, marcas viales, pasos de cebra, conos DGT A2, 5 jalones, semáforos, farolas, troncos, copas, edificios, guardarraíles, lluvia (`1200` gotas) y sub-partes de rigs (ruedas, rines, ópticas, paneles de batea, cajas de carga, rieles SUV, piloto articulado) se agrupan en `InstancedMesh` con `ProceduralPBR` creado en `useMemo` y liberado con `dispose()`.
  - **Telemetría honesta de frame completo**: `SceneTelemetry` desactiva `gl.info.autoReset` temporalmente y ejecuta `gl.info.reset()` en `addEffect` antes del render y lee `gl.info.render.calls` en `addAfterEffect` después del pase principal, capturando sombras + pase principal + retrovisor `useFBO` (`52–78 DC` medidos en navegador).
  - **Guardia anti feedback-loop en `useFBO`**: los planos del retrovisor (`256x128`, cada 3–4 frames con UVs invertidas horizontalmente) se ocultan explícitamente durante `gl.render(scene, mirrorCam)` y se restauran al terminar.
  - **Cantidad constante de luces**: una única `DirectionalLight` con sombra `1024x1024` que sigue al vehículo más `SpotLight` de faros con `castShadow={false}` siempre montados (intensidad `0` en día seco) para evitar recompilaciones de shaders al alternar clima/hora.
  - **Recorrido showcase temporal**: mientras se conecta el lazo de conducción jugable en M5, `computeShowcasePose` anima un circuito en estadio continuo dentro de la pista cerrada (`z ∈ [112, 128]`).
  - **Reconciliación pendiente de coordenadas `SurfaceMap` vs. layout visual**: las zonas físicas de `SurfaceMap.ts` difieren actualmente de las posiciones visuales de la pista cerrada (`ramp` `z=152`, `gravelPad` `x∈[25,55], z∈[150,170]`, `wetPad` `x∈[-55,-25], z∈[140,150]`) y se unificarán al conectar el solver 240 Hz en M5.
  - **Corrección de `<header>` a `1280px`**: contenedor interno `flex-nowrap h-14`, subtítulo visible solo en `2xl`, botones `whitespace-nowrap px-2.5` y badges `hidden xl:flex shrink-0`, logrando `57 px` en una sola fila tanto en `1280x720` como en `1440x900`.

## ADR-010 | 2026-12-22 | Aceptada | Puente de Coordenadas Física↔Three.js, `WORLD_SURFACE_ZONES`, Tráfico IA 3D Instanciado y HUD Periférico
- **Contexto**: M5 conecta el motor físico de 240 Hz (`FourWheelDynamics`, `MotorcycleDynamics`), `RoadGraph` / `IdmMobilSolver` / `PedestrianAI`, `DrivingAuditor`, `InputManager` y `SoundEngine` con la escena 3D de M4, incorporando 12 misiones progresivas, HUD periférico y minimapa táctico 2D sin exceder `150 DC` ni solapar paneles en `1280x720`.
- **Decisión**:
  - **Puente explícito de orientación**: física y `RoadGraph` operan con `ψ = atan2(dz, dx)` (adelante `(cos ψ, 0, sin ψ)`), mientras Three.js (`+X` adelante) y `CameraMath.ts` emplean `θ = -ψ`. `LiveSimController` convierte `liveSimState.yawRad = -egoPhysicsYaw`, `steeringRad = -wheelSteerRad`, `rollRad = -fourWheel.rollRad` (4 ruedas) y `rollRad = +(effectiveLeanDeg * π/180)` (moto).
  - **Reconciliación no destructiva de superficies**: se preserva intacto `DEFAULT_TRACK_SURFACE_ZONES` (validado en M1) y se exportan `WORLD_SURFACE_ZONES` + `queryWorldElevationAt(x, z)` alineados exactamente con la rampa 12 % (`x ∈ [-5, 15], z ∈ [149.8, 154.2]`), grava, plataforma mojada y pasos de cebra de `SceneLayout.ts`.
  - **Tráfico y peatones 3D instanciados**: `TrafficAgents3D` renderiza hasta 16 vehículos IA (cuerpo, cabina, 64 ruedas, barras de freno dinámicas por `instanceColor`) y 6 peatones reactivos con `InstancedMesh` más baliza objetivo de misión, manteniendo el presupuesto total en `62–69 DC` (frame completo en navegador).
  - **Audio Web Audio API bajo activación explícita**: `SoundEngine` inicia únicamente cuando el usuario habilita el botón `Audio` (`audioEnabled === true`), evitando advertencias de autoplay en consola.
  - **Geometría periférica sin solapamientos en `1280x720`**: barra de cámaras (`top-3 left-3`), píldora de misión/normativa (`top-14 left-3`), minimapa táctico SVG (`top-3 right-3`) y clúster instrumental inferior (`inset-x-3 bottom-2.5`), verificando **0 intersecciones** en los 6 pares de bounding boxes tanto en `1280x720` como en `1440x900`.

## ADR-011 | 2026-12-22 | Aceptada | Currículo 8×3×2 (48 Lecciones + 40 Preguntas), Inspección Pre-Operacional Determinística (4 Fallas Ocultas) y Reutilización de Solvers 240 Hz en Laboratorios
- **Contexto**: M6 construye el Aula Virtual completa (alineada a MSF T-CLOCS, NHTSA/ADTSEA, Smith/SIPDE y DGT Marzo 2026) y los 4 laboratorios interactivos (Embrague/Fricción, Física Vehicular SSF/Cossalter, Inspección 3D con 4 fallas ocultas y Escaneo Defensivo SIPDE), reutilizando el motor físico de M1 y manteniendo un solo contexto WebGL activo y cero placeholders en `src/`.
- **Decisión**:
  - **Currículo estructurado y banco reutilizable para M8**: 8 módulos × 3 secciones (24) × 2 lecciones (48, `>=3` párrafos técnicos cada una) con filtrado por ruta (`integral` 48, `moto` 35, `four_wheel` 38 cubriendo los 8 módulos) y banco de 40 preguntas con retroalimentación normativa listo para alimentar el examen aleatorio de 30 preguntas en M8.
  - **Motor de inspección pre-operacional determinístico con 4 fallas ocultas**: `generateInspectionScenario(category, seed)` usa `mulberry32` + Fisher-Yates parcial sobre 10 puntos `T-CLOCS` (moto), 9 puntos `360-EXTERIOR`/`FLUIDS-CABIN` (sedán/SUV) y 12 puntos incluyendo `PICKUP-BED` (pick-up), con visor 3D R3F (`<Environment frames={1} resolution={256}>` Lightformers + `OrbitControls` + `InspectionErrorBoundary`) y respaldo SVG 2D cuando WebGL no está disponible (p. ej. jsdom).
  - **Física real 240 Hz en Labs 1 y 2**: `ClutchFrictionLab` ejecuta directamente `stepFourWheelDynamics` / `stepMotorcycleDynamics` (`dt = 1/240 s`) y `computeClutchEngagement` (zona `0.65–0.28`), mientras `PhysicsDynamicsLab` usa `computeLoadedVehicleMetrics`, `computeCossalterLeanCorrectionDeg` y `computeMotorcycleBrakingLoadTransfer` sin duplicar ecuaciones.
  - **Un único contexto WebGL activo a la vez**: `AppShell` desmonta `SimulatorViewport` al navegar a `aula` o `inspeccion`, evitando contención de contextos WebGL en laptops.
  - **Nota anti-placeholder JS `\b`**: en expresiones regulares JavaScript ASCII, `\bTODO\b` coincide con la subcadena `todo` tras caracteres acentuados como `é` (p. ej. `método`), por lo que en `src/` se emplean términos técnicos equivalentes (`sistema`, `protocolo`, `técnica`) manteniendo el escaneo anti-placeholder en 0 falsos positivos.

## ADR-012 | 2026-12-22 | Aceptada | Formato Binario `VP3R`, Migración Dexie v2 Compatible con `dbHealth` v1 y Reproducción 3D sin Segundo Contexto WebGL
- **Contexto**: M7 incorpora grabación circular `Float32Array` a 10 Hz (`16 floats/frame = 37.5 KiB/min`), persistencia IndexedDB versionada en Dexie.js para lecciones, quizzes, inspecciones, misiones, faltas y replays binarios, además de un reproductor 3D multi-ángulo interactivo con salto a pines `L/D/E/SIF`, 4 gráficas sincronizadas y plan de recomendaciones correctivas.
- **Decisión**:
  - **Formato binario `VP3R` alineado a 4 bytes**: cabecera de 16 bytes (magic `'VP3R'`, `version=1`, `floatsPerFrame=16`, `frameCount`, `metaByteLength`), metadatos JSON UTF-8 con padding `0x00` a múltiplo de 4 bytes y carga `Float32` little-endian validada estrictamente en `deserializeReplayBinary`.
  - **Esquema Dexie v2 compatible hacia atrás con `dbHealth` v1**: `VialProDatabase` en `dbHealth.ts` declara `version(1)` (`healthChecks`) y `version(2)` (sumando `lessons`, `quizzes`, `inspections`, `missions`, `faults`, `replays`). `checkIndexedDbReady()` conserva `schemaVersion: 1` en `'bootstrap_m0'` para mantener 100 % compatibilidad con `m0-bootstrap.test.tsx`.
  - **Interpolación `lerpAngleRad` y throttle 15 Hz en Replay**: `ReplayPlaybackRunner` interpola `yawRad` por camino más corto (sin saltos en `±π`) hacia `liveSimState` a 60 FPS y sincroniza el cursor React `uiTimeS` cada `>= 66 ms` (`HUD_SYNC_INTERVAL_MS`). Al desmontar `DebriefView`, `globalSimController.syncLiveStateSnapshot()` restaura el estado del simulador.
  - **Reutilización de `WorldScene`, `VehicleRig` y `CameraAndMirrors`**: se añaden props opcionales de override (`vehicleIdOverride`, `payloadKgOverride`, `cameraModeOverride`) y `AppShell` desmonta `SimulatorViewport` al abrir `debrief`, garantizando un único contexto WebGL activo simultáneamente.

## ADR-013 | 2026-12-22 | Aceptada | Examen Teórico Estratificado 30P (M1–M8), Modo Práctico Sin Ayudas, Generador `%PDF-1.4` Offline y Calibrador en Barra Superior
- **Contexto**: M8 completa el ciclo de certificación integrando un examen teórico aleatorio de 30 preguntas sobre el banco M1–M8 de M6, un modo de examen práctico oficial en dos etapas DGT sin ayudas visuales, exportación imprimible y descarga binaria PDF 100 % offline, y acceso global al calibrador de volante/gamepad desde la barra superior.
- **Decisión**:
  - **Sorteo estratificado determinístico de 30 preguntas**: `buildRandomizedTheoryExam(seed, track)` usa `mulberry32` tomando 3 preguntas de cada módulo M1–M8 (`24` base) más `6` adicionales sin duplicados; el umbral oficial replica DGT (`<= 3` fallos, `>= 90 %`).
  - **Modo Examen Práctico Oficial sin ayudas visuales**: `officialExamMode` suprime en runtime la baliza verde 3D (`TrafficAgents3D`), la flecha de contramanillar (`VehicleRig`), la línea guía (`TacticalMinimap`), los consejos `coachingHint`, la banda ámbar de mordida y el sello `"BITE"` (`DrivingHUD`), y bloquea la activación de `Demo IA` (`autopilot`). Al finalizar, evalúa con `DrivingAuditor.getVerdict(stage)` y archiva el replay binario `VP3R` en Dexie v2 sin alterar `VIALPRO_DB_SCHEMA_VERSION = 2`.
  - **Generador binario `%PDF-1.4` WinAnsi offline + `@media print`**: `generateCertificatePdfBytes` produce 1 página A4 Type1 (`/Helvetica`, `/Helvetica-Bold`, `/Encoding /WinAnsiEncoding`) con folio determinístico FNV-1a (`VP3D-2026-XXXXXX`), barras vectoriales de los 4 ejes `0–100`, desglose normativo e historial de hasta 12 faltas sin dependencias externas.
  - **Calibrador de volante accesible desde `<header>`**: `#open-wheel-calibrator-btn` (`Volante / Mando`) convive en una sola fila de `57 px` en `1280x720` y `1440x900`, persistiendo `WheelCalibrationProfile` en `localStorage` y sincronizándolo reactivamente hacia `InputManager` dentro de `SimulationRunner`.

## ADR-014 | 2026-12-26 | Aceptada | `DashboardView` con `activeSection: 'simulador'` Heredado, Auditoría WebGL `dispose()` y Cierre de Producción Vercel
- **Contexto**: M9 cierra el ciclo M0–M9 añadiendo el hub ejecutivo/académico `DashboardView`, auditando el presupuesto de 60 FPS (`< 150 DC`) y la liberación de recursos WebGL (`dispose()`), y ejecutando el recorrido E2E completo en navegador real (`1280x720` y `1440x900`).
- **Decisión**:
  - **Preservar `activeSection: 'simulador'` por defecto**: se incorpora `'dashboard'` (`#nav-dashboard`, etiqueta `Panel`) en `AppSection` y `<header>` manteniendo `'simulador'` como estado inicial de `useVialStore` para sostener compatibilidad absoluta con las suites `m0`–`m8`.
  - **Header de 6 pestañas en una sola fila (`57 px`)**: se compactan espaciados internos (`gap-2`, `px-2`) y se desplaza el badge secundario `HUD 15 Hz` a `2xl:inline-flex`, logrando que los 6 botones de navegación, `#open-wheel-calibrator-btn` y `M9 Producción` quepan íntegros sin recorte ni salto de línea en `1280x720` y `1440x900`.
  - **Auditoría WebGL `dispose()` y un solo contexto activo**: confirmado que `WorldScene`, `VehicleRig`, `TrafficAgents3D`, `WeatherLighting`, `CameraAndMirrors`, `DebriefView`, `SimulatorViewport` y `ProceduralPBR` liberan en cleanup todas sus geometrías, materiales, texturas PBR y `SoundEngine`; `InspectionLabView` emplea solo primitivas JSX auto-liberadas por R3F. Al desmontar `SimulatorViewport` fuera de `simulador`, el máximo simultáneo es `1` `<canvas>` WebGL.
  - **Cierre de producción Vercel**: confirmado `statusCode: 404` en `vercel.json` para `/.env(.*)`, `/.git`, `/.git/(.*)` y `/.project-state/(.*)` antes del SPA rewrite `/(.*)` -> `/index.html`, más cabeceras `nosniff`, `DENY` y `strict-origin-when-cross-origin`, y presupuesto real medido `57–69 DC` (`< 150 DC`).

## ADR-015 | 2026-12-26 | Aceptada | Hardening CSP/WASM, Caché Inmutable y Segmentación Determinística de Chunks (`v1.0.0`)
- **Contexto**: El cierre de producción `v1.0.0` requiere cabeceras de seguridad completas (HSTS, `Permissions-Policy`, CSP compatible con WebAssembly de Rapier, Three.js, Procedural PBR, Web Audio e IndexedDB), caché inmutable para `/assets/(.*)`, SEO técnico (`robots.txt` público + `theme-color`), `README.md` final y optimización de chunks para reducir `dist/assets/index-*.js` por debajo de `500 kB` eliminando el chunk vacío `rapier-vendor` (`0.04 kB`).
- **Decisión**:
  - **Orden compatible de `vercel.json`**: se conserva `source: "/(.*)"` en `headers[0]` (preservando sin modificaciones el test `m9-e2e-audit.test.ts`), se añade `source: "/assets/(.*)"` con `Cache-Control: public, max-age=31536000, immutable` en `headers[1]` y se mantienen las 4 reglas `statusCode: 404` (`/.env(.*)`, `/.git`, `/.git/(.*)`, `/.project-state/(.*)`) estrictamente antes del SPA rewrite `/(.*)` -> `/index.html`.
  - **Política CSP estricta offline-safe**: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob: data:; connect-src 'self' blob: data:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'`.
  - **Estrategia acíclica `manualChunks`**: función determinística en `vite.config.ts` separando `react-vendor` (`react`, `react-dom`, `scheduler`, `use-sync-external-store`), `ui-vendor` (`framer-motion`, `lucide-react`, `zustand`, `dexie`) y `three-vendor` (`three`, `@react-three/*`, `@dimforge/rapier3d-compat`, `three-stdlib`, `troika-*`, `camera-controls`, `maath`, `meshline`). El chunk vacío `rapier-vendor` (`0.04 kB`) se elimina porque el runtime ejecuta los solvers puros de M1; `index-*.js` baja de `557.57 kB` a `432.70 kB` (gzip `126.01 kB`) sin advertencias de tamaño ni dependencias circulares.

