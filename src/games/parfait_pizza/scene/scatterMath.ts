/**
 * Pure deterministic off-screen projectile throw & scatter kinematics for 3D pizza toppings.
 * Uses exact quadratic Bezier parabolic path interpolation from off-screen coordinates to the
 * pizza surface, with zero Three.js dependencies and zero per-frame allocations.
 */

export interface ScatterPieceSpec {
  pieceIndex: number;
  groupSeed: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetRotX: number;
  targetRotY: number;
  targetRotZ: number;
  baseScale: number;
  startX: number;
  startY: number;
  startZ: number;
  ctrlX: number;
  ctrlY: number;
  ctrlZ: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  delay: number;
  duration: number;
}

export interface ScatterPose {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

export function createEmptyScatterPose(): ScatterPose {
  return {
    x: 0,
    y: 0,
    z: 0,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
  };
}

/** Deterministic pseudo-random number in [0, 1) from an integer seed. */
export function hash01(seed: number): number {
  let x = (seed | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x = (x ^ (x >>> 16)) >>> 0;
  return x / 4294967296;
}

/**
 * Computes off-screen launch coordinates and quadratic Bezier arc control point for a given
 * local throw angle, mutating `spec` in place (zero allocations).
 */
export function retargetScatterOrigin(spec: ScatterPieceSpec, localThrowAngle: number): void {
  const s = spec.groupSeed * 1009 + spec.pieceIndex * 97 + 17;

  const fanAngle = localThrowAngle + (hash01(s + 1) - 0.5) * 0.52;
  const offscreenRadius = 4.2 + hash01(s + 2) * 1.1;

  const startX = Math.cos(fanAngle) * offscreenRadius;
  const startZ = Math.sin(fanAngle) * offscreenRadius;
  const startY = spec.targetY + 2.55 + hash01(s + 3) * 0.85;

  const lateralJitter = (hash01(s + 4) - 0.5) * 0.45;
  const perpX = -Math.sin(fanAngle) * lateralJitter;
  const perpZ = Math.cos(fanAngle) * lateralJitter;

  spec.startX = startX;
  spec.startY = startY;
  spec.startZ = startZ;
  spec.ctrlX = startX * 0.44 + spec.targetX * 0.56 + perpX;
  spec.ctrlZ = startZ * 0.44 + spec.targetZ * 0.56 + perpZ;
  spec.ctrlY = spec.targetY + 2.05 + hash01(s + 12) * 0.55;
}

/**
 * Generates deterministic off-screen projectile launch parameters for a single pizza topping piece.
 */
export function createScatterPieceSpec(
  pieceIndex: number,
  groupSeed: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  targetRotX: number,
  targetRotY: number,
  targetRotZ: number,
  baseScale = 1,
): ScatterPieceSpec {
  const s = groupSeed * 1009 + pieceIndex * 97 + 17;

  const delay = pieceIndex === 0 ? 0 : 0.02 + hash01(s + 5) * 0.34;
  const rawDuration = 0.54 + hash01(s + 6) * 0.12;
  const duration = Math.min(rawDuration, 1 - delay);

  const dirX = hash01(s + 7) > 0.5 ? 1 : -1;
  const dirZ = hash01(s + 8) > 0.5 ? 1 : -1;
  const spinX = dirX * (2.6 + hash01(s + 9) * 3.4);
  const spinY = (hash01(s + 10) - 0.5) * 5.2;
  const spinZ = dirZ * (2.0 + hash01(s + 11) * 3.0);

  const spec: ScatterPieceSpec = {
    pieceIndex,
    groupSeed,
    targetX,
    targetY,
    targetZ,
    targetRotX,
    targetRotY,
    targetRotZ,
    baseScale,
    startX: 0,
    startY: 0,
    startZ: 0,
    ctrlX: 0,
    ctrlY: 0,
    ctrlZ: 0,
    spinX,
    spinY,
    spinZ,
    delay,
    duration,
  };

  const defaultThrowAngle = ((groupSeed * 1.61803398875) % 1) * Math.PI * 2;
  retargetScatterOrigin(spec, defaultThrowAngle);
  return spec;
}

/**
 * Evaluates a piece's off-screen projectile interpolation, tumble, and landing bounce into `out`.
 * Returns `true` if the piece should be visible, `false` if hidden.
 */
export function evaluateScatterInto(
  spec: ScatterPieceSpec,
  groupProgress: number,
  isEntering: boolean,
  out: ScatterPose,
): boolean {
  const p = Math.max(0, Math.min(1, groupProgress));

  if (p <= 0.001) {
    out.x = spec.startX;
    out.y = spec.startY;
    out.z = spec.startZ;
    out.rotX = spec.targetRotX;
    out.rotY = spec.targetRotY;
    out.rotZ = spec.targetRotZ;
    out.scaleX = 0;
    out.scaleY = 0;
    out.scaleZ = 0;
    return false;
  }

  if (p >= 0.999) {
    out.x = spec.targetX;
    out.y = spec.targetY;
    out.z = spec.targetZ;
    out.rotX = spec.targetRotX;
    out.rotY = spec.targetRotY;
    out.rotZ = spec.targetRotZ;
    out.scaleX = spec.baseScale;
    out.scaleY = spec.baseScale;
    out.scaleZ = spec.baseScale;
    return true;
  }

  if (!isEntering) {
    const lift = 1 - p;
    const scale = spec.baseScale * Math.pow(p, 1.35);
    out.x = spec.targetX;
    out.y = spec.targetY + lift * 0.42;
    out.z = spec.targetZ;
    out.rotX = spec.targetRotX + lift * 0.45;
    out.rotY = spec.targetRotY + lift * 0.65;
    out.rotZ = spec.targetRotZ;
    out.scaleX = scale;
    out.scaleY = scale;
    out.scaleZ = scale;
    return scale > 0.004;
  }

  const localT = (p - spec.delay) / spec.duration;
  if (localT <= 0) {
    out.x = spec.startX;
    out.y = spec.startY;
    out.z = spec.startZ;
    out.rotX = spec.targetRotX + spec.spinX;
    out.rotY = spec.targetRotY + spec.spinY;
    out.rotZ = spec.targetRotZ + spec.spinZ;
    out.scaleX = 0;
    out.scaleY = 0;
    out.scaleZ = 0;
    return false;
  }

  if (localT >= 1) {
    out.x = spec.targetX;
    out.y = spec.targetY;
    out.z = spec.targetZ;
    out.rotX = spec.targetRotX;
    out.rotY = spec.targetRotY;
    out.rotZ = spec.targetRotZ;
    out.scaleX = spec.baseScale;
    out.scaleY = spec.baseScale;
    out.scaleZ = spec.baseScale;
    return true;
  }

  const FLIGHT_END = 0.86;
  if (localT < FLIGHT_END) {
    const rawU = localT / FLIGHT_END;
    const u = 1 - Math.pow(1 - rawU, 1.35);
    const inv = 1 - u;
    const w0 = inv * inv;
    const w1 = 2 * inv * u;
    const w2 = u * u;

    out.x = w0 * spec.startX + w1 * spec.ctrlX + w2 * spec.targetX;
    out.y = w0 * spec.startY + w1 * spec.ctrlY + w2 * spec.targetY;
    out.z = w0 * spec.startZ + w1 * spec.ctrlZ + w2 * spec.targetZ;

    const spinRemain = Math.pow(1 - rawU, 1.45);
    out.rotX = spec.targetRotX + spec.spinX * spinRemain;
    out.rotY = spec.targetRotY + spec.spinY * spinRemain;
    out.rotZ = spec.targetRotZ + spec.spinZ * spinRemain;

    out.scaleX = spec.baseScale;
    out.scaleY = spec.baseScale;
    out.scaleZ = spec.baseScale;
    return true;
  }

  const b = (localT - FLIGHT_END) / (1 - FLIGHT_END);
  const bounceSin = Math.sin(b * Math.PI);

  out.x = spec.targetX;
  out.z = spec.targetZ;
  out.y = spec.targetY + bounceSin * 0.056;
  out.rotX = spec.targetRotX;
  out.rotY = spec.targetRotY;
  out.rotZ = spec.targetRotZ;
  out.scaleX = spec.baseScale * (1 + bounceSin * 0.08);
  out.scaleY = spec.baseScale * (1 - bounceSin * 0.15);
  out.scaleZ = spec.baseScale * (1 + bounceSin * 0.08);
  return true;
}
