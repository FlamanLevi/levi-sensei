/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Rapier3D Crank-Paddle Capsule Physics for the Hero 3D Gachapon Machine.
 * - Lazy-loaded WASM chunk (0 KB in main bundle, zero culinary imports)
 * - Runs at PHYS_SCALE = 10 internally for crisp, zero-jitter rigid-body contacts
 * - Exports metric-scale positions & quaternions directly into Float32Arrays (0 GC/frame)
 */

import type RAPIER_NS from '@dimforge/rapier3d-compat';
import {
  CAPSULE_RADIUS,
  INTERNAL_CAPSULE_COUNT,
  type GachaMachineStyle,
} from './gachaMachineBuilder';

export type RapierModule = typeof RAPIER_NS;

const PHYS_SCALE = 10;
const GRAVITY_Y = -9.81 * PHYS_SCALE;
const FIXED_DT = 1 / 60;
const MAX_SUBSTEPS = 2;
const RESTOCK_DELAY_SEC = 0.28;

// Chamber centers & bounds (in real-world meters)
const RETRO_CENTER_Y = 0.518;
const RETRO_CLAMP_RADIUS = 0.124;

let rapierPromise: Promise<RapierModule | null> | null = null;

/**
 * Cached lazy loader for @dimforge/rapier3d-compat.
 * Handles both Vite ESM exports and Node/tsx default-wrapped exports.
 */
export function loadGachaRapier(): Promise<RapierModule | null> {
  if (!rapierPromise) {
    rapierPromise = import('@dimforge/rapier3d-compat')
      .then(async (mod) => {
        const anyMod = mod as unknown as { default?: { init?: () => Promise<void> }; init?: () => Promise<void> };
        const R = anyMod.default?.init ? (anyMod.default as unknown as RapierModule) : (mod as RapierModule);
        await R.init();
        return R;
      })
      .catch((err) => {
        console.warn('[GachaCapsulePhysics] Rapier WASM unavailable, using kinematic fallback:', err);
        return null;
      });
  }
  return rapierPromise;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function quatFromEulerY(yaw: number): { x: number; y: number; z: number; w: number } {
  const half = yaw * 0.5;
  return { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) };
}

function quatFromEulerZ(angle: number): { x: number; y: number; z: number; w: number } {
  const half = angle * 0.5;
  return { x: 0, y: 0, z: Math.sin(half), w: Math.cos(half) };
}

