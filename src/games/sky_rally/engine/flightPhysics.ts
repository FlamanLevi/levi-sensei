import * as THREE from 'three';
import type { SkyFlightInput, SkyFlightMode, SkyPlanePose, SkyRingTarget } from './types';

/**
 * Arcade Star Fox–inspired Flight Physics Engine (1 unit = 1 meter).
 *
 * Supports two complementary classroom flight modes over the 135m 3D Town:
 *  1. CORRIDOR: Plane glides along a scenic closed 3D Catmull-Rom sky highway looping down
 *     Grand Boulevard (x=0), over the town landmarks, around the perimeter railway & Mt. Fuji vista.
 *     Stick smoothly adjusts lateral & vertical corridor offset with natural wing banking.
 *  2. ALL_RANGE: Full 360-degree arena flight inside a 290m x 290m bounded sky zone centered
 *     over the 3D Town, featuring auto-leveling, soft rooftop lift (y >= 17m), soft boundary
 *     auto-bank ("Returning to Sky Zone!"), and a one-tap 180-degree Immelmann U-Turn!
 */

export const ARENA_HALF_EXTENT = 145;
export const ARENA_SOFT_TURN_RADIUS = 130;
export const MIN_FLIGHT_ALTITUDE = 17.5;
export const MAX_FLIGHT_ALTITUDE = 62;

export const CORRIDOR_MAX_LATERAL = 21;
export const CORRIDOR_MIN_VERTICAL = -6.5;
export const CORRIDOR_MAX_VERTICAL = 11.5;

export const BASE_CRUISE_SPEED = 24; // m/s (~86 km/h feel over 135m town)
export const BOOST_SPEED = 40; // m/s
export const STALL_SPEED = 11.5; // m/s (turbulence penalty for wrong ring)

export const BOOST_DURATION_SEC = 2.4;
export const STALL_DURATION_SEC = 2.3;
export const UTURN_DURATION_SEC = 0.82;
export const BARREL_ROLL_DURATION_SEC = 0.65;

/** Closed scenic loop sweeping down Grand Boulevard (x=0) and around the town + foothills */
export function buildCorridorSpline(): THREE.CatmullRomCurve3 {
  const pts = [
    new THREE.Vector3(0, 26, 78),     // South Gateway approach (Northbound)
    new THREE.Vector3(0, 24, 16),     // Grand Boulevard South
    new THREE.Vector3(0, 26, -44),    // Grand Boulevard North
    new THREE.Vector3(34, 34, -88),   // Climb past North landmarks toward East
    new THREE.Vector3(94, 40, -56),   // East Railway + Tokyo Skyline vista
    new THREE.Vector3(102, 36, 16),   // East Valley sweep
    new THREE.Vector3(58, 36, 56),    // Southeast bank curving inward
    new THREE.Vector3(0, 40, 22),     // High aerial flyover above Town Center
    new THREE.Vector3(-56, 40, -10),  // Climb toward Northwest Alps
    new THREE.Vector3(-102, 38, 6),   // Wide Northwest Alpine vista bank
    new THREE.Vector3(-106, 34, 50),  // West Railway sweep (Southbound)
    new THREE.Vector3(-76, 30, 90),   // Southwest Mt. Fuji vista
    new THREE.Vector3(-30, 28, 108),  // Wide South Gateway alignment
  ];
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal');
}

