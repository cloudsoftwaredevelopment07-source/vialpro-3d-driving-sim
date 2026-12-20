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
