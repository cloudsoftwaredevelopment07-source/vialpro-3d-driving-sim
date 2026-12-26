# VialPro 3D — Academia Virtual y Simulador 3D de Conducción

**VialPro 3D** es una plataforma educativa web **100 % gratuita, offline-safe y sin registro** para aprender a conducir desde cero con rigor físico y normativo. Funciona íntegramente en el navegador utilizando tecnologías de código abierto (sin APIs externas ni descargas runtime de modelos `.glb`, HDR `.hdr` ni audios `.mp3`) y está diseñada para sostener **60 FPS** en laptops y computadoras de escritorio.

> **Aviso normativo importante:** VialPro 3D es una herramienta educativa y de entrenamiento por simulación. Complementa —pero **no sustituye legalmente**— la instrucción práctica supervisada ni el examen oficial en vía pública exigido por la autoridad de tránsito correspondiente.

---

## Flota Calibrada (5 Perfiles OEM)

| Arquetipo | Referencia OEM | Masa en vacío | Potencia / Par | Características clave simuladas |
| :--- | :--- | :---: | :---: | :--- |
| **Motocicleta Escuela** | Honda CB300R ABS | 143 kg (+75 kg piloto) | 31 hp / 27.5 Nm | Dinámica single-track, contramanillar con corrección Cossalter (neumático 150 mm), frenado independiente 70/30–80/20, límite stoppie `1.03 g`, corte de pata lateral y caja secuencial `1-N-2-3-4-5-6` o práctica automática. |
| **Automóvil Sedán** | Toyota Corolla 2.0L | 1,340 kg | 169 hp / 205 Nm | FWD, SSF `~1.43`, batalla `2.700 m`, embrague con zona de fricción (`0.65–0.28`), calado de motor, `6MT` o `CVT/AT`. |
| **SUV Compacta** | Toyota RAV4 2.5L AWD | 1,594 kg (+hasta 497 kg) | 203 hp / 249 Nm | AWD, mayor altura de centro de gravedad (`0.66 m`), SSF `~1.22`, `8AT` o `6MT` práctica. |
| **Pick-Up 4x4 Diésel** | Toyota Hilux Doble Cabina 2.8D | 2,200 kg | 201 hp / 500 Nm | Carga variable en batea `0 / 450 / 850 kg` (`SSF 1.14 → 0.99`), hundimiento trasero visual (*rear squat*), selector `2H / 4H / 4L` (reductora `2.57:1` y *driveline binding* en `4H` seco), `6AT` o `6MT`. |
| **Pick-Up 4x2/4x4 Gasolina** | Chevrolet Colorado Crew Cab 2.7T | 1,907 kg (2WD) / 2,109 kg (4WD) | 310 hp / 583 Nm | Batalla larga `3.337 m`, carga en batea `0 / 400 / 750 kg`, tendencia realista a sobreviraje en lluvia con `4x2` vacía, `8AT` o `6MT`. |

---

## Currículo, Laboratorios, Simulador y Certificación

- **Panel de Academia (`DashboardView`)**: Índice de Competencia `0–100` en 4 ejes, KPIs en vivo conectados a IndexedDB, acceso rápido a los 5 pilares, lanzamiento directo por vehículo y tarjeta de auditoría `60 FPS / Vercel`.
- **Aula Virtual Completa**: **8 módulos**, **24 secciones**, **48 lecciones técnicas** y banco de **40 preguntas** con retroalimentación normativa (alineado a MSF, NHTSA/ADTSEA, Smith/SIPDE y DGT Marzo 2026). Incluye filtros por ruta (*Motocicleta*, *Automóvil/SUV/Pick-Up* e *Integral*).
- **4 Laboratorios Interactivos**:
  1. **Embrague y Zona de Fricción**: ejecución en vivo con el solver físico de `240 Hz`.
  2. **Física Vehicular**: estabilidad SSF/LTR, carga en batea, contramanillar Cossalter y círculo de Kamm.
  3. **Inspección Pre-Operacional 3D**: protocolos `T-CLOCS` (moto) y `360°` (auto/SUV/pick-up con inspección de batea) con **4 fallas ocultas** determinísticas por escenario.
  4. **Escaneo Defensivo SIPDE / Smith**: identificación de peligros y prioridades en intersecciones.
- **Simulador 3D Unificado (12 Misiones Progresivas)**:
  - **Pista Cerrada**: bandas paralelas, 5 jalones, conos DGT A2, cajones de estacionamiento, rampa `12 %`, grava (`μ = 0.35`) y zona mojada.
  - **Zona Urbana y Autopista `2x2`**: semáforos sincronizados, rotonda, pasos de cebra, tráfico IA (`IDM + MOBIL`) y peatones reactivos.
  - **Clima y Cámaras**: Día / Atardecer / Noche, Seco / Lluvia (1,200 gotas instanciadas y faros `SpotLight` sin sombra), 5 modos de cámara (`3ª Persona`, `Capó/Depósito`, `Cabina/Casco` con retrovisor `useFBO` throttled, `Cenital` y `Órbita`).
- **Persistencia Local y Replay 3D (`VP3R`)**:
  - Grabación circular `Float32Array` a `10 Hz` (`16 floats/frame = 37.5 KiB/min`) persistida en IndexedDB con Dexie.js v2.
  - Reproductor 3D multi-ángulo con pines de salto directo a cada falta (`L / D / E / SIF`), 4 gráficas SVG sincronizadas y recomendaciones correctivas.
