import * as THREE from 'three';

export type PbrMaterialPreset =
  | 'asphalt_dry'
  | 'asphalt_wet'
  | 'road_markings'
  | 'gravel'
  | 'building_facade'
  | 'foliage'
  | 'car_paint';

export interface ProceduralPbrOptions {
  readonly size?: number;
  readonly seed?: number;
  readonly normalStrength?: number;
  readonly repeatX?: number;
  readonly repeatY?: number;
  readonly baseColorHex?: string;
}

export interface ProceduralPbrSet {
  readonly preset: PbrMaterialPreset;
  readonly width: number;
  readonly height: number;
  readonly albedoMap: THREE.DataTexture;
  readonly normalMap: THREE.DataTexture;
  readonly roughnessMap: THREE.DataTexture;
  readonly heightField: Float32Array;
  readonly averageRoughness: number;
  readonly dispose: () => void;
}

export interface DecodedNormal {
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly length: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampByte(v: number): number {
  const rounded = Math.round(v);
  return rounded < 0 ? 0 : rounded > 255 ? 255 : rounded;
}

/** PRNG determinístico Mulberry32. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function parseHexRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '').trim();
  const normalized =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(normalized, 16);
  if (Number.isNaN(num)) return [56, 189, 248];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function buildTileableNoiseGrid(period: number, rng: () => number): Float32Array {
  const grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i += 1) {
    grid[i] = rng();
  }
  return grid;
}

function samplePeriodicNoise(
  grid: Float32Array,
  period: number,
  u: number,
  v: number
): number {
  const gx = ((u * period) % period + period) % period;
  const gy = ((v * period) % period + period) % period;
  const x0 = Math.floor(gx) % period;
  const y0 = Math.floor(gy) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const fx = gx - Math.floor(gx);
  const fy = gy - Math.floor(gy);
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = grid[y0 * period + x0] ?? 0;
  const n10 = grid[y0 * period + x1] ?? 0;
  const n01 = grid[y1 * period + x0] ?? 0;
  const n11 = grid[y1 * period + x1] ?? 0;

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

/**
 * Decodifica un texel RGB [0..255] de mapa de normales en espacio tangente [-1..1].
 */
export function decodeNormalRgb(r: number, g: number, b: number): DecodedNormal {
  const nx = (r / 255) * 2 - 1;
  const ny = (g / 255) * 2 - 1;
  const nz = (b / 255) * 2 - 1;
  return {
    nx,
    ny,
    nz,
    length: Math.hypot(nx, ny, nz),
  };
}

/**
 * Calcula mapa de normales Sobel 3x3 en convención OpenGL +Y (flipY = false).
 * En coordenadas de textura donde +U avanza a derecha y +V hacia arriba:
 *   nx = -strength * Gx,  ny = -strength * Gy,  nz = 1.0
 */
export function computeSobelNormalMapOpenGL(
  heightField: Float32Array,
  width: number,
  height: number,
  strength = 2.0
): Uint8Array {
  const out = new Uint8Array(width * height * 4);
  const safeStrength = Math.max(0.01, strength);

  const sample = (x: number, y: number): number => {
    const wx = ((x % width) + width) % width;
    const wy = ((y % height) + height) % height;
    return heightField[wy * width + wx] ?? 0;
  };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const hTL = sample(x - 1, y + 1);
      const hT = sample(x, y + 1);
      const hTR = sample(x + 1, y + 1);
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hBL = sample(x - 1, y - 1);
      const hB = sample(x, y - 1);
      const hBR = sample(x + 1, y - 1);

      const gx = hTR + 2 * hR + hBR - (hTL + 2 * hL + hBL);
      const gy = hTL + 2 * hT + hTR - (hBL + 2 * hB + hBR);

      const rawNx = -safeStrength * gx;
      const rawNy = -safeStrength * gy;
      const rawNz = 1.0;
      const invLen = 1 / Math.hypot(rawNx, rawNy, rawNz);

      const nx = rawNx * invLen;
      const ny = rawNy * invLen;
      const nz = rawNz * invLen;

      const idx = (y * width + x) * 4;
      out[idx] = clampByte((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  return out;
}

function configureDataTexture(
  data: Uint8Array,
  width: number,
  height: number,
  colorSpace: THREE.ColorSpace,
  repeatX: number,
  repeatY: number
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Genera de forma 100 % determinística y offline un conjunto PBR completo
 * (albedo SRGB, normalMap Sobel OpenGL +Y NoColorSpace, roughnessMap NoColorSpace).
 */
export function createProceduralPbrSet(
  preset: PbrMaterialPreset,
  options: ProceduralPbrOptions = {}
): ProceduralPbrSet {
  const size = Math.max(16, Math.min(512, Math.round(options.size ?? 128)));
  const seed = options.seed ?? 1337;
  const repeatX = options.repeatX ?? 1;
  const repeatY = options.repeatY ?? 1;
  const rng = mulberry32(seed);

  const coarseGrid = buildTileableNoiseGrid(8, rng);
  const midGrid = buildTileableNoiseGrid(16, rng);
  const fineGrid = buildTileableNoiseGrid(32, rng);

  const albedoData = new Uint8Array(size * size * 4);
  const roughnessData = new Uint8Array(size * size * 4);
  const heightField = new Float32Array(size * size);

  const [carR, carG, carB] = parseHexRgb(options.baseColorHex ?? '#38bdf8');
  let roughnessSum = 0;

  let defaultStrength = 2.0;

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const nCoarse = samplePeriodicNoise(coarseGrid, 8, u, v);
      const nMid = samplePeriodicNoise(midGrid, 16, u, v);
      const nFine = samplePeriodicNoise(fineGrid, 32, u, v);
      const micro = rng();
      const idx = y * size + x;
      const pIdx = idx * 4;

      let r = 64;
      let g = 64;
      let b = 64;
      let rough = 0.85;
      let h = 0.5;

      switch (preset) {
        case 'asphalt_dry': {
          defaultStrength = 2.6;
          const aggregate = nCoarse * 0.3 + nMid * 0.35 + nFine * 0.25 + micro * 0.1;
          const base = 42 + aggregate * 34;
          const glint = micro > 0.96 ? 18 : 0;
          r = base + glint;
          g = base + 2 + glint;
          b = base + 5 + glint;
          rough = 0.8 + aggregate * 0.12;
          h = aggregate;
          break;
        }
        case 'asphalt_wet': {
          defaultStrength = 1.9;
          const aggregate = nCoarse * 0.28 + nMid * 0.34 + nFine * 0.26 + micro * 0.12;
          const puddleMask = nCoarse > 0.54 ? clamp01((nCoarse - 0.54) / 0.16) : 0;
          const dryBase = 24 + aggregate * 22;
          const wetDark = dryBase * (1 - puddleMask * 0.42);
          r = wetDark;
          g = wetDark + 2 + puddleMask * 3;
          b = wetDark + 7 + puddleMask * 10;
          rough = (0.56 + aggregate * 0.1) * (1 - puddleMask) + 0.12 * puddleMask;
          // Charcos aplanan el relieve para reflejo especular nítido.
          h = aggregate * (1 - puddleMask) + 0.5 * puddleMask;
          break;
        }
        case 'road_markings': {
          defaultStrength = 2.2;
          const inStripe = u >= 0.18 && u <= 0.82 && (v >= 0.08 && v <= 0.92);
          if (inStripe) {
            const wear = nMid * 0.18 + micro * 0.08;
            r = 228 - wear * 32;
            g = 232 - wear * 30;
            b = 236 - wear * 28;
            rough = 0.34 + wear * 0.24;
            h = 0.72 + nFine * 0.18;
          } else {
            const base = 36 + nMid * 20;
            r = base;
            g = base + 2;
            b = base + 5;
            rough = 0.84;
            h = 0.28 + nFine * 0.15;
          }
          break;
        }
        case 'gravel': {
          defaultStrength = 3.2;
          const pebble = nMid * 0.42 + nFine * 0.4 + micro * 0.18;
          const tone = 88 + nCoarse * 38 + pebble * 46;
          r = tone + 6;
          g = tone + 2;
          b = tone - 8;
          rough = 0.86 + nFine * 0.1;
          h = pebble;
          break;
        }
        case 'building_facade': {
          defaultStrength = 2.8;
          const cellU = (u * 4) % 1;
          const cellV = (v * 4) % 1;
          const isWindow = cellU > 0.22 && cellU < 0.78 && cellV > 0.24 && cellV < 0.8;
          if (isWindow) {
            const reflection = (cellU + cellV) * 0.5;
            r = 26 + reflection * 26;
            g = 44 + reflection * 38;
            b = 68 + reflection * 50;
            rough = 0.14 + nFine * 0.05;
            h = 0.18;
          } else {
            const mortar = cellU < 0.04 || cellU > 0.96 || cellV < 0.04 || cellV > 0.96;
            const concrete = 96 + nCoarse * 26 + nMid * 18 - (mortar ? 24 : 0);
            r = concrete;
            g = concrete + 2;
            b = concrete + 6;
            rough = 0.78 + nFine * 0.12;
            h = mortar ? 0.48 : 0.78 + nFine * 0.08;
          }
          break;
        }
        case 'foliage': {
          defaultStrength = 2.4;
          const cluster = nCoarse * 0.35 + nMid * 0.35 + nFine * 0.3;
          r = 24 + cluster * 38;
          g = 76 + cluster * 88;
          b = 28 + cluster * 30;
          rough = 0.48 + (1 - cluster) * 0.2;
          h = cluster;
          break;
        }
        case 'car_paint': {
          defaultStrength = 0.5;
          const flake = (micro - 0.5) * 12;
          r = carR + flake;
          g = carG + flake;
          b = carB + flake;
          rough = 0.18 + micro * 0.08;
          h = 0.5 + (micro - 0.5) * 0.06;
          break;
        }
      }

      const clampedRough = clamp01(rough);
      roughnessSum += clampedRough;
      heightField[idx] = clamp01(h);

      albedoData[pIdx] = clampByte(r);
      albedoData[pIdx + 1] = clampByte(g);
      albedoData[pIdx + 2] = clampByte(b);
      albedoData[pIdx + 3] = 255;

      const rByte = clampByte(clampedRough * 255);
      roughnessData[pIdx] = rByte;
      roughnessData[pIdx + 1] = rByte;
      roughnessData[pIdx + 2] = rByte;
      roughnessData[pIdx + 3] = 255;
    }
  }

  const normalData = computeSobelNormalMapOpenGL(
    heightField,
    size,
    size,
    options.normalStrength ?? defaultStrength
  );

  const albedoMap = configureDataTexture(
    albedoData,
    size,
    size,
    THREE.SRGBColorSpace,
    repeatX,
    repeatY
  );
  const normalMap = configureDataTexture(
    normalData,
    size,
    size,
    THREE.NoColorSpace,
    repeatX,
    repeatY
  );
  const roughnessMap = configureDataTexture(
    roughnessData,
    size,
    size,
    THREE.NoColorSpace,
    repeatX,
    repeatY
  );

  return {
    preset,
    width: size,
    height: size,
    albedoMap,
    normalMap,
    roughnessMap,
    heightField,
    averageRoughness: roughnessSum / (size * size),
    dispose: () => {
      albedoMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}