function multiplyQuat(
  a: { x: number; y: number; z: number; w: number },
  b: { x: number; y: number; z: number; w: number }
): { x: number; y: number; z: number; w: number } {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

export class GachaCapsulePhysicsWorld {
  public readonly style: GachaMachineStyle;
  public readonly capsuleCount: number;
  public readonly positions: Float32Array;
  public readonly quaternions: Float32Array;

  private readonly RAPIER: RapierModule;
  private readonly world: RAPIER_NS.World;
  private readonly paddleBody: RAPIER_NS.RigidBody;
  private readonly bodies: RAPIER_NS.RigidBody[] = [];
  private readonly rand: () => number;

  private accumulator = 0;
  private prevCrankAngle = 0;
  private hiddenIndex = -1;
  private restockTimer = 0;
  private disposed = false;

  constructor(
    RAPIER: RapierModule,
    style: GachaMachineStyle,
    capsuleCount = INTERNAL_CAPSULE_COUNT,
    seed = 1337
  ) {
    this.RAPIER = RAPIER;
    this.style = style;
    this.capsuleCount = capsuleCount;
    this.rand = seededRandom(style === 'modern' ? seed : seed + 7919);

    this.positions = new Float32Array(capsuleCount * 3);
    this.quaternions = new Float32Array(capsuleCount * 4);

    this.world = new RAPIER.World({ x: 0, y: GRAVITY_Y, z: 0 });
    this.world.timestep = FIXED_DT;

    // 1. Static hopper enclosure colliders (in scaled PHYS_SCALE units)
    const staticDesc = RAPIER.RigidBodyDesc.fixed();
    const hopperBody = this.world.createRigidBody(staticDesc);
    const wallT = 0.015 * PHYS_SCALE;

    if (style === 'modern') {
      // Floor & ceiling
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.16 * PHYS_SCALE, wallT, 0.13 * PHYS_SCALE)
          .setTranslation(0, 0.386 * PHYS_SCALE - wallT, 0)
          .setFriction(0.42)
          .setRestitution(0.18),
        hopperBody
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.16 * PHYS_SCALE, wallT, 0.13 * PHYS_SCALE)
          .setTranslation(0, 0.658 * PHYS_SCALE + wallT, 0)
          .setFriction(0.35),
        hopperBody
      );
      // Left & right walls (inner x = ±0.144)
      for (const sx of [-1, 1]) {
        this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(wallT, 0.15 * PHYS_SCALE, 0.13 * PHYS_SCALE)
            .setTranslation(sx * (0.144 * PHYS_SCALE + wallT), 0.522 * PHYS_SCALE, 0)
            .setFriction(0.32),
          hopperBody
        );
      }
      // Back & front walls (inner z = ±0.108)
      for (const sz of [-1, 1]) {
        this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(0.16 * PHYS_SCALE, 0.15 * PHYS_SCALE, wallT)
            .setTranslation(0, 0.522 * PHYS_SCALE, sz * (0.108 * PHYS_SCALE + wallT))
            .setFriction(0.32),
          hopperBody
        );
      }
      // Subtle angled side floor bevels near x = ±0.11 to funnel balls toward center
      for (const sx of [-1, 1]) {
        this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(0.036 * PHYS_SCALE, 0.01 * PHYS_SCALE, 0.115 * PHYS_SCALE)
            .setTranslation(sx * 0.112 * PHYS_SCALE, 0.402 * PHYS_SCALE, 0)
            .setRotation(quatFromEulerZ(sx * 0.36))
            .setFriction(0.28),
          hopperBody
        );
      }
    } else {
      // Retro spherical glass dome approximated by floor, ceiling, and 12-wall cylinder ring
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.18 * PHYS_SCALE, wallT, 0.18 * PHYS_SCALE)
          .setTranslation(0, 0.398 * PHYS_SCALE - wallT, 0)
          .setFriction(0.42)
          .setRestitution(0.18),
        hopperBody
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.18 * PHYS_SCALE, wallT, 0.18 * PHYS_SCALE)
          .setTranslation(0, 0.652 * PHYS_SCALE + wallT, 0)
          .setFriction(0.35),
        hopperBody
      );
      const wallCount = 12;
      const innerR = 0.156 * PHYS_SCALE;
      const segHalfW = Math.tan(Math.PI / wallCount) * (innerR + wallT) * 1.08;
      for (let i = 0; i < wallCount; i++) {
        const ang = (i * Math.PI * 2) / wallCount;
        const dist = innerR + wallT;
        this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(segHalfW, 0.145 * PHYS_SCALE, wallT)
            .setTranslation(Math.sin(ang) * dist, RETRO_CENTER_Y * PHYS_SCALE, Math.cos(ang) * dist)
            .setRotation(quatFromEulerY(ang))
            .setFriction(0.3),
          hopperBody
        );
      }
    }

    // 2. Kinematic cross-blade agitator paddle driven by crank rotation
    const paddleY = (style === 'modern' ? 0.415 : 0.422) * PHYS_SCALE;
    const paddleDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, paddleY, 0);
    this.paddleBody = this.world.createRigidBody(paddleDesc);

    const bladeHalfLen = 0.085 * PHYS_SCALE;
    const bladeHalfH = 0.016 * PHYS_SCALE;
    const bladeHalfT = 0.009 * PHYS_SCALE;
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(bladeHalfLen, bladeHalfH, bladeHalfT)
        .setFriction(0.45)
        .setRestitution(0.28),
      this.paddleBody
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(bladeHalfT, bladeHalfH, bladeHalfLen)
        .setFriction(0.45)
        .setRestitution(0.28),
      this.paddleBody
    );

    // 3. Spawn dynamic capsule rigid bodies in a non-overlapping layered grid
    const r = CAPSULE_RADIUS * PHYS_SCALE;
    for (let i = 0; i < capsuleCount; i++) {
      let x = 0;
      let y = 0;
      let z = 0;

      if (style === 'modern') {
        const perLayer = 6;
        const layer = Math.floor(i / perLayer);
        const slot = i % perLayer;
        const col = slot % 3;
        const row = Math.floor(slot / 3);
        const xJitter = (this.rand() - 0.5) * 0.012 + (layer % 2 === 1 ? 0.008 : -0.008);
        const zJitter = (this.rand() - 0.5) * 0.012;
        x = (-0.082 + col * 0.082 + xJitter);
        z = (-0.042 + row * 0.084 + zJitter);
        y = 0.44 + layer * 0.074;
        // Clamp softly inside modern box
        x = Math.max(-0.104, Math.min(0.104, x));
        z = Math.max(-0.068, Math.min(0.068, z));
        y = Math.min(0.618, y);
      } else {
        // Concentric layers inside retro dome
        const layer = Math.floor(i / 6);
        const slot = i % 6;
        if (slot === 0 && layer > 0) {
          x = (this.rand() - 0.5) * 0.01;
          z = (this.rand() - 0.5) * 0.01;
        } else {
          const ringAngle = ((slot + (layer % 2) * 0.5) * Math.PI * 2) / 6;
          const ringR = 0.074;
          x = Math.cos(ringAngle) * ringR + (this.rand() - 0.5) * 0.006;
          z = Math.sin(ringAngle) * ringR + (this.rand() - 0.5) * 0.006;
        }
        y = 0.455 + layer * 0.068;
        // Safety clamp inside retro sphere
        const dy = y - RETRO_CENTER_Y;
        const dist = Math.hypot(x, dy, z);
        if (dist > RETRO_CLAMP_RADIUS - 0.008) {
          const s = (RETRO_CLAMP_RADIUS - 0.008) / dist;
          x *= s;
          y = RETRO_CENTER_Y + dy * s;
          z *= s;
        }
      }

      const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x * PHYS_SCALE, y * PHYS_SCALE, z * PHYS_SCALE)
        .setRotation(
          multiplyQuat(
            quatFromEulerY(this.rand() * Math.PI * 2),
            quatFromEulerZ((this.rand() - 0.5) * Math.PI)
          )
        )
        .setLinearDamping(0.85)
        .setAngularDamping(1.1)
        .setCcdEnabled(true);

      const body = this.world.createRigidBody(bodyDesc);
      const colDesc = RAPIER.ColliderDesc.ball(r)
        .setRestitution(0.26)
        .setFriction(0.38)
        .setDensity(1.0);
      this.world.createCollider(colDesc, body);
      this.bodies.push(body);
    }

    this.syncOutputs();
  }

  public getHiddenIndex(): number {
    return this.hiddenIndex;
  }

  public triggerDispenseCollapse(): void {
    if (this.disposed || this.bodies.length === 0) return;

    // Pick lowest visible capsule to represent the one dropping down the chute
    let lowestIdx = 0;
    let lowestY = Infinity;
    for (let i = 0; i < this.bodies.length; i++) {
      const ty = this.bodies[i].translation().y;
      if (ty < lowestY) {
        lowestY = ty;
        lowestIdx = i;
      }
    }

    this.hiddenIndex = lowestIdx;
    this.restockTimer = RESTOCK_DELAY_SEC;

    // Park hidden capsule cleanly near top of chamber until restock drop
    const target = this.bodies[lowestIdx];
    const rx = (this.rand() - 0.5) * 0.06 * PHYS_SCALE;
    const rz = (this.rand() - 0.5) * 0.05 * PHYS_SCALE;
    target.setTranslation({ x: rx, y: 0.615 * PHYS_SCALE, z: rz }, true);
    target.setLinvel({ x: 0, y: 0, z: 0 }, true);
    target.setAngvel({ x: 0, y: 0, z: 0 }, true);

    // Wake remaining capsules & gently settle downward into the void
    for (let i = 0; i < this.bodies.length; i++) {
      if (i === lowestIdx) continue;
      const b = this.bodies[i];
      b.wakeUp();
      const t = b.translation();
      b.applyImpulse(
        {
          x: -t.x * 0.14,
          y: -0.06 * PHYS_SCALE,
          z: -t.z * 0.14,
        },
        true
      );
    }
  }

  public nudgePile(): void {
    if (this.disposed) return;
    for (let i = 0; i < this.bodies.length; i++) {
      if (i === this.hiddenIndex) continue;
      const b = this.bodies[i];
      b.wakeUp();
      b.applyImpulse(
        {
          x: (this.rand() - 0.5) * 0.24,
          y: (0.28 + this.rand() * 0.22) * 1.15,
          z: (this.rand() - 0.5) * 0.24,
        },
        true
      );
    }
  }

  public step(dt: number, crankAngleRad: number): void {
    if (this.disposed) return;
    const safeDt = Math.min(Math.max(dt, 0), 0.05);

    // Update kinematic agitator paddle rotation from crank angle
    this.paddleBody.setNextKinematicRotation(quatFromEulerY(crankAngleRad * 1.45));

    // Stir lower capsules physically when crank moves
    const crankDelta = crankAngleRad - this.prevCrankAngle;
    this.prevCrankAngle = crankAngleRad;
    if (Math.abs(crankDelta) > 0.002) {
      const dir = Math.sign(crankDelta);
      const strength = Math.min(0.42, Math.abs(crankDelta) * 1.85);
      for (let i = 0; i < this.bodies.length; i++) {
        if (i === this.hiddenIndex) continue;
        const b = this.bodies[i];
        b.wakeUp();
        const t = b.translation();
        const ym = t.y / PHYS_SCALE;
        if (ym < 0.48) {
          const tx = -t.z;
          const tz = t.x;
          const len = Math.max(0.1, Math.hypot(tx, tz));
          b.applyImpulse(
            {
              x: (tx / len) * strength * dir * 0.48,
              y: (0.09 + this.rand() * 0.08) * strength * 1.4,
              z: (tz / len) * strength * dir * 0.48,
            },
            true
          );
        }
      }
    }

    // Handle hidden dispensed capsule restock timer
    if (this.hiddenIndex >= 0 && this.restockTimer > 0) {
      this.restockTimer -= safeDt;
      if (this.restockTimer <= 0) {
        const restocked = this.bodies[this.hiddenIndex];
        restocked.setTranslation(
          {
            x: (this.rand() - 0.5) * 0.05 * PHYS_SCALE,
            y: 0.61 * PHYS_SCALE,
            z: (this.rand() - 0.5) * 0.04 * PHYS_SCALE,
          },
          true
        );
        restocked.setLinvel({ x: 0, y: -0.4 * PHYS_SCALE, z: 0 }, true);
        restocked.wakeUp();
        this.hiddenIndex = -1;
        this.restockTimer = 0;
      }
    }

    // Fixed-timestep sub-stepping (max 2 substeps/frame)
    this.accumulator += safeDt;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < MAX_SUBSTEPS) {
      this.world.step();
      this.accumulator -= FIXED_DT;
      steps++;
    }
    if (steps === MAX_SUBSTEPS) {
      this.accumulator = 0;
    }

    // Enforce strict chamber safety bounds (prevents any tunneling through acrylic/glass)
    for (let i = 0; i < this.bodies.length; i++) {
      if (i === this.hiddenIndex) continue;
      const b = this.bodies[i];
      const t = b.translation();
      let mx = t.x / PHYS_SCALE;
      let my = t.y / PHYS_SCALE;
      let mz = t.z / PHYS_SCALE;
      let clamped = false;

      if (this.style === 'modern') {
        const minX = -0.108;
        const maxX = 0.108;
        const minY = 0.422;
        const maxY = 0.622;
        const minZ = -0.072;
        const maxZ = 0.072;
        if (mx < minX) { mx = minX; clamped = true; }
        else if (mx > maxX) { mx = maxX; clamped = true; }
        if (my < minY) { my = minY; clamped = true; }
        else if (my > maxY) { my = maxY; clamped = true; }
        if (mz < minZ) { mz = minZ; clamped = true; }
        else if (mz > maxZ) { mz = maxZ; clamped = true; }
      } else {
        const dy = my - RETRO_CENTER_Y;
        const dist = Math.hypot(mx, dy, mz);
        if (dist > RETRO_CLAMP_RADIUS) {
          const s = RETRO_CLAMP_RADIUS / dist;
          mx *= s;
          my = RETRO_CENTER_Y + dy * s;
          mz *= s;
          clamped = true;
        }
        if (my < 0.434) {
          my = 0.434;
          clamped = true;
        }
      }

      if (clamped) {
        b.setTranslation({ x: mx * PHYS_SCALE, y: my * PHYS_SCALE, z: mz * PHYS_SCALE }, true);
        const lv = b.linvel();
        b.setLinvel({ x: lv.x * 0.4, y: lv.y * 0.4, z: lv.z * 0.4 }, true);
      }
    }

    this.syncOutputs();
  }

  private syncOutputs(): void {
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      const t = b.translation();
      const r = b.rotation();
      this.positions[i * 3 + 0] = t.x / PHYS_SCALE;
      this.positions[i * 3 + 1] = t.y / PHYS_SCALE;
      this.positions[i * 3 + 2] = t.z / PHYS_SCALE;
      this.quaternions[i * 4 + 0] = r.x;
      this.quaternions[i * 4 + 1] = r.y;
      this.quaternions[i * 4 + 2] = r.z;
      this.quaternions[i * 4 + 3] = r.w;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.bodies.length = 0;
    try {
      this.world.free();
    } catch {
      // Safe idempotent cleanup
    }
  }
}
