import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const errors = [];

function fail(msg) {
  errors.push(msg);
  console.error(`[FAIL] ${msg}`);
}

function ok(msg) {
  console.log(`[PASS] ${msg}`);
}

function readText(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) {
    fail(`Falta archivo obligatorio: ${relPath}`);
    return null;
  }
  const content = fs.readFileSync(full, 'utf8');
  if (content.trim().length === 0) {
    fail(`Archivo obligatorio vacío: ${relPath}`);
    return null;
  }
  return content;
}

// 1. Verificar archivos de harness y configuración
console.log('=== VialPro 3D — Verificador de Checkpoint ===');
const requiredFiles = [
  'AGENTS.md',
  'vercel.json',
  'public/404.html',
  '.project-state/CONTRACT.md',
  '.project-state/FEATURE_LIST.json',
  '.project-state/PROGRESS_LOG.md',
  '.project-state/DECISIONS.md',
  'package.json',
  'tsconfig.json',
];

const contents = {};
for (const f of requiredFiles) {
  const c = readText(f);
  if (c !== null) {
    contents[f] = c;
    ok(`Archivo presente y no vacío: ${f}`);
  }
}

// 2. Verificar integridad de FEATURE_LIST.json
let nextMilestone = null;
if (contents['.project-state/FEATURE_LIST.json']) {
  try {
    const fl = JSON.parse(contents['.project-state/FEATURE_LIST.json']);
    const expectedIds = ['M0', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9'];
    const milestones = Array.isArray(fl.milestones) ? fl.milestones : [];
    const byId = new Map(milestones.map((m) => [m.id, m]));

    if (milestones.length !== expectedIds.length) {
      fail(`FEATURE_LIST.json debe contener exactamente 10 hitos (encontrados: ${milestones.length})`);
    }
    for (const id of expectedIds) {
      if (!byId.has(id)) {
        fail(`Falta el hito ${id} en FEATURE_LIST.json`);
      }
    }

    const validStatuses = new Set(['not_started', 'in_progress', 'verified']);
    const inProgress = [];
    for (const m of milestones) {
      if (!validStatuses.has(m.status)) {
        fail(`Estado inválido en ${m.id}: ${m.status}`);
      }
      if (m.status === 'in_progress') {
        inProgress.push(m.id);
      }
      if (m.status === 'in_progress' || m.status === 'verified') {
        for (const dep of m.dependencies ?? []) {
          const depM = byId.get(dep);
          if (!depM || depM.status !== 'verified') {
            fail(`Dependencia ${dep} de ${m.id} (estado ${m.status}) no está en "verified"`);
          }
        }
      }
    }
    if (inProgress.length > 1) {
      fail(`Máximo 1 hito puede estar en "in_progress" (actuales: ${inProgress.join(', ')})`);
    }

    nextMilestone =
      milestones.find(
        (m) =>
          (m.status === 'in_progress' || m.status === 'not_started') &&
          (m.dependencies ?? []).every((dep) => byId.get(dep)?.status === 'verified')
      ) ?? null;

    ok(`Integridad de FEATURE_LIST.json válida (en progreso: ${inProgress.length})`);
    console.log('\nEstado de Hitos:');
    for (const m of milestones) {
      console.log(`  - ${m.id} [${m.status.padEnd(11)}] ${m.title}`);
    }
    console.log('');
  } catch (e) {
    fail(`FEATURE_LIST.json inválido JSON: ${e.message}`);
  }
}

// 3. Verificar versiones y dependencias en package.json
if (contents['package.json']) {
  try {
    const pkg = JSON.parse(contents['package.json']);
    const deps = { ...(pkg.dependencies ?? {}) };
    const devDeps = { ...(pkg.devDependencies ?? {}) };
    const allDeps = { ...deps, ...devDeps };

    const reactVer = deps.react ?? '';
    const reactDomVer = deps['react-dom'] ?? '';
    if (!reactVer.includes('18.')) {
      fail(`React debe permanecer en 18.x con R3F v8 (actual: ${reactVer})`);
    } else if (reactVer.includes('19.') || reactDomVer.includes('19.')) {
      fail(`PROHIBIDO React 19 con R3F v8 (react: ${reactVer}, react-dom: ${reactDomVer})`);
    } else {
      ok(`React fijado en ${reactVer} / react-dom ${reactDomVer}`);
    }

    const requiredPkgs = [
      'vite',
      'react',
      'react-dom',
      'typescript',
      'three',
      '@react-three/fiber',
      '@react-three/drei',
      '@react-three/rapier',
      'zustand',
      'tailwindcss',
      'framer-motion',
      'lucide-react',
      'dexie',
      'vitest',
      '@types/three',
      '@types/react',
      '@types/react-dom',
    ];
    for (const p of requiredPkgs) {
      if (!allDeps[p]) {
        fail(`Falta dependencia del contrato en package.json: ${p}`);
      }
    }
    ok('Todas las dependencias del stack gratuito están declaradas en package.json');
  } catch (e) {
    fail(`package.json inválido JSON: ${e.message}`);
  }
}

// 4. Verificar hardening de vercel.json
if (contents['vercel.json']) {
  try {
    const vj = JSON.parse(contents['vercel.json']);
    const rewrites = Array.isArray(vj.rewrites) ? vj.rewrites : [];
    const spaIndex = rewrites.findIndex(
      (r) => r.destination === '/index.html' && (r.source === '/(.*)' || r.source === '/:path*')
    );
    const envBlockIndex = rewrites.findIndex(
      (r) => r.statusCode === 404 && typeof r.source === 'string' && r.source.includes('.env')
    );
    const gitBlockIndex = rewrites.findIndex(
      (r) => r.statusCode === 404 && typeof r.source === 'string' && r.source.includes('.git')
    );

    if (spaIndex === -1) {
      fail('vercel.json no contiene SPA rewrite hacia /index.html');
    }
    if (envBlockIndex === -1) {
      fail('vercel.json no bloquea .env con statusCode: 404');
    }
    if (gitBlockIndex === -1) {
      fail('vercel.json no bloquea .git con statusCode: 404');
    }
    if (spaIndex !== -1 && envBlockIndex !== -1 && envBlockIndex >= spaIndex) {
      fail('El bloqueo 404 de .env en vercel.json debe aparecer ANTES del SPA rewrite');
    }
    if (spaIndex !== -1 && gitBlockIndex !== -1 && gitBlockIndex >= spaIndex) {
      fail('El bloqueo 404 de .git en vercel.json debe aparecer ANTES del SPA rewrite');
    }
    if (spaIndex !== -1 && envBlockIndex !== -1 && gitBlockIndex !== -1 && envBlockIndex < spaIndex && gitBlockIndex < spaIndex) {
      ok('Hardening vercel.json válido: bloqueos 404 a .env/.git preceden al SPA rewrite');
    }
  } catch (e) {
    fail(`vercel.json inválido JSON: ${e.message}`);
  }
}

// 5. Escaneo de placeholders prohibidos en src/
function walkDir(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkDir(full));
    } else if (/\.(ts|tsx|js|jsx|css|html)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const forbiddenRegex = /\bTODO\b|\bFIXME\b|Pr[oó]ximamente/i;
const srcFiles = walkDir(path.join(ROOT, 'src'));
let forbiddenFound = false;
for (const file of srcFiles) {
  const rel = path.relative(ROOT, file);
  const text = fs.readFileSync(file, 'utf8');
  const match = text.match(forbiddenRegex);
  if (match) {
    fail(`Placeholder prohibido "${match[0]}" detectado en ${rel}`);
    forbiddenFound = true;
  }
}
if (!forbiddenFound) {
  ok(`Escaneo anti-placeholder limpio en src/ (${srcFiles.length} archivos revisados)`);
}

// 6. Ejecutar puertas técnicas obligatorias si no falló la estructura crítica
function runGate(label, cmd, args) {
  console.log(`\n--- Ejecutando ${label}: ${cmd} ${args.join(' ')} ---`);
  const res = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
  if (res.status !== 0) {
    fail(`Puerta fallida: ${label} (exit code ${res.status ?? 'null'})`);
    return false;
  }
  ok(`Puerta aprobada: ${label}`);
  return true;
}

const runChecksOnly = process.argv.includes('--structure-only');
if (!runChecksOnly) {
  runGate('TypeScript strict', 'npx', ['tsc', '--noEmit']);
  runGate('Vitest unit tests', 'npm', ['test']);
  runGate('Vite production build', 'npm', ['run', 'build']);
}

console.log('\n========================================');
if (errors.length > 0) {
  console.error(`CHECKPOINT VERIFICATION: FAILED (${errors.length} error(es))`);
  process.exit(1);
}

console.log('CHECKPOINT VERIFICATION: PASSED');
if (nextMilestone) {
  console.log(`Siguiente hito en cola: ${nextMilestone.id} [${nextMilestone.status}] — ${nextMilestone.title}`);
} else {
  console.log('Todos los hitos M0–M9 se encuentran en estado "verified".');
}
console.log('========================================');
