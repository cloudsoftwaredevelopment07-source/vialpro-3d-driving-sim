/**
 * Grabador circular Float32Array a 10 Hz (16 floats/frame = 37.5 KiB/min),
 * serializador binario alineado a 4 bytes ('VP3R'), interpolador temporal,
 * generador de recomendaciones correctivas y catálogo de referencia.
 * Cero dependencias de React o del DOM.
 */

import type {
  DiagnosticRecommendation,
  DrivingFaultEvent,
  FaultSeverity,
  ReplayFrameSample,
  ReplayPackage,
  ReplayPinEvent,
  ReplaySessionMeta,
  SifNearMissEvent,
} from '../../types';
import {
  REPLAY_FLOATS_PER_FRAME,
  REPLAY_SAMPLE_RATE_HZ,
} from '../../types/replay';
import type { LiveSimState } from '../sim/liveSimState';

export const REPLAY_CHANNEL = {
  TIME_S: 0,
  X: 1,
  Y: 2,
  Z: 3,
  YAW_RAD: 4,
  PITCH_RAD: 5,
  ROLL_RAD: 6,
  STEERING_RAD: 7,
  SPEED_KMH: 8,
  RPM: 9,
  GEAR: 10,
  THROTTLE: 11,
  FRONT_BRAKE: 12,
  REAR_BRAKE: 13,
  CLUTCH: 14,
  LTR_OR_LEAN: 15,
} as const;

const SAMPLE_INTERVAL_S = 1 / REPLAY_SAMPLE_RATE_HZ;
const BINARY_MAGIC = [0x56, 0x50, 0x33, 0x52] as const; // 'VP3R'
const BINARY_VERSION = 1;
const HEADER_BYTES = 16;

const SEVERITY_RANK: Record<FaultSeverity, number> = {
  L: 1,
  D: 2,
  E: 3,
};

const CATEGORY_LABELS: Record<string, string> = {
  stop_signal: 'STOP / Semáforo / Ceda',
  pedestrian: 'Paso peatonal',
  collision: 'Colisión',
  curb_invasion: 'Invasión de acera',
  moto_fall: 'Caída de moto',
  speeding: 'Exceso velocidad',
  stall: 'Calado de motor',
  following_distance: 'Distancia seguimiento',
  ttc_critical: 'TTC crítico',
  turn_signal: 'Intermitente',
  headlights: 'Luces nocturnas',
  driveline_4h_dry: '4H en seco',
  ltr_critical: 'LTR crítico',
  parking: 'Estacionamiento',
  a2_time: 'Tiempo A2 (>25 s)',
  a2_speed: 'Velocidad A2 (<50)',
  sif_ttc: 'Evento SIF',
};

interface InternalPin {
  id: string;
  timeS: number;
  absFrameSeq: number;
  severity: FaultSeverity | 'SIF';
  label: string;
  detail: string;
  category?: ReplayPinEvent['category'];
  positionX?: number;
  positionZ?: number;
  speedKmh?: number;
}

function normalizeAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngleRad(a: number, b: number, t: number): number {
  const delta = normalizeAngleRad(b - a);
  return normalizeAngleRad(a + delta * t);
}

function writeSampleInto(target: Float32Array, baseOffset: number, s: ReplayFrameSample): void {
  target[baseOffset + REPLAY_CHANNEL.TIME_S] = s.timeS;
  target[baseOffset + REPLAY_CHANNEL.X] = s.x;
  target[baseOffset + REPLAY_CHANNEL.Y] = s.y;
  target[baseOffset + REPLAY_CHANNEL.Z] = s.z;
  target[baseOffset + REPLAY_CHANNEL.YAW_RAD] = s.yawRad;
  target[baseOffset + REPLAY_CHANNEL.PITCH_RAD] = s.pitchRad;
  target[baseOffset + REPLAY_CHANNEL.ROLL_RAD] = s.rollRad;
  target[baseOffset + REPLAY_CHANNEL.STEERING_RAD] = s.steeringRad;
  target[baseOffset + REPLAY_CHANNEL.SPEED_KMH] = s.speedKmh;
  target[baseOffset + REPLAY_CHANNEL.RPM] = s.rpm;
  target[baseOffset + REPLAY_CHANNEL.GEAR] = s.gear;
  target[baseOffset + REPLAY_CHANNEL.THROTTLE] = s.throttle;
  target[baseOffset + REPLAY_CHANNEL.FRONT_BRAKE] = s.frontBrake;
  target[baseOffset + REPLAY_CHANNEL.REAR_BRAKE] = s.rearBrake;
  target[baseOffset + REPLAY_CHANNEL.CLUTCH] = s.clutch;
  target[baseOffset + REPLAY_CHANNEL.LTR_OR_LEAN] = s.ltrOrLean;
}

export function extractReplaySampleFromLiveState(
  state: LiveSimState,
  timeS: number
): ReplayFrameSample {
  return {
    timeS,
    x: state.x,
    y: state.y,
    z: state.z,
    yawRad: state.yawRad,
    pitchRad: state.pitchRad,
    rollRad: state.rollRad,
    steeringRad: state.steeringRad,
    speedKmh: state.speedKmh,
    rpm: state.rpm,
    gear: state.gear,
    throttle: state.throttle,
    frontBrake: state.frontBrake,
    rearBrake: state.rearBrake,
    clutch: state.clutch,
    ltrOrLean: state.vehicleId === 'moto-cb300r' ? state.leanDeg : state.ltr,
  };
}

