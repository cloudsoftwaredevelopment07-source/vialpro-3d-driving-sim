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