export interface SplineFrame {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  heading: number;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

/** Computes a level-horizon Frenet-like frame on the corridor spline at parameter t in [0, 1) */
export function sampleCorridorFrame(spline: THREE.CatmullRomCurve3, t: number): SplineFrame {
  const wrapped = ((t % 1) + 1) % 1;
  const position = spline.getPointAt(wrapped);
  const tangent = spline.getTangentAt(wrapped).normalize();
  const right = new THREE.Vector3().crossVectors(tangent, WORLD_UP);
  if (right.lengthSq() < 1e-4) {
    right.set(1, 0, 0);
  } else {
    right.normalize();
  }
  const up = new THREE.Vector3().crossVectors(right, tangent).normalize();
  // Heading where 0 = facing -Z, +PI/2 = facing -X
  const heading = Math.atan2(-tangent.x, -tangent.z);
  return { position, tangent, right, up, heading };
}

export function createInitialPlanePose(
  mode: SkyFlightMode,
  spline?: THREE.CatmullRomCurve3,
  spawnAngleRad: number = 0
): SkyPlanePose {
  if (mode === 'CORRIDOR' && spline) {
    const frame = sampleCorridorFrame(spline, 0);
    return {
      x: frame.position.x,
      y: frame.position.y,
      z: frame.position.z,
      heading: frame.heading,
      pitch: 0,
      roll: 0,
      speed: BASE_CRUISE_SPEED,
      boosting: false,
      boostCharge: 1,
      boostRemaining: 0,
      stalled: false,
      stallRemaining: 0,
      uTurning: false,
      uTurnProgress: 0,
      barrelRollRemaining: 0,
      returningToZone: false,
      splineT: 0,
      lateralOffset: 0,
      verticalOffset: 0,
    };
  }

  // All-Range spawn on a clean ring radius ~72m looking inward toward Town Center
  const radius = 72;
  const sx = Math.sin(spawnAngleRad) * radius;
  const sz = Math.cos(spawnAngleRad) * radius;
  const heading = Math.atan2(sx, sz); // faces toward origin (0,0) since forward = (-sin(h), -cos(h))
  return {
    x: sx,
    y: 34,
    z: sz,
    heading,
    pitch: 0,
    roll: 0,
    speed: BASE_CRUISE_SPEED,
    boosting: false,
    boostCharge: 1,
    boostRemaining: 0,
    stalled: false,
    stallRemaining: 0,
    uTurning: false,
    uTurnProgress: 0,
    barrelRollRemaining: 0,
    returningToZone: false,
    splineT: 0,
    lateralOffset: 0,
    verticalOffset: 0,
  };
}

/** Normalize angle difference to [-PI, +PI] */
export function wrapAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function triggerCorrectRingBoost(pose: SkyPlanePose): void {
  pose.boosting = true;
  pose.boostRemaining = BOOST_DURATION_SEC;
  pose.boostCharge = 1;
  pose.stalled = false;
  pose.stallRemaining = 0;
  pose.barrelRollRemaining = BARREL_ROLL_DURATION_SEC;
}

export function triggerTurbulencePenalty(pose: SkyPlanePose): void {
  pose.stalled = true;
  pose.stallRemaining = STALL_DURATION_SEC;
  pose.boosting = false;
  pose.boostRemaining = 0;
}

/** Advances the aircraft one simulation frame (mutates pose in-place for zero GC pressure) */
export function stepFlightPhysics(
  pose: SkyPlanePose,
  input: SkyFlightInput,
  dtRaw: number,
  mode: SkyFlightMode,
  spline?: THREE.CatmullRomCurve3,
  splineLengthMeters: number = 780
): void {
  const dt = Math.min(Math.max(dtRaw, 0.001), 0.06);

  // 1. Timers: boost, stall, barrel roll
  if (pose.stallRemaining > 0) {
    pose.stallRemaining = Math.max(0, pose.stallRemaining - dt);
    pose.stalled = pose.stallRemaining > 0;
  } else {
    pose.stalled = false;
  }

  if (pose.boostRemaining > 0) {
    pose.boostRemaining = Math.max(0, pose.boostRemaining - dt);
    pose.boosting = pose.boostRemaining > 0;
  } else {
    pose.boosting = false;
    // Recharge manual boost gently over ~5 seconds
    pose.boostCharge = Math.min(1, pose.boostCharge + dt * 0.22);
  }

  // Trigger manual boost if charged and not stalled
  if (input.boost && !pose.boosting && !pose.stalled && pose.boostCharge >= 0.99) {
    pose.boosting = true;
    pose.boostRemaining = BOOST_DURATION_SEC * 0.75;
    pose.boostCharge = 0;
  }

  if (pose.barrelRollRemaining > 0) {
    pose.barrelRollRemaining = Math.max(0, pose.barrelRollRemaining - dt);
  }

  // Smooth target airspeed
  const targetSpeed = pose.stalled
    ? STALL_SPEED
    : pose.boosting
    ? BOOST_SPEED
    : BASE_CRUISE_SPEED;
  pose.speed += (targetSpeed - pose.speed) * Math.min(1, dt * 5.0);

  const pitchStick = input.invertPitch ? -input.steerY : input.steerY;
  const steerX = Math.max(-1, Math.min(1, input.steerX));
  const steerY = Math.max(-1, Math.min(1, pitchStick));

  // 2. CORRIDOR MODE (On-Rails Star Fox Sky Highway)
  if (mode === 'CORRIDOR' && spline) {
    pose.uTurning = false;
    pose.uTurnProgress = 0;
    pose.returningToZone = false;

    const deltaT = (pose.speed * dt) / Math.max(100, splineLengthMeters);
    pose.splineT = (pose.splineT + deltaT) % 1;

    // Lateral & vertical maneuvering inside the corridor cross-section
    const lateralSpeed = pose.stalled ? 13 : 24;
    const verticalSpeed = pose.stalled ? 9 : 15;
    pose.lateralOffset = Math.max(
      -CORRIDOR_MAX_LATERAL,
      Math.min(CORRIDOR_MAX_LATERAL, pose.lateralOffset + steerX * lateralSpeed * dt)
    );
    pose.verticalOffset = Math.max(
      CORRIDOR_MIN_VERTICAL,
      Math.min(CORRIDOR_MAX_VERTICAL, pose.verticalOffset + steerY * verticalSpeed * dt)
    );

    const frame = sampleCorridorFrame(spline, pose.splineT);
    const px = frame.position.x + frame.right.x * pose.lateralOffset;
    const py = Math.max(
      MIN_FLIGHT_ALTITUDE,
      Math.min(MAX_FLIGHT_ALTITUDE, frame.position.y + pose.verticalOffset)
    );
    const pz = frame.position.z + frame.right.z * pose.lateralOffset;

    pose.x = px;
    pose.y = py;
    pose.z = pz;

    // Expressive visual heading/pitch/roll offset so banking feels juicy
    const targetHeading = frame.heading - steerX * 0.24;
    const targetPitch = Math.asin(Math.max(-0.6, Math.min(0.6, frame.tangent.y))) + steerY * 0.34;
    const targetRoll = -steerX * 0.68;

    pose.heading = wrapAngleRad(pose.heading + wrapAngleRad(targetHeading - pose.heading) * Math.min(1, dt * 8));
    pose.pitch += (targetPitch - pose.pitch) * Math.min(1, dt * 8);
    pose.roll += (targetRoll - pose.roll) * Math.min(1, dt * 9);
    return;
  }

  // 3. ALL-RANGE MODE (360-degree Square Sky Arena — Katina / Fortuna style)
  if (input.uTurn && !pose.uTurning) {
    pose.uTurning = true;
    pose.uTurnProgress = 0;
  }

  if (pose.uTurning) {
    const prevProg = pose.uTurnProgress;
    pose.uTurnProgress = Math.min(1, pose.uTurnProgress + dt / UTURN_DURATION_SEC);
    const stepProg = pose.uTurnProgress - prevProg;

    // Immelmann loop: half-loop climb + 180° heading reversal + crisp roll recovery
    pose.heading = wrapAngleRad(pose.heading + Math.PI * stepProg);
    pose.pitch = Math.sin(pose.uTurnProgress * Math.PI) * 0.72;
    pose.roll = Math.sin(pose.uTurnProgress * Math.PI) * Math.PI;

    const fwdX = -Math.sin(pose.heading);
    const fwdZ = -Math.cos(pose.heading);
    pose.x = Math.max(-ARENA_HALF_EXTENT, Math.min(ARENA_HALF_EXTENT, pose.x + fwdX * (pose.speed * 0.55) * dt));
    pose.z = Math.max(-ARENA_HALF_EXTENT, Math.min(ARENA_HALF_EXTENT, pose.z + fwdZ * (pose.speed * 0.55) * dt));
    pose.y = Math.max(
      MIN_FLIGHT_ALTITUDE,
      Math.min(MAX_FLIGHT_ALTITUDE, pose.y + Math.sin(pose.uTurnProgress * Math.PI) * 14 * dt)
    );

    if (pose.uTurnProgress >= 1) {
      pose.uTurning = false;
      pose.uTurnProgress = 0;
      pose.pitch = 0;
      pose.roll = 0;
    }
    return;
  }

  // Soft boundary auto-bank ("Returning to Sky Zone!")
  const outsideSoft = Math.abs(pose.x) > ARENA_SOFT_TURN_RADIUS || Math.abs(pose.z) > ARENA_SOFT_TURN_RADIUS;
  pose.returningToZone = outsideSoft;

  let effectiveSteerX = steerX;
  if (outsideSoft) {
    // Desired heading pointing back toward town center (0, 0)
    const desiredHeading = Math.atan2(pose.x, pose.z);
    const diff = wrapAngleRad(desiredHeading - pose.heading);
    const autoTurn = Math.max(-1, Math.min(1, -diff * 1.4));
    effectiveSteerX = autoTurn;
  }

  // Yaw turning coupled smoothly with bank roll (left stick = -1 => +yaw turn left, +roll bank left)
  const turnRate = pose.stalled ? 1.15 : 1.78;
  pose.heading = wrapAngleRad(pose.heading - effectiveSteerX * turnRate * dt);

  // Target pitch & auto-leveling when stick released
  const targetPitch = steerY * 0.52;
  pose.pitch += (targetPitch - pose.pitch) * Math.min(1, dt * 6.5);

  const targetRoll = -effectiveSteerX * 0.78;
  pose.roll += (targetRoll - pose.roll) * Math.min(1, dt * 7.5);

  // Forward velocity vector from heading & pitch
  const cosPitch = Math.cos(pose.pitch);
  const vx = -Math.sin(pose.heading) * cosPitch * pose.speed;
  const vy = Math.sin(pose.pitch) * pose.speed;
  const vz = -Math.cos(pose.heading) * cosPitch * pose.speed;

  pose.x += vx * dt;
  pose.y += vy * dt;
  pose.z += vz * dt;

  // Hard safety clamp at outer boundary
  pose.x = Math.max(-ARENA_HALF_EXTENT, Math.min(ARENA_HALF_EXTENT, pose.x));
  pose.z = Math.max(-ARENA_HALF_EXTENT, Math.min(ARENA_HALF_EXTENT, pose.z));

  // Soft aerodynamic rooftop cushion & sky ceiling
  if (pose.y < MIN_FLIGHT_ALTITUDE) {
    pose.y = MIN_FLIGHT_ALTITUDE;
    if (pose.pitch < 0.08) pose.pitch = 0.08;
  } else if (pose.y > MAX_FLIGHT_ALTITUDE) {
    pose.y = MAX_FLIGHT_ALTITUDE;
    if (pose.pitch > -0.05) pose.pitch = -0.05;
  }
}

/**
 * Checks whether the aircraft segment from prevPos -> currPos passed through any active SkyRingTarget.
 * Uses generous classroom-friendly swept distance so fast boosted flights never tunnel through a ring.
 */
export function findTriggeredRing(
  prevX: number,
  prevY: number,
  prevZ: number,
  currX: number,
  currY: number,
  currZ: number,
  rings: SkyRingTarget[]
): SkyRingTarget | null {
  const segDx = currX - prevX;
  const segDy = currY - prevY;
  const segDz = currZ - prevZ;
  const segLenSq = segDx * segDx + segDy * segDy + segDz * segDz;

  let bestRing: SkyRingTarget | null = null;
  let bestDistSq = Infinity;

  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    if (ring.state === 'CLAIMED' || ring.state === 'TURBULENCE') continue;

    // Closest point on flight segment [prev -> curr] to ring center
    let t = 0;
    if (segLenSq > 1e-6) {
      t =
        ((ring.x - prevX) * segDx + (ring.y - prevY) * segDy + (ring.z - prevZ) * segDz) /
        segLenSq;
      t = Math.max(0, Math.min(1, t));
    }
    const cx = prevX + segDx * t;
    const cy = prevY + segDy * t;
    const cz = prevZ + segDz * t;

    const dx = ring.x - cx;
    const dy = ring.y - cy;
    const dz = ring.z - cz;
    const distSq = dx * dx + dy * dy + dz * dz;

    const hitRadius = ring.radius * 1.08;
    if (distSq <= hitRadius * hitRadius && distSq < bestDistSq) {
      bestDistSq = distSq;
      bestRing = ring;
    }
  }