export class ReplayRecorder {
  public readonly maxFrames: number;
  private readonly buffer: Float32Array;
  private writeCursor = 0;
  private storedFrames = 0;
  private totalFramesWritten = 0;
  private elapsedS = 0;
  private sampleAccumS = 0;
  private pins: InternalPin[] = [];
  private seenFaultSeverityById = new Map<string, FaultSeverity>();
  private seenSifIds = new Set<string>();

  constructor(maxFrames = 3000) {
    if (!Number.isInteger(maxFrames) || maxFrames < 1) {
      throw new Error('maxFrames debe ser un entero positivo');
    }
    this.maxFrames = maxFrames;
    this.buffer = new Float32Array(maxFrames * REPLAY_FLOATS_PER_FRAME);
  }

  public getFrameCount(): number {
    return this.storedFrames;
  }

  public getTotalFramesWritten(): number {
    return this.totalFramesWritten;
  }

  public getElapsedS(): number {
    return this.elapsedS;
  }

  public getBufferByteLength(): number {
    return this.storedFrames * REPLAY_FLOATS_PER_FRAME * 4;
  }

  public reset(): void {
    this.buffer.fill(0);
    this.writeCursor = 0;
    this.storedFrames = 0;
    this.totalFramesWritten = 0;
    this.elapsedS = 0;
    this.sampleAccumS = 0;
    this.pins = [];
    this.seenFaultSeverityById.clear();
    this.seenSifIds.clear();
  }

  public recordSample(sample: ReplayFrameSample): number {
    const baseOffset = this.writeCursor * REPLAY_FLOATS_PER_FRAME;
    writeSampleInto(this.buffer, baseOffset, sample);

    const absFrameSeq = this.totalFramesWritten;
    this.writeCursor = (this.writeCursor + 1) % this.maxFrames;
    this.totalFramesWritten += 1;
    if (this.storedFrames < this.maxFrames) {
      this.storedFrames += 1;
    }

    const oldestSeq = this.totalFramesWritten - this.storedFrames;
    if (oldestSeq > 0 && this.pins.length > 0) {
      this.pins = this.pins.filter((p) => p.absFrameSeq >= oldestSeq);
    }
    return absFrameSeq;
  }

  public addPin(
    pin: Omit<ReplayPinEvent, 'frameIndex'> & { absFrameSeq?: number }
  ): void {
    const latestSeq = Math.max(0, this.totalFramesWritten - 1);
    const absFrameSeq = pin.absFrameSeq ?? latestSeq;
    const oldestSeq = this.totalFramesWritten - this.storedFrames;
    if (this.storedFrames > 0 && absFrameSeq < oldestSeq) {
      return;
    }
    this.pins.push({
      id: pin.id,
      timeS: pin.timeS,
      absFrameSeq,
      severity: pin.severity,
      label: pin.label,
      detail: pin.detail,
      category: pin.category,
      positionX: pin.positionX,
      positionZ: pin.positionZ,
      speedKmh: pin.speedKmh,
    });
  }

  public ingestAuditorEvents(
    faults: readonly DrivingFaultEvent[],
    sifEvents: readonly SifNearMissEvent[]
  ): void {
    const latestSeq = Math.max(0, this.totalFramesWritten - 1);
    const oldestSeq = this.totalFramesWritten - this.storedFrames;

    for (const fault of faults) {
      const prevSev = this.seenFaultSeverityById.get(fault.id);
      if (prevSev === undefined) {
        this.seenFaultSeverityById.set(fault.id, fault.severity);
        this.pins.push({
          id: fault.id,
          timeS: fault.timestampS,
          absFrameSeq: latestSeq,
          severity: fault.severity,
          label: CATEGORY_LABELS[fault.category] ?? fault.category,
          detail: fault.message,
          category: fault.category,
          positionX: fault.positionX,
          positionZ: fault.positionZ,
          speedKmh: fault.speedKmh,
        });
      } else if (SEVERITY_RANK[fault.severity] > SEVERITY_RANK[prevSev]) {
        this.seenFaultSeverityById.set(fault.id, fault.severity);
        const existing = this.pins.find((p) => p.id === fault.id);
        if (existing) {
          existing.severity = fault.severity;
          existing.detail = fault.message;
          existing.timeS = fault.timestampS;
          existing.absFrameSeq = latestSeq;
          existing.positionX = fault.positionX;
          existing.positionZ = fault.positionZ;
          existing.speedKmh = fault.speedKmh;
        } else if (latestSeq >= oldestSeq) {
          this.pins.push({
            id: fault.id,
            timeS: fault.timestampS,
            absFrameSeq: latestSeq,
            severity: fault.severity,
            label: CATEGORY_LABELS[fault.category] ?? fault.category,
            detail: fault.message,
            category: fault.category,
            positionX: fault.positionX,
            positionZ: fault.positionZ,
            speedKmh: fault.speedKmh,
          });
        }
      }
    }

    for (const sif of sifEvents) {
      if (this.seenSifIds.has(sif.id)) continue;
      this.seenSifIds.add(sif.id);
      this.pins.push({
        id: sif.id,
        timeS: sif.timestampS,
        absFrameSeq: latestSeq,
        severity: 'SIF',
        label: `Evento SIF (TTC ${sif.ttcSeconds.toFixed(1)} s)`,
        detail: sif.reason,
        category: 'sif_ttc',
        positionX: sif.positionX,
        positionZ: sif.positionZ,
      });
    }
  }

