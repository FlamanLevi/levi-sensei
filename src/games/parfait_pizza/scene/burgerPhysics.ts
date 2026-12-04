import * as THREE from 'three';
import type RAPIER_NS from '@dimforge/rapier3d-compat';
import type { RapierModule } from './pizzaPhysics';
import { hash01 } from './scatterMath';

export type BurgerLayerKind =
  | 'patty'
  | 'cheese'
  | 'bacon'
  | 'egg'
  | 'veggie'
  | 'sauce'
  | 'top_bun';

export interface BurgerLayerSpec {
  key: string;
  kind: BurgerLayerKind;
  halfHeight: number;
  radius: number;
  orderIndex: number;
}

interface LayerBodyEntry {
  key: string;
  kind: BurgerLayerKind;
  halfHeight: number;
  radius: number;
  orderIndex: number;
  body: RAPIER_NS.RigidBody;
  collider: RAPIER_NS.Collider;
  targetX: number;
  targetZ: number;
  targetYaw: number;
  prevVy: number;
  squishAmp: number;
  squishTime: number;
  settleTimer: number;
}

export interface BurgerLayerTransform {
  key: string;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  scaleXZ: number;
  scaleY: number;
}

const GRAVITY_Y = -16.5;
const FIXED_DT = 1 / 60;
export const BURGER_BOTTOM_BUN_TOP_Y = 0.34;

// Scratch math objects (zero per-frame GC churn)
const _curQ = new THREE.Quaternion();
const _invQ = new THREE.Quaternion();
const _targetQ = new THREE.Quaternion();
const _deltaQ = new THREE.Quaternion();
const _euler = new THREE.Euler();

function getLayerPhysicsParams(kind: BurgerLayerKind): {
  restitution: number;
  density: number;
  squishGain: number;
} {
  switch (kind) {
    case 'patty':
      return { restitution: 0.2, density: 1.25, squishGain: 0.26 };
    case 'top_bun':
      return { restitution: 0.18, density: 0.9, squishGain: 0.24 };
    case 'cheese':
      return { restitution: 0.08, density: 0.72, squishGain: 0.14 };
    case 'bacon':
      return { restitution: 0.14, density: 0.78, squishGain: 0.14 };
    case 'egg':
      return { restitution: 0.16, density: 0.85, squishGain: 0.22 };
    case 'sauce':
      return { restitution: 0.04, density: 0.45, squishGain: 0.14 };
    case 'veggie':
    default:
      return { restitution: 0.2, density: 0.68, squishGain: 0.18 };
  }
}

/**
 * Local-space Rapier 3D Soft-Rail Stack Physics for the Retro Burger Diner.
 *
 * Every patty, cheese slice, bacon strip, egg, veggie, sauce swirl, and the top sesame bun
 * drops from above with real gravity, rigid-body collisions, and juicy elastic squish-and-bounce
 * on impact—while a deep impenetrable bun floor, post-step monotonic stack bounds, and a soft
 * vertical "diner skewer" rail ensure patties never push lower patties through the bottom bun
 * and towering triple-patty burgers stay deliciously centered!
 */
export class BurgerPhysicsWorld {
  private RAPIER: RapierModule;
  private world: RAPIER_NS.World;
  private layers = new Map<string, LayerBodyEntry>();
  private orderedKeys: string[] = [];
  private accumulator = 0;
  private disposed = false;

  // Cushion bounce of the toasted bottom bun whenever a heavy patty or top bun lands
  public bottomBunSquishAmp = 0;
  public bottomBunSquishTime = 0;