  return bestRing;
}

/**
 * Generates a Corridor Gate formation (3 or 4 rings arrayed neatly across the sky highway at splineT).
 */
export function buildCorridorGateRings(
  spline: THREE.CatmullRomCurve3,
  splineT: number,
  gateIndex: number,
  options: Array<{
    cardId: string;
    labelEn: string;
    labelJa: string;
    imageUrl?: string | null;
    isCorrect: boolean;
  }>,
  ringColors: readonly string[]
): SkyRingTarget[] {
  const frame = sampleCorridorFrame(spline, splineT);
  const count = options.length;
  const spacing = count <= 3 ? 13.5 : 11.2;
  const startOffset = -((count - 1) * spacing) / 2;

  return options.map((opt, idx) => {
    const lat = startOffset + idx * spacing;
    // Slight arc so outer rings float a touch higher for fun 3D banking
    const vert = idx === 0 || idx === count - 1 ? 2.5 : -0.5;
    const rx = frame.position.x + frame.right.x * lat;
    const ry = Math.max(MIN_FLIGHT_ALTITUDE + 4, frame.position.y + vert);
    const rz = frame.position.z + frame.right.z * lat;

    return {
      id: `gate_${gateIndex}_${idx}_${opt.cardId}`,
      cardId: opt.cardId,
      labelEn: opt.labelEn,
      labelJa: opt.labelJa,
      imageUrl: opt.imageUrl,
      shapeIndex: (idx % 4) as 0 | 1 | 2 | 3,
      colorHex: ringColors[idx % ringColors.length],
      x: rx,
      y: ry,
      z: rz,
      yaw: frame.heading,
      radius: 5.4,
      isCorrect: opt.isCorrect,
      splineT,
      gateIndex,
      state: 'ACTIVE',
    };
  });
}