  public step(
    dtSeconds: number,
    state: LiveSimState,
    faults: readonly DrivingFaultEvent[] = [],
    sifEvents: readonly SifNearMissEvent[] = []
  ): void {
    if (dtSeconds <= 0) return;

    if (this.totalFramesWritten === 0) {
      this.recordSample(extractReplaySampleFromLiveState(state, 0));
    }

    this.elapsedS += dtSeconds;
    this.sampleAccumS += dtSeconds;

    while (this.sampleAccumS >= SAMPLE_INTERVAL_S - 1e-9) {
      this.sampleAccumS -= SAMPLE_INTERVAL_S;
      const sampleTime = Math.max(0, this.elapsedS - Math.max(0, this.sampleAccumS));
      this.recordSample(
        extractReplaySampleFromLiveState(state, Number(sampleTime.toFixed(3)))
      );
    }

    if (faults.length > 0 || sifEvents.length > 0) {
      this.ingestAuditorEvents(faults, sifEvents);
    }
  }

  public exportOrderedFrames(): Float32Array {
    const out = new Float32Array(this.storedFrames * REPLAY_FLOATS_PER_FRAME);
    if (this.storedFrames === 0) return out;

    const startSlot =
      this.storedFrames < this.maxFrames ? 0 : this.writeCursor;

    for (let i = 0; i < this.storedFrames; i += 1) {
      const srcSlot = (startSlot + i) % this.maxFrames;
      const srcOffset = srcSlot * REPLAY_FLOATS_PER_FRAME;
      const dstOffset = i * REPLAY_FLOATS_PER_FRAME;
      out.set(
        this.buffer.subarray(srcOffset, srcOffset + REPLAY_FLOATS_PER_FRAME),
        dstOffset
      );
    }
    return out;
  }

  public exportPins(): ReplayPinEvent[] {
    if (this.storedFrames === 0) return [];
    const oldestSeq = this.totalFramesWritten - this.storedFrames;
    const maxIdx = Math.max(0, this.storedFrames - 1);

    return this.pins
      .filter((p) => p.absFrameSeq >= oldestSeq)
      .map((p) => ({
        id: p.id,
        timeS: p.timeS,
        frameIndex: Math.min(maxIdx, Math.max(0, p.absFrameSeq - oldestSeq)),
        severity: p.severity,
        label: p.label,
        detail: p.detail,
        category: p.category,
        positionX: p.positionX,
        positionZ: p.positionZ,
        speedKmh: p.speedKmh,
      }))
      .sort((a, b) => a.timeS - b.timeS);
  }

  public buildPackage(
    metaInput: Omit<
      ReplaySessionMeta,
      'durationS' | 'frameCount' | 'sampleRateHz' | 'floatsPerFrame' | 'pins'
    >
  ): ReplayPackage {
    const frames = this.exportOrderedFrames();
    const frameCount = frames.length / REPLAY_FLOATS_PER_FRAME;
    const durationS =
      frameCount > 0
        ? frames[(frameCount - 1) * REPLAY_FLOATS_PER_FRAME + REPLAY_CHANNEL.TIME_S] ?? 0
        : 0;
    return {
      meta: {
        ...metaInput,
        durationS: Number(durationS.toFixed(3)),
        frameCount,
        sampleRateHz: REPLAY_SAMPLE_RATE_HZ,
        floatsPerFrame: REPLAY_FLOATS_PER_FRAME,
        pins: this.exportPins(),
      },
      frames,
    };
  }
}

export function serializeReplayBinary(pkg: ReplayPackage): ArrayBuffer {
  const frameCount = pkg.frames.length / REPLAY_FLOATS_PER_FRAME;
  if (!Number.isInteger(frameCount) || frameCount !== pkg.meta.frameCount) {
    throw new Error(
      `Desajuste entre frameCount (${pkg.meta.frameCount}) y longitud de Float32Array (${pkg.frames.length})`
    );
  }

  const encoder = new TextEncoder();
  const metaBytes = encoder.encode(JSON.stringify(pkg.meta));
  const paddedMetaLen = (metaBytes.byteLength + 3) & ~3;
  const frameBytesLen = pkg.frames.length * 4;
  const totalBytes = HEADER_BYTES + paddedMetaLen + frameBytesLen;

  const out = new ArrayBuffer(totalBytes);
  const bytes = new Uint8Array(out);
  const view = new DataView(out);

  for (let i = 0; i < 4; i += 1) {
    bytes[i] = BINARY_MAGIC[i]!;
  }
  view.setUint16(4, BINARY_VERSION, true);
  view.setUint16(6, REPLAY_FLOATS_PER_FRAME, true);
  view.setUint32(8, frameCount, true);
  view.setUint32(12, metaBytes.byteLength, true);

  bytes.set(metaBytes, HEADER_BYTES);
  const floatOffset = HEADER_BYTES + paddedMetaLen;
  for (let i = 0; i < pkg.frames.length; i += 1) {
    view.setFloat32(floatOffset + i * 4, pkg.frames[i]!, true);
  }
  return out;
}

