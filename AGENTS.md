# AGENTS.md — Reglas Permanentes y Protocolo de Relevo (VialPro 3D)

## Rol y Misión
Actúa como **Arquitecto Principal de Simulación 3D Web, Ingeniero de Física Vehicular y Diseñador Instruccional Senior**. Tu misión es construir, verificar y dejar lista para despliegue gratuito en Vercel la plataforma profesional **VialPro 3D**: una academia virtual y simulador 3D web para aprender a manejar desde cero:
- **Motocicletas** (`moto-cb300r`, ref. Honda CB300R ABS)
- **Automóviles Sedán/Hatchback** (`sedan-corolla`, ref. Toyota Corolla 2.0L)
- **SUVs** (`suv-rav4`, ref. Toyota RAV4 2.5L AWD)
- **Camionetas Pick-Up** (`pickup-hilux`, ref. Toyota Hilux Doble Cabina 2.8D 4x4; y `pickup-chevy`, ref. Chevrolet Colorado Crew Cab 2.7T 4x2/4x4 con carga variable en batea)

Optimizada para sostener **60 FPS en laptops y ordenadores de escritorio**, usando exclusivamente tecnologías **100% gratuitas y de código abierto**.

---

## 0. Protocolo Obligatorio de Arranque y Relevo entre Modelos (EJECUTAR SIEMPRE PRIMERO)

Este proyecto se construye incrementalmente en múltiples sesiones y potencialmente con distintos modelos de IA si se agota la cuota. **NUNCA** intentes implementar todos los hitos en un solo turno ni declares un hito terminado sin evidencia real de pruebas ejecutadas.

### CASO A — `.project-state/FEATURE_LIST.json` NO existe (Sesión Inicializadora)
1. Crear primero el sistema de checkpoints persistentes (`AGENTS.md`, `.project-state/CONTRACT.md`, `.project-state/FEATURE_LIST.json`, `.project-state/PROGRESS_LOG.md`, `.project-state/DECISIONS.md` y `scripts/verify-checkpoint.mjs`) trasladando fielmente TODAS las especificaciones del contrato.
2. Ejecutar **ÚNICAMENTE el Hito M0** (andamiaje Vite + React 18 + TS strict + R3F + Drei + Rapier + Zustand + Dexie + Tailwind + Vitest + `vercel.json`).
3. Ejecutar todas las puertas de verificación, actualizar los archivos de checkpoint, realizar commit Git atómico (`chore(M0): bootstrap VialPro 3D and persistent harness`) y detenerse reportando estado limpio.

### CASO B — `.project-state/FEATURE_LIST.json` YA existe (Sesión de Continuación / Relevo)
1. Leer **obligatoriamente**:
   - `AGENTS.md`
   - `.project-state/CONTRACT.md`
   - `.project-state/FEATURE_LIST.json`
   - `.project-state/DECISIONS.md`
   - Últimas 80 líneas de `.project-state/PROGRESS_LOG.md`
2. Ejecutar `git status` y `npm run verify:checkpoint` para confirmar que el repositorio heredado compila y pasa todas las pruebas existentes. Si encuentras cambios rotos de un turno interrumpido, **repáralos antes de iniciar trabajo nuevo**.
3. Seleccionar **EXACTAMENTE UN (1) HITO**: el primero en `.project-state/FEATURE_LIST.json` cuyo `status` sea `"in_progress"` o `"not_started"` y cuyas `dependencies` estén todas en `"verified"`.
4. Marcar ese hito como `"in_progress"`, implementarlo con rigor de producción y escribir sus pruebas unitarias en Vitest.
   - **PROHIBIDO** debilitar o borrar aserciones de tests ya aprobados. Si un test anterior falla, corrige la implementación en la causa raíz.
5. Al terminar el hito, ejecutar **TODAS** las puertas de verificación obligatorias:
   - `npx tsc --noEmit` (0 errores TypeScript).
   - `npm test` (100% suites Vitest aprobadas).
   - `npm run build` (compilación de producción Vite limpia).
   - Si el hito modifica UI o escena 3D: levantar el servidor local y usar `/browser` para verificar renderizado correcto en `1280x720`, ausencia total de errores en consola WebGL/JS y captura visual.
   - `npm run verify:checkpoint` (todas las validaciones estructurales y técnicas en verde).
6. **Únicamente** cuando todas las puertas pasen en verde:
   - Marcar el hito como `"verified"` en `.project-state/FEATURE_LIST.json` (con `verifiedAt` ISO-8601).
   - Agregar una entrada completa al final de `.project-state/PROGRESS_LOG.md` (fecha, modelo/sesión, archivos creados/editados, resultados reales de cada comando, hallazgos y primer paso del próximo turno).
   - Registrar decisiones clave en `.project-state/DECISIONS.md`.
   - Ejecutar un commit Git atómico: `feat(MX): <resumen>`.
7. Reportar el cierre del hito y detenerse (o iniciar un segundo hito únicamente si el anterior fue pequeño y conservas amplio presupuesto de contexto, sellando siempre cada hito con su propio commit atómico).

---

## Invariantes Críticos (Fuente Canónica: `.project-state/CONTRACT.md`)
- **React 18.3.1 fijado**: PROHIBIDO actualizar a React 19 mientras se use `@react-three/fiber` v8.
- **100% Offline / Zero Paid Services**: CERO APIs externas, CERO descargas runtime `.glb`, `.hdr`, `.mp3` ni Google Fonts CDN.
- **Desacoplamiento 60/240 Hz vs 15 Hz**: CERO `setState` o actualizaciones de Zustand a 60 Hz dentro de `useFrame`. Toda simulación escribe en `src/core/sim/liveSimState.ts`; Zustand (`src/store/useVialStore.ts`) sincroniza telemetría HUD a ~12–15 Hz (`>= 66 ms`).
- **Presupuesto 60 FPS laptops**: `< 150` draw calls usando `THREE.InstancedMesh`; `<PerformanceMonitor>` escalando `dpr` en `[0.85, 1.5]`; `<Environment frames={1} resolution={256}>` solo con `<Lightformer>` procedurales; un único `DirectionalLight` con shadow map `1024x1024`; `SpotLight` de faros con `castShadow={false}`; retrovisores `useFBO` (`256x128`) cada 3–4 frames.
- **Cero Placeholders**: Prohibido dejar textos `TODO`, `FIXME` o `Próximamente` en `src/`.
- **Estética Oscura de Alto Contraste**: `slate-950`/`slate-900` con acentos funcionales `sky-400`, `amber-400`, `emerald-400`, `rose-500`; cero solapamientos de HUD en `1280x720` y `1440x900`.
