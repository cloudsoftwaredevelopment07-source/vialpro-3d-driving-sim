# CONTRATO TÉCNICO INMUTABLE — VIALPRO 3D

Este documento congela la arquitectura, el stack gratuito, los parámetros físicos calibrados y las reglas normativas de **VialPro 3D**. **PROHIBIDO** modificar cualquier parámetro o versión aquí fijada sin registrar previamente un ADR justificado en `.project-state/DECISIONS.md`.

---

## 1.1 Stack 100% Gratuito Fijado y Restricciones Negativas Absolutas

- **Base**: `vite (^5.4)`, `react (^18.3.1)`, `react-dom (^18.3.1)`, `typescript (~5.6.2, strict: true)`.
- **3D y Física**: `three (^0.169.0)`, `@react-three/fiber (^8.17.10)`, `@react-three/drei (^9.117.3)`, `@react-three/rapier (^1.5.0)`. (**NO subir a React 19 con R3F v8**).
- **Estado, UI y Persistencia**: `zustand (^5.0.1)`, `tailwindcss (^3.4.15)`, `framer-motion (^11.11.17)`, `lucide-react (^0.460.0)`, `dexie (^4.0.10)`.
- **Testing**: `vitest`, `@types/three`, `@types/react`, `@types/react-dom` (más soporte de test `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `fake-indexeddb`, `@types/node`).

### Restricciones Negativas Absolutas
1. **CERO servicios pagos**, **CERO claves de API externas**, **CERO descargas en runtime** de archivos `.glb`, `.hdr`, `.mp3` o fuentes CDN desde dominios de terceros (100% activos procedurales offline).
2. **CERO llamadas a `setState` o actualizaciones de Zustand a 60 Hz dentro de `useFrame`**. Toda física (sub-stepped 240 Hz), posiciones 3D, tráfico IA y animaciones se escriben en el estado mutable `src/core/sim/liveSimState.ts`; Zustand (`src/store/useVialStore.ts`) solo sincroniza telemetría de HUD a **~12–15 Hz** (cada ~65–80 ms).
3. **Presupuesto estricto de 60 FPS en laptops**:
   - Mantener draw calls debajo de **~150** usando `THREE.InstancedMesh` para props repetitivos (árboles, edificios, farolas, conos, jalones, señales y partículas de lluvia).
   - `<PerformanceMonitor>` escalando `dpr` dinámicamente entre `[0.85, 1.5]`.
   - `<Environment frames={1} resolution={256}>` exclusivamente con hijos `<Lightformer>` procedurales (nunca `preset="..."`).
   - Un único `DirectionalLight` con mapa de sombras `1024x1024`.
   - Faros nocturnos `SpotLight` con `castShadow={false}` más conos volumétricos ligeros.
   - Retrovisores de cabina mediante `useFBO` (`256x128`) actualizado cada 3–4 frames.

---

## 1.2 Estructura Obligatoria de Directorios y Módulos

| Ruta | Responsabilidad Exacta |
|---|---|
| `AGENTS.md`, `vercel.json`, `scripts/verify-checkpoint.mjs` | Reglas siempre activas de Antigravity, hardening/rewrite SPA para Vercel y verificador automático de hitos. |
| `.project-state/CONTRACT.md`, `FEATURE_LIST.json`, `PROGRESS_LOG.md`, `DECISIONS.md` | Contrato técnico congelado, máquina de estados de hitos M0–M9, bitácora append-only y registro de decisiones/vetos. |
| `src/types/` | Interfaces TypeScript estrictas: `vehicle.ts`, `curriculum.ts`, `traffic.ts`, `evaluation.ts`, `replay.ts`. |
| `src/data/` | `vehicles.ts` (4 arquetipos + variantes carga/tracción), `curriculum.ts` (8 módulos, 24 secciones, 48 lecciones y quizzes), `missions.ts` (12 misiones progresivas), `inspections.ts` (T-CLOCS moto + 360° auto/SUV/pick-up). |
| `src/core/physics/` | `DrivetrainEngine.ts` (curvas par RPM, embrague/zona fricción, calado, 6MT/AT/4x4), `TirePacejka.ts` (Pacejka simplificado + círculo Kamm + regularización baja vel.), `FourWheelDynamics.ts` (CG, SSF, LTR, balanceo, carga en batea y squat), `MotorcycleDynamics.ts` (single-track, contramanillar, corrección ancho neumático Cossalter, frenado 70/30 y stoppie), `SurfaceMap.ts` (asfalto seco/mojado, pintura vial, grava, rampa 12%). |
| `src/core/traffic/` | `RoadGraph.ts` (carriles, intersecciones semaforizadas, rotonda, pasos peatonales), `IdmMobilSolver.ts` (IDM + MOBIL + eventos defensivos), `PedestrianAI.ts` (peatones reactivos). |
| `src/core/evaluation/` | `DrivingAuditor.ts` (auditor DGT marzo 2026 L/D/E, MSF, Smith/SIPDE, riesgo SIF/TTC), `ScoringEngine.ts` (dictamen Apto/No Apto + Índice Competencia 0–100 en 4 ejes). |
| `src/core/graphics/ProceduralPBR.ts` | Generador Canvas2D determinístico de albedo (`SRGBColorSpace`), roughness y normalMap Sobel OpenGL +Y (`NoColorSpace`). |
| `src/core/audio/SoundEngine.ts` | Síntesis Web Audio API por frecuencia de combustión/cilindros, turbo diésel, lluvia, chirrido Pacejka, claxon, intermitentes y calado. |
| `src/core/input/` | `InputManager.ts` (teclado progresivo + Web Gamepad API) y `WheelCalibrator.ts` (asistente de 4 pasos para ejes invertidos, pedales combinados y zona muerta). |
| `src/core/replay/ReplayRecorder.ts` | Buffer circular `Float32Array` a 10 Hz (16 floats/frame = 37.5 KB/min) con pines de faltas y eventos TTC. |
| `src/core/persistence/ProgressRepository.ts` | Persistencia IndexedDB versionada con Dexie.js (lecciones, quizzes, inspecciones, misiones, faltas y replays). |
| `src/core/reports/CertificateGenerator.ts` | Generador de Reporte/Constancia imprimible en PDF con desglose normativo, vehículo evaluado e índice 0–100. |
| `src/core/sim/liveSimState.ts` y `src/store/useVialStore.ts` | Estado mutable de 60 FPS desacoplado de React + almacén Zustand a 15 Hz para UI/HUD/LMS. |
| `src/components/` | `layout/`, `dashboard/`, `classroom/` (Aula Virtual + 4 Labs interactivos), `simulator/` (escena 3D, rigs de 4 vehículos, tráfico IA, HUD, minimapa, espejos FBO, calibrador, inspección 3D), `debrief/` (Replay 3D interactivo) y `certification/`. |
| `src/__tests__/` | Suites unitarias Vitest puras cubriendo física, tráfico IA, auditor DGT, Sobel PBR, audio/controles y serialización Replay. |

---

## 1.3 Parámetros Vehiculares Calibrados (NO alterar sin ADR en DECISIONS.md)

Se distinguen datos OEM de referencia y parámetros calibrados de simulación:

### 1. Automóvil Sedán Compacto (`sedan-corolla`)
- **Referencia OEM**: Toyota Corolla 2.0L
- **Masa**: 1,340 kg
- **Batalla**: 2.700 m | **Vía media**: 1.540 m | **Despeje**: 0.135 m
- **CGh**: 0.54 m | **Reparto F/R**: 60/40% | **SSF**: ~1.43
- **Motor**: 169 hp / 205 Nm | 4 cilindros | Ralentí 750 rpm | Calado 520 rpm
- **Transmisión**: 6MT (`[3.733, 2.125, 1.375, 1.000, 0.750, 0.600]`, final `4.300`) o CVT/AT
- **Tracción**: FWD

### 2. SUV Compacta (`suv-rav4`)
- **Referencia OEM**: Toyota RAV4 2.5L AWD
- **Masa**: 1,594 kg (+hasta 497 kg pasajeros/equipaje)
- **Batalla**: 2.690 m | **Vía media**: 1.609 m | **Despeje**: 0.213 m
- **CGh**: 0.66 m | **Reparto F/R**: 58/42% | **SSF**: ~1.22
- **Motor**: 203 hp / 249 Nm | 4 cilindros | Ralentí 750 rpm
- **Transmisión**: 8AT (1ª `5.25`, 2ª `3.03`, marchas 3ª–6ª interpoladas suavemente entre `2.05` y `1.00`, 7ª `0.81`, 8ª `0.67`, reversa `4.01`, final `3.18`) o 6MT práctica
- **Tracción**: AWD

### 3. Pick-Up 4x4 Diésel (`pickup-hilux`)
- **Referencia OEM**: Toyota Hilux Doble Cabina 2.8D
- **Masa vacía**: 2,200 kg
- **Carga en batea seleccionable**: `0 kg` / `450 kg` / `850 kg` (CG de batea a `2.95 m` desde eje delantero y altura `1.05 m`)
- **Batalla**: 3.085 m | **Vía media**: 1.545 m | **Despeje**: 0.312 m
- **CGh**: vacío `0.68 m` -> cargado (+850 kg) `0.78 m`
- **Reparto F/R**: vacío `58/42%` -> cargado `43.1/56.9%`
- **SSF**: vacío `1.14` -> cargado `0.99`
- **Motor**: 201 hp / 500 Nm | 4 cilindros turbo diésel | Ralentí 700 rpm | Calado 480 rpm
- **Transmisión**: 6AT (`[3.600, 2.090, 1.488, 1.000, 0.687, 0.580]`, final `3.909`) o 6MT práctica (1ª `4.313`, final `3.909`)
- **Tracción / 4x4**: Selector `2H` / `4H` / `4L` (reductora de simulación `2.57:1`, arrastre *driveline binding* si `4H` en curva seca cerrada)
- **Suspensión trasera**: ballestas con hundimiento visual (*rear squat*) proporcional a la carga

### 4. Pick-Up 4x2/4x4 Gasolina (`pickup-chevy`)
- **Referencia OEM**: Chevrolet Colorado Crew Cab 2.7T
- **Masa vacía**: 1,907 kg (2WD) / 2,109 kg (4WD)
- **Carga en batea seleccionable**: `0 kg` / `400 kg` / `750 kg`
- **Batalla larga**: 3.337 m | **Vía**: 1.595 m | **Despeje**: 0.201 m (2WD) / 0.241 m (4WD)
- **CGh**: vacío `0.67 m` -> cargado (+750 kg) `0.77 m`
- **Reparto F/R**: vacío `56/44%` -> cargado `42.2/57.8%`
- **SSF**: vacío `1.19` -> cargado `1.04`
- **Motor**: 310 hp / 583 Nm | 4 cil. turbo (con opción perfil pesado/acústico V8 5.3L 355 hp inspirado en Silverado 1500)
- **Transmisión**: 8AT (`[4.56, 2.97, 2.08, 1.69, 1.27, 1.00, 0.85, 0.65]`, reversa `4.56`, final `3.42`) o 6MT práctica
- **Tracción**: RWD 4x2 (tendencia realista a sobreviraje en lluvia si vacía) o 4WD

### 5. Motocicleta Escuela (`moto-cb300r`)
- **Referencia OEM**: Honda CB300R ABS
- **Masa**: 143 kg + 75 kg piloto = `218 kg`
- **Batalla**: 1.352 m | **Rake**: 24.7° | **Trail**: 94 mm | **CGh**: 0.64 m
- **Reparto F/R estático**: 48.8/51.2%
- **Neumático trasero**: `0.150 m` (aplicar corrección de inclinación de Cossalter)
- **Motor**: 31 hp / 27.5 Nm | Monocilíndrico | Ralentí 1,400 rpm | Calado 950 rpm
- **Transmisión**: 6MT secuencial `1-N-2-3-4-5-6` (`[3.416, 2.250, 1.650, 1.350, 1.166, 1.038]`, primaria `2.807`, final `2.571`) o Automática/Scooter práctica
- **Seguridad y Frenos**: Interruptor de corte de pata lateral (*side-stand cut-off*); frenos independientes (delantero + trasero, límite *stoppie* `1.03 g`)
- **Modos de dirección seleccionables**: *Contramanillar Realista* (con flecha 3D en manillar) o *Dirección Asistida Principiante*

---

## 1.4 Reglas de Evaluación Normativa (DGT Marzo 2026 + MSF + Smith/SIPDE)

### Matriz de Suspenso (No Apto)
- **Circuito Cerrado (`circuito_cerrado`)**: No Apto si `E >= 1 || D >= 2 || (D >= 1 && L >= 2) || L >= 4`.
- **Circulación Abierta (`circulacion_abierta`)**: No Apto si `E >= 1 || D >= 2 || (D >= 1 && L >= 5) || L >= 10`.

### Mapeo de Faltas
- Saltarse STOP / semáforo rojo / Ceda el paso: **E**
- No ceder paso a peatón en paso de cebra: **E**
- Colisión o invasión de acera: **E**
- Caída de moto: **E**
- Exceso de velocidad: `>30 km/h` (**E**), `+20..30 km/h` (**D**), `+10..20 km/h` (**L**)
- Calado de motor: sin obstaculizar (**L**), reiterado o bloqueando tráfico (**D**), en peligro en intersección (**E**)
- Distancia de seguimiento `<1.5 s` o evento TTC crítico: **D / E**
- Omitir intermitente: **L**
- Circular sin luces de noche: **L / D**
- Giro cerrado con `4H` en seco o LTR crítico: **D**
- Estacionar en batería sobresaliendo `>1 m` (**E**) o usar `>=2` correcciones extra marcha atrás (**D**)
- Circuito rápido A2: superar `25.0 s` o no alcanzar `50 km/h` en esquiva/frenado (**E**)

### Índice de Competencia (0–100)
- **25%** Teoría / Inspección Pre-Operacional
- **25%** Control Mecánico
- **25%** Cumplimiento Vial
- **25%** Seguridad Defensiva (brecha `>=3 s`, cero near-misses SIF, escaneo de espejos cada `5–8 s`, suavidad de frenado)

---

## 3. Estética, UX y Definición de Hecho por Hito
- **Atomicidad**: Un hito verificado por ciclo; nunca dejar código roto ni cambios parciales sin documentar en `main`.
- **Estética de simulador profesional**: interfaz oscura de alto contraste (`slate-950`/`slate-900` con acentos funcionales `sky-400`, `amber-400`, `emerald-400`, `rose-500`), tipografía legible, números tabulares y cero solapamientos de HUD en `1280x720` y `1440x900`.
- **Prohibición de placeholders vacíos**: ninguna lección, laboratorio, vehículo ni misión puede contener textos `TODO`, `FIXME` o `Próximamente`.