export function deserializeReplayBinary(buffer: ArrayBuffer): ReplayPackage {
  if (buffer.byteLength < HEADER_BYTES) {
    throw new Error('Buffer binario de replay truncado (cabecera < 16 bytes)');
  }
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  for (let i = 0; i < 4; i += 1) {
    if (bytes[i] !== BINARY_MAGIC[i]) {
      throw new Error('Cabecera mágica inválida en replay binario (esperado VP3R)');
    }
  }
  const version = view.getUint16(4, true);
  if (version !== BINARY_VERSION) {
    throw new Error(`Versión de replay binario no soportada: ${version}`);
  }
  const floatsPerFrame = view.getUint16(6, true);
  if (floatsPerFrame !== REPLAY_FLOATS_PER_FRAME) {
    throw new Error(
      `floatsPerFrame incompatible: ${floatsPerFrame} (esperado ${REPLAY_FLOATS_PER_FRAME})`
    );
  }
  const frameCount = view.getUint32(8, true);
  const metaByteLength = view.getUint32(12, true);
  const paddedMetaLen = (metaByteLength + 3) & ~3;
  const expectedTotal = HEADER_BYTES + paddedMetaLen + frameCount * REPLAY_FLOATS_PER_FRAME * 4;

  if (buffer.byteLength !== expectedTotal) {
    throw new Error(
      `Tamaño de buffer inválido: ${buffer.byteLength} bytes (esperados ${expectedTotal})`
    );
  }

  const decoder = new TextDecoder();
  const metaJson = decoder.decode(bytes.subarray(HEADER_BYTES, HEADER_BYTES + metaByteLength));
  const meta = JSON.parse(metaJson) as ReplaySessionMeta;

  const floatCount = frameCount * REPLAY_FLOATS_PER_FRAME;
  const frames = new Float32Array(floatCount);
  const floatOffset = HEADER_BYTES + paddedMetaLen;
  for (let i = 0; i < floatCount; i += 1) {
    frames[i] = view.getFloat32(floatOffset + i * 4, true);
  }

  return { meta, frames };
}

export function decodeReplayFrame(
  frames: Float32Array,
  frameIndex: number
): ReplayFrameSample {
  const frameCount = Math.floor(frames.length / REPLAY_FLOATS_PER_FRAME);
  if (frameCount === 0) {
    return {
      timeS: 0,
      x: 0,
      y: 0,
      z: 0,
      yawRad: 0,
      pitchRad: 0,
      rollRad: 0,
      steeringRad: 0,
      speedKmh: 0,
      rpm: 750,
      gear: 0,
      throttle: 0,
      frontBrake: 0,
      rearBrake: 0,
      clutch: 1,
      ltrOrLean: 0,
    };
  }
  const clampedIdx = Math.min(frameCount - 1, Math.max(0, frameIndex));
  const base = clampedIdx * REPLAY_FLOATS_PER_FRAME;
  return {
    timeS: frames[base + REPLAY_CHANNEL.TIME_S]!,
    x: frames[base + REPLAY_CHANNEL.X]!,
    y: frames[base + REPLAY_CHANNEL.Y]!,
    z: frames[base + REPLAY_CHANNEL.Z]!,
    yawRad: frames[base + REPLAY_CHANNEL.YAW_RAD]!,
    pitchRad: frames[base + REPLAY_CHANNEL.PITCH_RAD]!,
    rollRad: frames[base + REPLAY_CHANNEL.ROLL_RAD]!,
    steeringRad: frames[base + REPLAY_CHANNEL.STEERING_RAD]!,
    speedKmh: frames[base + REPLAY_CHANNEL.SPEED_KMH]!,
    rpm: frames[base + REPLAY_CHANNEL.RPM]!,
    gear: frames[base + REPLAY_CHANNEL.GEAR]!,
    throttle: frames[base + REPLAY_CHANNEL.THROTTLE]!,
    frontBrake: frames[base + REPLAY_CHANNEL.FRONT_BRAKE]!,
    rearBrake: frames[base + REPLAY_CHANNEL.REAR_BRAKE]!,
    clutch: frames[base + REPLAY_CHANNEL.CLUTCH]!,
    ltrOrLean: frames[base + REPLAY_CHANNEL.LTR_OR_LEAN]!,
  };
}