- **Centro de Certificación y Reporte PDF Offline**:
  - Examen teórico aleatorio estratificado de **30 preguntas** (M1–M8).
  - Modo **Examen Práctico Oficial** sin ayudas visuales (Circuito Cerrado + Circulación Abierta) con matriz de veredicto **DGT Marzo 2026** (`Apto / No Apto`) e **Índice de Competencia `0–100`** (25 % Teoría/Inspección + 25 % Control Mecánico + 25 % Cumplimiento Vial + 25 % Seguridad Defensiva).
  - Generador nativo offline de constancia **`%PDF-1.4`** con folio determinístico FNV-1a (`VP3D-2026-XXXXXX`) y vista imprimible (`@media print`).

---

## Arquitectura Técnica y Rendimiento (60 FPS)

- **Stack 100 % gratuito**: Vite 5, React 18.3.1, TypeScript strict (`~5.6.2`), Three.js (`0.169`), `@react-three/fiber` v8, `@react-three/drei` v9, `@react-three/rapier` v1.5, Zustand v5, Tailwind CSS v3, Framer Motion, Lucide React, Dexie v4 y Vitest.
- **Desacoplamiento físico/UI**: física sub-stepped determinística a `240 Hz` en `src/core/sim/liveSimState.ts`; telemetría HUD sincronizada en Zustand a `~15 Hz` (`66 ms`).
- **Presupuesto gráfico**: `< 150` draw calls (medidos `57–69 DC` en navegador) mediante `THREE.InstancedMesh`, `<PerformanceMonitor>` escalando `dpr` dinámicamente en `[0.85, 1.5]`, `<Environment frames={1} resolution={256}>` solo con `<Lightformer>` procedurales y `dispose()` explícito de recursos WebGL.
- **Pipeline 100 % offline**: PBR Canvas/DataTexture determinístico con normales Sobel OpenGL `+Y` (`NoColorSpace`), audio sintetizado con Web Audio API (combustión por cilindros, turbo diésel, chirrido Pacejka, lluvia, claxon, intermitentes y calado) y PDF binario sin librerías ni CDNs externos.

---

## Mapa de Controles

### Teclado (Desktop / Laptop)
| Tecla | Acción |
| :--- | :--- |
| `W` / `S` (o `↑` / `↓`) | Acelerador / Freno progresivo |
| `A` / `D` (o `←` / `→`) | Dirección / Contramanillar (en motocicleta) |
| `E` / `Q` | Subir / Bajar marcha |
| `C` | Embrague progresivo (zona de fricción `0.65–0.28`) |
| `I` | Arranque / Rearranque de motor tras calado |
| `Z` / `X` / `H` | Intermitente izquierdo / derecho / luces de emergencia |
| `L` | Encender / Apagar luces |
| `J` | Subir / Bajar pata lateral (motocicleta) |
| `1` / `2` | Chequeo rápido de espejos (seguridad defensiva) |
| `R` | Reiniciar misión actual |

### Volante, Pedales y Mando (Web Gamepad API)
Desde el botón **Volante / Mando** en la barra superior se accede al asistente guiado de **4 pasos** (`neutral → dirección derecha → acelerador/freno → embrague y verificación`) compatible con Logitech G29/G920/G923, Thrustmaster y mandos estándar. Detecta ejes invertidos, pedales combinados y permite configurar zonas muertas con persistencia local.

---

## Desarrollo Local y Verificación

```bash
# Instalación reproducible según package-lock.json
npm ci

# Servidor de desarrollo
npm run dev

# Suites unitarias y de integración (Vitest — 10 suites / 66 tests)
npm test

# Compilación de producción (TypeScript strict + Vite)
npm run build

# Previsualización local del build de producción
npm run preview

# Puerta integral de verificación (estructura, anti-placeholder, vercel.json, tsc, tests, build)
npm run verify:checkpoint
```

---

## Despliegue Gratuito en Vercel (Plan Hobby)

El repositorio incluye [`vercel.json`](vercel.json) endurecido para producción con:
- Bloqueos **`statusCode: 404`** para `/.env(.*)`, `/.git`, `/.git/(.*)` y `/.project-state/(.*)` evaluados antes del *rewrite* SPA hacia `/index.html`.
- Cabeceras de seguridad: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` y `Content-Security-Policy` compatible con WebAssembly (`'wasm-unsafe-eval'`), workers `blob:`, Web Audio e IndexedDB.
- Caché inmutable (`max-age=31536000, immutable`) para `/assets/(.*)`.
- [`public/robots.txt`](public/robots.txt) habilitando acceso público (`Allow: /`).

### Pasos para publicar
1. Importa el repositorio `vialpro-3d-driving-sim` en [Vercel](https://vercel.com/) usando el plan **Hobby** (gratuito para uso personal/educativo).
2. Vercel detectará automáticamente **Vite** (`npm run build`, salida `dist/`). No se requieren variables de entorno ni claves de API.
3. En **Project Settings → Deployment Protection**, verifica que la protección de acceso esté desactivada para **Production** (o en modo *Only Preview Deployments*) de modo que cualquier usuario en móvil o escritorio pueda abrir la URL pública sin iniciar sesión en Vercel.
4. Al publicar en `main`, confirma con `curl -sI https://<tu-proyecto>.vercel.app/` que responde `HTTP 200` con las cabeceras de seguridad activas y que `/.env` y `/.git/config` devuelven `HTTP 404`.