  constructor(RAPIER: RapierModule) {
    this.RAPIER = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: GRAVITY_Y, z: 0 });
    this.world.integrationParameters.dt = FIXED_DT;
    this.world.integrationParameters.numSolverIterations = 10;
    this.buildBottomBunFloor();
  }

  private buildBottomBunFloor(): void {
    const RAPIER = this.RAPIER;
    const floorBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    // Thick impenetrable slab whose top face sits cleanly at BURGER_BOTTOM_BUN_TOP_Y
    const halfH = 1.2;
    const floorDesc = RAPIER.ColliderDesc.cylinder(halfH, 1.35)
      .setTranslation(0, BURGER_BOTTOM_BUN_TOP_Y - halfH, 0)
      .setFriction(0.95)
      .setRestitution(0.14);
    this.world.createCollider(floorDesc, floorBody);
  }

  public syncStack(specs: readonly BurgerLayerSpec[], snap: boolean): void {
    if (this.disposed) return;

    const nextKeySet = new Set(specs.map((s) => s.key));
    let removedAny = false;

    // 1. Remove layers no longer in the burger
    for (const [key, entry] of this.layers.entries()) {
      if (!nextKeySet.has(key)) {
        this.world.removeRigidBody(entry.body);
        this.layers.delete(key);
        removedAny = true;
      }
    }

    // 2. Detect if a new layer is being inserted UNDER existing layers (e.g. Single -> Double/Triple
    //    after cheese/veggies were already added) so upper layers lift cleanly instead of inverting!
    let firstInsertedIndex = specs.length;
    for (let i = 0; i < specs.length; i++) {
      if (!this.layers.has(specs[i].key)) {
        firstInsertedIndex = i;
        break;
      }
    }

    // Compute resting top of existing layers strictly below the insertion point
    let belowTopY = BURGER_BOTTOM_BUN_TOP_Y;
    for (let i = 0; i < firstInsertedIndex; i++) {
      const existing = this.layers.get(specs[i].key);
      if (existing) {
        const top = existing.body.translation().y + existing.halfHeight;
        if (top > belowTopY) belowTopY = top;
      }
    }

    // 3. Spawn new layers & reposition any existing layers that belong ABOVE a newly inserted layer
    let dropOffset = 0;
    let stackedCursorY = BURGER_BOTTOM_BUN_TOP_Y;
    const RAPIER = this.RAPIER;

    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      const existing = this.layers.get(spec.key);
      if (existing) {
        existing.orderIndex = i;
        const targetFloorCenterY = stackedCursorY + existing.halfHeight;
        stackedCursorY += existing.halfHeight * 2;

        if (i > firstInsertedIndex) {
          // Existing upper layer sits above a newly inserted lower layer (e.g. cheese above patty_1):
          // Lift it cleanly above the drop column so it settles right on top of the new patty!
          const curP = existing.body.translation();
          const liftY = snap
            ? targetFloorCenterY + 0.015
            : Math.max(curP.y, belowTopY + 0.95 + dropOffset * 0.28 + existing.halfHeight);
          dropOffset++;
          existing.body.setTranslation({ x: curP.x, y: liftY, z: curP.z }, true);
          existing.body.setLinvel({ x: 0, y: -0.25, z: 0 }, true);
          existing.prevVy = -0.25;
          existing.settleTimer = 0;
          existing.body.wakeUp();
        } else if (removedAny || firstInsertedIndex < specs.length) {
          existing.settleTimer = 0;
          existing.body.wakeUp();
        }
        continue;
      }

      const h1 = hash01(i * 197 + spec.key.length * 43 + 11);
      const h2 = hash01(i * 311 + spec.key.length * 67 + 29);
      const h3 = hash01(i * 419 + spec.key.length * 89 + 53);

      // Tiny handcrafted horizontal micro-offset (kept tight so burger looks appetizing, not sloppy)
      const jitterR = spec.kind === 'top_bun' || spec.kind === 'patty' ? 0.022 : 0.045;
      const targetX = (h1 - 0.5) * jitterR * 2;
      const targetZ = (h2 - 0.5) * jitterR * 2;
      const targetYaw = h3 * Math.PI * 2;

      const spawnY = snap
        ? stackedCursorY + spec.halfHeight + 0.012
        : Math.max(belowTopY, stackedCursorY) + spec.halfHeight + 0.92 + dropOffset * 0.28;
      dropOffset++;
      stackedCursorY += spec.halfHeight * 2;

      const params = getLayerPhysicsParams(spec.kind);
      const tiltMag = snap ? 0.015 : spec.kind === 'veggie' ? 0.2 : 0.09;
      _euler.set((h1 - 0.5) * tiltMag, targetYaw, (h2 - 0.5) * tiltMag);
      _targetQ.setFromEuler(_euler);

      const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(
          targetX + (snap ? 0 : (h2 - 0.5) * 0.04),
          spawnY,
          targetZ + (snap ? 0 : (h1 - 0.5) * 0.04),
        )
        .setRotation({ x: _targetQ.x, y: _targetQ.y, z: _targetQ.z, w: _targetQ.w })
        .setLinvel(0, snap ? -0.15 : -0.55, 0)
        .setAngvel(
          snap
            ? { x: 0, y: 0, z: 0 }
            : {
                x: (h1 - 0.5) * (spec.kind === 'veggie' ? 2.8 : 1.1),
                y: (h3 - 0.5) * 1.8,
                z: (h2 - 0.5) * (spec.kind === 'veggie' ? 2.8 : 1.1),
              },
        )
        .setLinearDamping(1.45)
        .setAngularDamping(4.2)
        .setCcdEnabled(true)
        .setCanSleep(true);

      const body = this.world.createRigidBody(bodyDesc);
      const colliderDesc = RAPIER.ColliderDesc.cylinder(
        Math.max(0.016, spec.halfHeight),
        Math.max(0.36, spec.radius * 0.9),
      )
        .setFriction(0.92)
        .setRestitution(params.restitution)
        .setDensity(params.density);
      const collider = this.world.createCollider(colliderDesc, body);

      this.layers.set(spec.key, {
        key: spec.key,
        kind: spec.kind,
        halfHeight: spec.halfHeight,
        radius: spec.radius,
        orderIndex: i,
        body,
        collider,
        targetX,
        targetZ,
        targetYaw,
        prevVy: snap ? 0 : -0.55,
        squishAmp: 0,
        squishTime: 0,
        settleTimer: 0,
      });
    }

    this.orderedKeys = specs.map((s) => s.key);
  }

  /**
   * Playful Burger Accordion Squish & Bounce (Builder mode):
   * Pops the stack upward with a lively staggered wave so patties, cheese, and veggies bounce
   * and squish right back down onto the toasted bun!
   */
  public squishAll(intensity = 1.0): void {
    if (this.disposed) return;
    const seedNow = Math.floor(performance.now());
    this.bottomBunSquishAmp = 0.16 * intensity;
    this.bottomBunSquishTime = 0;

    for (let i = 0; i < this.orderedKeys.length; i++) {
      const entry = this.layers.get(this.orderedKeys[i]);
      if (!entry) continue;
      const h1 = hash01(i * 131 + seedNow);
      const h2 = hash01(i * 257 + seedNow + 17);
      entry.settleTimer = 0;
      entry.squishAmp = Math.min(0.28, (0.14 + (entry.kind === 'patty' ? 0.1 : 0)) * intensity);
      entry.squishTime = 0;
      entry.body.wakeUp();
      entry.body.setLinvel(
        {
          x: (h1 - 0.5) * 0.35 * intensity,
          y: (2.1 + i * 0.34) * intensity,
          z: (h2 - 0.5) * 0.35 * intensity,
        },
        true,
      );
      entry.body.setAngvel(
        {
          x: (h1 - 0.5) * 3.0 * intensity,
          y: (h2 - 0.5) * 2.0 * intensity,
          z: (h1 - 0.5) * 3.0 * intensity,
        },
        true,
      );
    }
  }

  public pulseLayer(key: string): void {
    if (this.disposed) return;
    const target = this.layers.get(key);
    if (!target) return;
    target.squishAmp = 0.26;
    target.squishTime = 0;
    target.settleTimer = 0;
    target.body.wakeUp();
    target.body.setLinvel({ x: 0, y: 2.0, z: 0 }, true);
    target.body.setAngvel({ x: 0.8, y: 2.4, z: -0.8 }, true);
  }

  public step(dt: number): void {
    if (this.disposed) return;

    // Advance bottom bun cushion squish timer
    if (this.bottomBunSquishAmp > 0.002) {
      this.bottomBunSquishTime += dt;
      if (this.bottomBunSquishTime > 0.55) {
        this.bottomBunSquishAmp = 0;
      }
    }

    if (this.layers.size === 0) return;

    this.accumulator = Math.min(this.accumulator + dt, FIXED_DT * 3);
    while (this.accumulator >= FIXED_DT) {
      this.applySoftRailForces(FIXED_DT);
      this.world.step();
      this.enforceFloorAndStackBounds();
      this.detectImpacts(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }
  }

  public fastForward(steps = 75): void {
    if (this.disposed || this.layers.size === 0) return;
    for (let i = 0; i < steps; i++) {
      this.applySoftRailForces(FIXED_DT);
      this.world.step();
      this.enforceFloorAndStackBounds();
    }
    for (const entry of this.layers.values()) {
      entry.squishAmp = 0;
      entry.prevVy = 0;
    }
    this.bottomBunSquishAmp = 0;
  }

  /**
   * Post-step non-penetration guard: guarantees bottom-most patty can NEVER be pushed down
   * into the toasted bottom bun, and no upper patty/topping can crush through layers below it!
   */
  private enforceFloorAndStackBounds(): void {
    let minBaseY = BURGER_BOTTOM_BUN_TOP_Y;

    for (let i = 0; i < this.orderedKeys.length; i++) {
      const entry = this.layers.get(this.orderedKeys[i]);
      if (!entry) continue;

      const pos = entry.body.translation();
      const minCenterY = minBaseY + entry.halfHeight * 0.97;
      let resolvedY = pos.y;

      if (resolvedY < minCenterY) {
        resolvedY = minCenterY;
        const vel = entry.body.linvel();
        entry.body.setTranslation({ x: pos.x, y: resolvedY, z: pos.z }, true);
        if (vel.y < 0) {
          entry.body.setLinvel({ x: vel.x * 0.85, y: 0, z: vel.z * 0.85 }, true);
        }
      }

      // Advance floor envelope so the next layer rests cleanly atop this one without sinking through
      minBaseY = resolvedY + entry.halfHeight * 0.94;
    }
  }

  private applySoftRailForces(dt: number): void {
    for (const entry of this.layers.values()) {
      if (entry.squishAmp > 0.002) {
        entry.squishTime += dt;
        if (entry.squishTime > 0.58) {
          entry.squishAmp = 0;
        }
      }

      if (entry.body.isSleeping()) continue;

      const pos = entry.body.translation();
      const vel = entry.body.linvel();
      entry.prevVy = vel.y;

      // Soft horizontal centering rail ("invisible diner skewer") so towering stacks never topple
      const dx = entry.targetX - pos.x;
      const dz = entry.targetZ - pos.z;
      const springK = 40.0;
      const dampK = 4.6;
      let vx = vel.x + (dx * springK - vel.x * dampK) * dt;
      let vz = vel.z + (dz * springK - vel.z * dampK) * dt;

      // Hard radial safety clamp at r <= 0.12
      const radial = Math.hypot(pos.x, pos.z);
      if (radial > 0.12) {
        const s = 0.12 / radial;
        entry.body.setTranslation({ x: pos.x * s, y: pos.y, z: pos.z * s }, true);
        vx *= 0.4;
        vz *= 0.4;
      }

      // Floor guard using bottom face (centerY - halfHeight)
      let vy = vel.y;
      const minCenterY = BURGER_BOTTOM_BUN_TOP_Y + entry.halfHeight * 0.97;
      if (pos.y < minCenterY) {
        entry.body.setTranslation({ x: pos.x, y: minCenterY, z: pos.z }, true);
        vy = Math.max(0, vy);
      }
      entry.body.setLinvel({ x: vx, y: vy, z: vz }, true);

      // Gentle upright orientation spring (lets veggies & patties wobble on landing, then settle flat!)
      const q = entry.body.rotation();
      _curQ.set(q.x, q.y, q.z, q.w);
      _euler.set(0, entry.targetYaw, 0);
      _targetQ.setFromEuler(_euler);
      _invQ.copy(_curQ).invert();
      _deltaQ.copy(_targetQ).multiply(_invQ);
      if (_deltaQ.w < 0) {
        _deltaQ.set(-_deltaQ.x, -_deltaQ.y, -_deltaQ.z, -_deltaQ.w);
      }
      const angVel = entry.body.angvel();
      const rotK = 24.0;
      entry.body.setAngvel(
        {
          x: angVel.x + _deltaQ.x * rotK * dt * 2.0,
          y: angVel.y + _deltaQ.y * rotK * dt * 1.2,
          z: angVel.z + _deltaQ.z * rotK * dt * 2.0,
        },
        true,
      );

      // Put calmly settled layers to sleep for ~0 ms idle CPU
      const speedSq = vx * vx + vy * vy + vz * vz;
      if (speedSq < 0.003 && dx * dx + dz * dz < 0.002) {
        entry.settleTimer += dt;
        if (entry.settleTimer > 0.45) {
          entry.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          entry.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
          entry.body.sleep();
        }
      } else {
        entry.settleTimer = 0;
      }
    }
  }

  private detectImpacts(_dt: number): void {
    for (let i = 0; i < this.orderedKeys.length; i++) {
      const entry = this.layers.get(this.orderedKeys[i]);
      if (!entry || entry.body.isSleeping()) continue;

      const curVy = entry.body.linvel().y;
      const deltaVy = curVy - entry.prevVy;
      // Sharp upward velocity change while falling -> impact! Trigger juicy squash-and-stretch!
      if (entry.prevVy < -0.95 && deltaVy > 0.85) {
        const params = getLayerPhysicsParams(entry.kind);
        const impactStrength = Math.min(1.0, Math.abs(entry.prevVy) / 5.4);
        const newAmp = params.squishGain * (0.48 + impactStrength * 0.52);
        if (newAmp > entry.squishAmp * 0.7) {
          entry.squishAmp = newAmp;
          entry.squishTime = 0;
        }
        // Sympathetic cushion squish ripple into lower patties & toasted bottom bun!
        if (entry.kind === 'patty' || entry.kind === 'top_bun') {
          this.bottomBunSquishAmp = Math.max(this.bottomBunSquishAmp, 0.13 * impactStrength);
          this.bottomBunSquishTime = 0;
          for (let j = 0; j < i; j++) {
            const below = this.layers.get(this.orderedKeys[j]);
            if (below && below.kind === 'patty') {
              const rippleAmp = 0.15 * impactStrength * Math.pow(0.75, i - 1 - j);
              if (rippleAmp > below.squishAmp * 0.7) {
                below.squishAmp = rippleAmp;
                below.squishTime = 0;
              }
            }
          }
        }
      }
    }
  }

  public getBottomBunSquish(): { scaleXZ: number; scaleY: number } {
    if (this.bottomBunSquishAmp <= 0.002) return { scaleXZ: 1, scaleY: 1 };
    const t = this.bottomBunSquishTime;
    const wave = Math.sin(t * 24) * Math.exp(-t * 7.5) * this.bottomBunSquishAmp;
    return {
      scaleY: Math.max(0.82, 1 - wave),
      scaleXZ: 1 + wave * 0.38,
    };
  }

  public getLayerTransforms(): BurgerLayerTransform[] {
    const out: BurgerLayerTransform[] = [];
    for (let i = 0; i < this.orderedKeys.length; i++) {
      const entry = this.layers.get(this.orderedKeys[i]);
      if (!entry) continue;
      const p = entry.body.translation();
      const q = entry.body.rotation();

      let scaleY = 1;
      let scaleXZ = 1;
      if (entry.squishAmp > 0.002) {
        const t = entry.squishTime;
        const wave = Math.sin(t * 26) * Math.exp(-t * 7.2) * entry.squishAmp;
        scaleY = Math.max(0.72, 1 - wave);
        scaleXZ = 1 + wave * 0.42;
      }

      out.push({
        key: entry.key,
        x: p.x,
        y: p.y,
        z: p.z,
        qx: q.x,
        qy: q.y,
        qz: q.z,
        qw: q.w,
        scaleXZ,
        scaleY,
      });
    }
    return out;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.layers.clear();
    this.orderedKeys = [];
    this.world.free();
  }
}