export function sampleReplayAtTime(
  frames: Float32Array,
  frameCount: number,
  targetTimeS: number
): ReplayFrameSample {
  if (frameCount <= 1) {
    return decodeReplayFrame(frames, 0);
  }
  const tStart = frames[REPLAY_CHANNEL.TIME_S]!;
  const tEnd = frames[(frameCount - 1) * REPLAY_FLOATS_PER_FRAME + REPLAY_CHANNEL.TIME_S]!;
  if (targetTimeS <= tStart) return decodeReplayFrame(frames, 0);
  if (targetTimeS >= tEnd) return decodeReplayFrame(frames, frameCount - 1);

  // Búsqueda binaria O(log N) del intervalo [lo, lo+1]
  let lo = 0;
  let hi = frameCount - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    const tMid = frames[mid * REPLAY_FLOATS_PER_FRAME + REPLAY_CHANNEL.TIME_S]!;
    if (tMid <= targetTimeS) lo = mid;
    else hi = mid;
  }

  const a = decodeReplayFrame(frames, lo);
  const b = decodeReplayFrame(frames, hi);
  const span = Math.max(1e-6, b.timeS - a.timeS);
  const alpha = Math.min(1, Math.max(0, (targetTimeS - a.timeS) / span));

  return {
    timeS: lerp(a.timeS, b.timeS, alpha),
    x: lerp(a.x, b.x, alpha),
    y: lerp(a.y, b.y, alpha),
    z: lerp(a.z, b.z, alpha),
    yawRad: lerpAngleRad(a.yawRad, b.yawRad, alpha),
    pitchRad: lerp(a.pitchRad, b.pitchRad, alpha),
    rollRad: lerp(a.rollRad, b.rollRad, alpha),
    steeringRad: lerp(a.steeringRad, b.steeringRad, alpha),
    speedKmh: lerp(a.speedKmh, b.speedKmh, alpha),
    rpm: lerp(a.rpm, b.rpm, alpha),
    gear: a.gear,
    throttle: lerp(a.throttle, b.throttle, alpha),
    frontBrake: lerp(a.frontBrake, b.frontBrake, alpha),
    rearBrake: lerp(a.rearBrake, b.rearBrake, alpha),
    clutch: lerp(a.clutch, b.clutch, alpha),
    ltrOrLean: lerp(a.ltrOrLean, b.ltrOrLean, alpha),
  };
}

export function generateDiagnosticRecommendations(
  pkg: ReplayPackage
): DiagnosticRecommendation[] {
  const recs: DiagnosticRecommendation[] = [];
  const addedKeys = new Set<string>();
  const isMoto = pkg.meta.vehicleId === 'moto-cb300r';

  const pushUnique = (key: string, rec: DiagnosticRecommendation) => {
    if (addedKeys.has(key)) return;
    addedKeys.add(key);
    recs.push(rec);
  };

  for (const pin of pkg.meta.pins) {
    switch (pin.category) {
      case 'stop_signal':
        pushUnique('stop_signal', {
          id: 'rec-stop-signal',
          severity: pin.severity,
          title: 'Doble detención en STOP y lectura de fases semafóricas',
          detail:
            'Detén completamente las ruedas (0 km/h) antes de la línea y vuelve a avanzar solo al confirmar despeje lateral.',
          normativeRef: 'DGT Marzo 2026 — Señalización (E)',
          relatedModuleId: 'mod-6',
          relatedMissionId: 'm08-urban-signals',
        });
        break;
      case 'pedestrian':
        pushUnique('pedestrian', {
          id: 'rec-pedestrian',
          severity: pin.severity,
          title: 'Prioridad peatonal y escaneo de ángulos ocultos',
          detail:
            'Cubre el freno al aproximarte a pasos de cebra con vehículos detenidos en paralelo; el peatón siempre tiene prioridad.',
          normativeRef: 'DGT Marzo 2026 — Peatones (E)',
          relatedModuleId: 'mod-7',
          relatedMissionId: 'm08-urban-signals',
        });
        break;
      case 'speeding':
        pushUnique('speeding', {
          id: 'rec-speeding',
          severity: pin.severity,
          title: 'Ajuste preventivo al límite de la vía',
          detail:
            'Mantén margen de 3–5 km/h bajo la velocidad máxima para evitar el escalado L -> D -> E durante un mismo episodio.',
          normativeRef: 'DGT Marzo 2026 — Límites',
          relatedModuleId: 'mod-6',
          relatedMissionId: 'm10-highway-mobil',
        });
        break;
      case 'stall':
        pushUnique('stall', {
          id: 'rec-stall',
          severity: pin.severity,
          title: 'Modulación en Zona de Fricción (0.65–0.28)',
          detail:
            'Sostén el embrague 1 s en el punto de mordida mientras añades acelerador suave antes de liberar completamente el pedal.',
          normativeRef: 'MSF Friction Zone · Módulo 2',
          relatedModuleId: 'mod-2',
          relatedMissionId: 'm01-friction-start',
        });
        break;
      case 'following_distance':
      case 'sif_ttc':
      case 'ttc_critical':
        pushUnique('defensive_gap', {
          id: 'rec-defensive-gap',
          severity: pin.severity,
          title: 'Ampliar brecha Smith >= 3 s y mitigar eventos SIF',
          detail:
            'Con carga en batea o calzada húmeda, incrementa el intervalo a 4 s para evitar frenadas de emergencia y TTC crítico.',
          normativeRef: 'Smith 5 Keys · Prevención SIF',
          relatedModuleId: 'mod-7',
          relatedMissionId: 'm11-urban-night-rain',
        });
        break;
      case 'turn_signal':
        pushUnique('turn_signal', {
          id: 'rec-turn-signal',
          severity: pin.severity,
          title: 'Regla RSM (Retrovisor–Señal–Maniobra)',
          detail:
            'Activa intermitentes (Z/X) con al menos 3 segundos de anticipación en cambios de carril, salidas de glorieta y estacionamiento.',
          normativeRef: 'DGT Marzo 2026 — Señalización (L)',
          relatedModuleId: 'mod-6',
          relatedMissionId: 'm09-roundabout',
        });
        break;
      case 'headlights':
        pushUnique('headlights', {
          id: 'rec-headlights',
          severity: pin.severity,
          title: 'Alumbrado obligatorio en noche o lluvia',
          detail:
            'Enciende las luces de cruce (tecla L) antes de iniciar marcha nocturna o bajo precipitación intensa.',
          normativeRef: 'DGT Marzo 2026 — Alumbrado',
          relatedModuleId: 'mod-8',
          relatedMissionId: 'm11-urban-night-rain',
        });
        break;
      case 'driveline_4h_dry':
        pushUnique('driveline_4h_dry', {
          id: 'rec-4h-dry',
          severity: pin.severity,
          title: 'Evitar tracción 4H en curvas secas cerradas',
          detail:
            'Desactiva 4H y vuelve a 2H sobre asfalto seco para prevenir driveline binding, tirones y sobrecarga en semiejes.',
          normativeRef: 'Manual 4x4 Pick-Up · Falta D',
          relatedModuleId: 'mod-2',
          relatedMissionId: 'm04-pickup-ramp',
        });
        break;
      case 'ltr_critical':
        pushUnique('ltr_critical', {
          id: 'rec-ltr-critical',
          severity: pin.severity,
          title: 'Reducción de velocidad en curva con CG elevado',
          detail:
            'La carga en batea eleva h_CG y reduce el índice SSF (Hilux 1.14 -> 0.99); frena en línea recta antes de trazar la curva.',
          normativeRef: 'NHTSA SSF / LTR',
          relatedModuleId: 'mod-4',
          relatedMissionId: 'm04-pickup-ramp',
        });
        break;
      case 'moto_fall':
      case 'a2_time':
      case 'a2_speed':
        pushUnique('moto_a2', {
          id: 'rec-moto-a2',
          severity: pin.severity,
          title: 'Dosificación 70/30, contramanillar y ritmo A2',
          detail:
            'Alcanza >= 50 km/h en recta con aceleración progresiva, aplica frenada 70/30 antes del obstáculo y evita frenar inclinado en pintura húmeda.',
          normativeRef: 'DGT Destreza A2 · MSF',
          relatedModuleId: 'mod-5',
          relatedMissionId: 'm03-moto-fast-a2',
        });
        break;
      case 'parking':
        pushUnique('parking', {
          id: 'rec-parking',
          severity: pin.severity,
          title: 'Referencias de ejes y batalla larga al estacionar',
          detail:
            'Usa espejos laterales y un único movimiento limpio de marcha atrás para no sobresalir del cajón ni exceder correcciones.',
          normativeRef: 'DGT Destreza B · Estacionamiento',
          relatedModuleId: 'mod-5',
          relatedMissionId: 'm05-parking-bay',
        });
        break;
      default:
        break;
    }
  }

  // Inspección estadística del buffer Float32Array
  const frameCount = pkg.meta.frameCount;
  let maxAbsLtrOrLean = 0;
  let maxFrontBrake = 0;
  let stallDipDetected = false;
  for (let i = 0; i < frameCount; i += 1) {
    const base = i * REPLAY_FLOATS_PER_FRAME;
    const val = Math.abs(pkg.frames[base + REPLAY_CHANNEL.LTR_OR_LEAN]!);
    if (val > maxAbsLtrOrLean) maxAbsLtrOrLean = val;
    const fb = pkg.frames[base + REPLAY_CHANNEL.FRONT_BRAKE]!;
    if (fb > maxFrontBrake) maxFrontBrake = fb;
    const rpm = pkg.frames[base + REPLAY_CHANNEL.RPM]!;
    const speed = pkg.frames[base + REPLAY_CHANNEL.SPEED_KMH]!;
    if (rpm > 0 && rpm < 520 && speed < 3) stallDipDetected = true;
  }

  if (!isMoto && maxAbsLtrOrLean >= 0.72) {
    pushUnique('ltr_tele', {
      id: 'rec-ltr-tele',
      severity: 'D',
      title: `Transferencia lateral elevada (LTR ${maxAbsLtrOrLean.toFixed(2)})`,
      detail:
        'Se detectó balanceo próximo al umbral crítico 0.80. Anticipa la entrada en curva suavizando el ángulo de volante.',
      normativeRef: 'NHTSA SSF / LTR · Módulo 4',
      relatedModuleId: 'mod-4',
      relatedMissionId: 'm04-pickup-ramp',
    });
  }
  if (isMoto && maxAbsLtrOrLean >= 34) {
    pushUnique('lean_tele', {
      id: 'rec-lean-tele',
      severity: 'D',
      title: `Inclinación pronunciada (${maxAbsLtrOrLean.toFixed(1)}° Cossalter)`,
      detail:
        'Reserva margen de adherencia lateral en el círculo de Kamm cuando el neumático trasero de 150 mm incrementa el ángulo efectivo.',
      normativeRef: 'Cossalter · Círculo de Kamm',
      relatedModuleId: 'mod-4',
      relatedMissionId: 'm06-low-mu-kamm',
    });
  }
  if (stallDipDetected) {
    pushUnique('rpm_dip', {
      id: 'rec-rpm-dip',
      severity: 'L',
      title: 'Caída de RPM próxima al umbral de calado',
      detail:
        'Practica el equilibrio acelerador-embrague en el Lab 1 del Aula Virtual para estabilizar el régimen por encima del ralentí.',
      normativeRef: 'MSF Control Mecánico',
      relatedModuleId: 'mod-2',
      relatedMissionId: 'm01-friction-start',
    });
  }
  if (maxFrontBrake >= 0.85 && isMoto) {
    pushUnique('stoppie_margin', {
      id: 'rec-stoppie-margin',
      severity: 'INFO',
      title: 'Frenada delantera de alta intensidad',
      detail:
        'Mantén el reparto progresivo 70/30 sin bloquear la horquilla para conservar distancia respecto al límite stoppie (1.03 g).',
      normativeRef: 'MSF Frenado 70/30',
      relatedModuleId: 'mod-3',
      relatedMissionId: 'm03-moto-fast-a2',
    });
  }

  if (recs.length === 0) {
    recs.push({
      id: 'rec-clean-run',
      severity: 'INFO',
      title: 'Ejecución limpia sin faltas normativas registradas',
      detail:
        'Mantén el estándar defensivo aumentando progresivamente la dificultad hacia lluvia nocturna (M11) o el examen final integrador (M12).',
      normativeRef: 'DGT Marzo 2026 — Apto',
      relatedModuleId: 'mod-8',
      relatedMissionId: 'm12-final-dgt-exam',
    });
  }

  return recs;
}

/**
 * Genera 2 paquetes de replay determinísticos reales (Float32Array @ 10 Hz)
 * para análisis diagnóstico inmediato en DebriefView sin depender de archivos externos.
 */
export function createReferenceReplayCatalog(): ReplayPackage[] {
  // 1. Toyota Hilux +850 kg — Circuito urbano con calado inicial, LTR elevado y evento SIF
  const hiluxRecorder = new ReplayRecorder(400);
  const hiluxSteps = 180; // 18.0 s => 181 frames @ 10 Hz
  for (let i = 0; i <= hiluxSteps; i += 1) {
    const t = Number((i * 0.1).toFixed(1));
    const phase = t / 18;
    const x = -40 + t * 4.2;
    const z = 120 + Math.sin(phase * Math.PI * 2) * 5.2;
    const dx = 4.2;
    const dz = Math.cos(phase * Math.PI * 2) * 5.2 * ((Math.PI * 2) / 18);
    const yawRad = -Math.atan2(dz, dx);
    const inCurve = t >= 4.0 && t <= 9.5;
    const brakingForSif = t >= 11.2 && t <= 13.6;

    const speedKmh =
      t < 2.2
        ? Math.max(0, t * 4.5)
        : t < 2.8
          ? 2.0
          : brakingForSif
            ? Math.max(8, 39 - (t - 11.2) * 13.5)
            : 12 + Math.min(28, (t - 2.8) * 5.2);

    const gear = speedKmh < 2 ? 0 : speedKmh < 16 ? 1 : speedKmh < 28 ? 2 : 3;
    const clutch = t < 2.2 ? Math.max(0.28, 0.95 - t * 0.3) : t < 3.4 ? 0.48 : 0.0;
    const frontBrake = brakingForSif ? 0.72 : t > 16.5 ? 0.5 : 0;
    const throttle = brakingForSif || t > 16.5 ? 0 : t < 2.6 ? 0.25 : 0.58;
    const ltr = inCurve ? Math.sin(((t - 4.0) / 5.5) * Math.PI) * 0.82 : 0.06 * Math.sin(t);
    const rpm =
      t >= 2.2 && t <= 2.6
        ? 460
        : Math.min(3400, 740 + speedKmh * 54 + throttle * 650);

    hiluxRecorder.recordSample({
      timeS: t,
      x,
      y: 0,
      z,
      yawRad,
      pitchRad: -0.028 + frontBrake * 0.022,
      rollRad: -ltr * 0.09,
      steeringRad: inCurve ? 0.28 * Math.sin(((t - 4.0) / 5.5) * Math.PI) : 0,
      speedKmh,
      rpm,
      gear,
      throttle,
      frontBrake,
      rearBrake: frontBrake,
      clutch,
      ltrOrLean: ltr,
    });
  }
  hiluxRecorder.addPin({
    id: 'ref-pin-hilux-stall',
    timeS: 2.4,
    absFrameSeq: 24,
    severity: 'L',
    category: 'stall',
    label: 'Calado de motor',
    detail: 'Calado en salida con Hilux cargada (+850 kg) al liberar embrague fuera de zona de fricción.',
    positionX: -29.9,
    positionZ: 123.8,
    speedKmh: 2.0,
  });
  hiluxRecorder.addPin({
    id: 'ref-pin-hilux-ltr',
    timeS: 6.8,
    absFrameSeq: 68,
    severity: 'D',
    category: 'ltr_critical',
    label: 'LTR crítico',
    detail: 'LTR alcanzó 0.82 en curva con SSF 0.99 por exceso de velocidad con batea cargada.',
    positionX: -11.4,
    positionZ: 123.6,
    speedKmh: 33.0,
  });
  hiluxRecorder.addPin({
    id: 'ref-pin-hilux-sif',
    timeS: 12.1,
    absFrameSeq: 121,
    severity: 'SIF',
    category: 'sif_ttc',
    label: 'Evento SIF (TTC 1.4 s)',
    detail: 'Frenada brusca detrás de vehículo detenido en cruce urbano; brecha reducida a <1.5 s.',
    positionX: 10.8,
    positionZ: 115.4,
    speedKmh: 26.8,
  });
  hiluxRecorder.addPin({
    id: 'ref-pin-hilux-signal',
    timeS: 15.2,
    absFrameSeq: 152,
    severity: 'L',
    category: 'turn_signal',
    label: 'Intermitente',
    detail: 'Omitió señalizar el cambio de carril antes de la aproximación final.',
    positionX: 23.8,
    positionZ: 115.7,
    speedKmh: 36.2,
  });

  // 2. Honda CB300R — Circuito rápido A2 con contramanillar, Cossalter y frenada 70/30
  const motoRecorder = new ReplayRecorder(400);
  const motoSteps = 160; // 16.0 s => 161 frames @ 10 Hz
  for (let i = 0; i <= motoSteps; i += 1) {
    const t = Number((i * 0.1).toFixed(1));
    const x = -46 + t * 5.6;
    const swerve = t >= 6.0 && t <= 10.0;
    const z = 128 + (swerve ? Math.sin(((t - 6.0) / 4.0) * Math.PI * 2) * 3.4 : 0);
    const braking = t >= 11.5 && t <= 15.2;
    const speedKmh =
      t < 6.0
        ? Math.min(58, t * 10.5)
        : braking
          ? Math.max(4, 56 - (t - 11.5) * 14.2)
          : 56;
    const gear = speedKmh < 12 ? 1 : speedKmh < 26 ? 2 : speedKmh < 40 ? 3 : 4;
    const leanDeg = swerve ? Math.sin(((t - 6.0) / 4.0) * Math.PI * 2) * 36.5 : 0;
    const frontBrake = braking ? 0.88 : 0;
    const rearBrake = braking ? 0.34 : 0;
    const throttle = braking || t > 15.2 ? 0 : 0.72;
    const rpm = Math.min(9200, 1450 + speedKmh * 112);

    motoRecorder.recordSample({
      timeS: t,
      x,
      y: 0,
      z,
      yawRad: swerve ? -Math.cos(((t - 6.0) / 4.0) * Math.PI * 2) * 0.18 : 0,
      pitchRad: braking ? 0.05 : 0,
      rollRad: (leanDeg * Math.PI) / 180,
      steeringRad: swerve ? -Math.sign(leanDeg) * 0.06 : 0,
      speedKmh,
      rpm,
      gear,
      throttle,
      frontBrake,
      rearBrake,
      clutch: t < 1.2 ? 0.46 : 0,
      ltrOrLean: leanDeg,
    });
  }
  motoRecorder.addPin({
    id: 'ref-pin-moto-lean',
    timeS: 7.0,
    absFrameSeq: 70,
    severity: 'D',
    category: 'following_distance',
    label: 'Inclinación Cossalter 36.5°',
    detail: 'Esquiva rápida A2 exige margen de adherencia sobre pintura vial húmeda (μ = 0.35).',
    positionX: -6.8,
    positionZ: 131.4,
    speedKmh: 56.0,
  });
  motoRecorder.addPin({
    id: 'ref-pin-moto-brake',
    timeS: 12.6,
    absFrameSeq: 126,
    severity: 'E',
    category: 'a2_speed',
    label: 'Frenada límite A2',
    detail: 'Caso de referencia: frenada delantera intensa (88 %) próxima al límite stoppie (1.03 g).',
    positionX: 24.5,
    positionZ: 128.0,
    speedKmh: 40.4,
  });

  return [
    hiluxRecorder.buildPackage({
      id: 'ref-hilux-urban-loaded',
      createdAtIso: '2026-12-22T12:00:00Z',
      vehicleId: 'pickup-hilux',
      transmission: '6MT',
      payloadKg: 850,
      passed: false,
      overallScore: 68.5,
      missionId: 'm08-urban-signals',
      missionCode: 'M08',
      missionTitle: 'Referencia: Hilux +850 kg en cruce urbano',
      driveMode: '2H',
      timeOfDay: 'day',
      weather: 'dry',
      examMode: 'circulacion_abierta',
      faultCounts: { L: 2, D: 1, E: 0 },
    }),
    motoRecorder.buildPackage({
      id: 'ref-moto-a2-circuit',
      createdAtIso: '2026-12-22T12:30:00Z',
      vehicleId: 'moto-cb300r',
      transmission: '6MT_SEQ',
      payloadKg: 0,
      passed: false,
      overallScore: 62.0,
      missionId: 'm03-moto-fast-a2',
      missionCode: 'M03',
      missionTitle: 'Referencia: CB300R circuito rápido DGT A2',
      driveMode: 'RWD',
      timeOfDay: 'sunset',
      weather: 'dry',
      examMode: 'circuito_cerrado',
      faultCounts: { L: 0, D: 1, E: 1 },
    }),
  ];
}
