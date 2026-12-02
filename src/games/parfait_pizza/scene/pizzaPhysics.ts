import * as THREE from 'three';
import type RAPIER_NS from '@dimforge/rapier3d-compat';
import type { PizzaToppingId } from '../orderRules';
import { CORN_KERNELS_PER_SPOT, type BakedToppingSample } from './pizzaBuilder';
import { hash01 } from './scatterMath';

export type PizzaDropMode = 'toss' | 'sprinkle';
export type RapierModule = typeof RAPIER_NS;

export interface PizzaSpawnSpot {
  x: number;
  z: number;
  angle: number;
}

interface PieceBodyEntry {
  body: RAPIER_NS.RigidBody;
  collider: RAPIER_NS.Collider;
  baseScale: number;
  /** Height offset of visual mesh center vs collider center (0 when centered). */
  yBias: number;
  radius: number;
  halfHeight: number;
  damping: number;
  hasEnteredPie: boolean;
}

function getToppingFootprint(toppingId: PizzaToppingId, scale: number): [number, number] {
  switch (toppingId) {
    case 'onions':
      return [0.16 * scale, 0.026 * scale];
    case 'mushrooms':
      return [0.15 * scale, 0.032 * scale];
    case 'green_peppers':
      return [0.165 * scale, 0.028 * scale];
    case 'tomatoes':
      return [0.185 * scale, 0.025 * scale];
    case 'cabbage':
      return [0.13 * scale, 0.028 * scale];
    case 'corn':
      return [0.065 * scale, 0.038 * scale];
    case 'carrots':
      return [0.135 * scale, 0.024 * scale];
    case 'cucumbers':
      return [0.16 * scale, 0.022 * scale];
    case 'potatoes':
      return [0.165 * scale, 0.03 * scale];
    case 'sausage':
    default:
      return [0.165 * scale, 0.036 * scale];
  }
}

const PIZZA_SURFACE_Y = 0.275;
const CRUST_INNER_RADIUS = 1.43;
const GRAVITY_Y = -15.5;
const FIXED_DT = 1 / 60;

// Cached singleton Rapier WASM module loader (lazy-loaded -> 0 KB in main bundle)
let rapierPromise: Promise<RapierModule | null> | null = null;

export function loadRapier(): Promise<RapierModule | null> {
  if (!rapierPromise) {
    rapierPromise = import('@dimforge/rapier3d-compat')
      .then(async (mod) => {
        await mod.init();
        return mod;
      })
      .catch((err) => {
        console.warn('[PizzaPhysics] Rapier WASM unavailable, falling back to kinematic scatter:', err);
        return null;
      });
  }
  return rapierPromise;
}

function buildToppingColliderDesc(
  RAPIER: RapierModule,
  toppingId: PizzaToppingId,
  baseScale: number,
): RAPIER_NS.ColliderDesc {
  const s = baseScale;
  switch (toppingId) {
    case 'onions':
      return RAPIER.ColliderDesc.cylinder(0.025 * s, 0.16 * s)
        .setFriction(0.86)
        .setRestitution(0.16)
        .setDensity(1.0);
    case 'mushrooms':
      return RAPIER.ColliderDesc.cuboid(0.145 * s, 0.03 * s, 0.125 * s)
        .setFriction(0.92)
        .setRestitution(0.12)
        .setDensity(1.1);
    case 'green_peppers':
      return RAPIER.ColliderDesc.cylinder(0.026 * s, 0.165 * s)
        .setFriction(0.84)
        .setRestitution(0.18)
        .setDensity(0.95);
    case 'tomatoes':
      return RAPIER.ColliderDesc.cylinder(0.023 * s, 0.18 * s)
        .setFriction(0.94)
        .setRestitution(0.1)
        .setDensity(1.3);
    case 'cabbage':
      return RAPIER.ColliderDesc.cuboid(0.13 * s, 0.024 * s, 0.055 * s)
        .setFriction(0.88)
        .setRestitution(0.14)
        .setDensity(0.75);
    case 'corn':
      return RAPIER.ColliderDesc.ball(0.048 * s)
        .setFriction(0.78)
        .setRestitution(0.24)
        .setDensity(1.05);
    case 'carrots':
      return RAPIER.ColliderDesc.cylinder(0.022 * s, 0.132 * s)
        .setFriction(0.86)
        .setRestitution(0.18)
        .setDensity(1.2);
    case 'cucumbers':
      return RAPIER.ColliderDesc.cylinder(0.02 * s, 0.155 * s)
        .setFriction(0.9)
        .setRestitution(0.12)
        .setDensity(1.15);
    case 'potatoes':
      return RAPIER.ColliderDesc.cuboid(0.16 * s, 0.028 * s, 0.088 * s)
        .setFriction(0.92)
        .setRestitution(0.12)
        .setDensity(1.35);
    case 'sausage':
    default:
      return RAPIER.ColliderDesc.cylinder(0.035 * s, 0.16 * s)
        .setFriction(0.9)
        .setRestitution(0.15)
        .setDensity(1.45);
  }
}

/**
 * Local-space Rapier 3D rigid-body physics world for the artisan pizza.
 * Models the melted mozzarella surface + raised cornicione crust bowl so
 * up to 20 tossed/sprinkled toppings (80-240 pieces) collide, lean, stack, and settle naturally—
 * then go to sleep for ~0 ms idle CPU cost on classroom iPads and school laptops.
 */
export class PizzaPhysicsWorld {
  private RAPIER: RapierModule;
  private world: RAPIER_NS.World;
  private slotBodies = new Map<number, PieceBodyEntry[]>();
  private accumulator = 0;
  private disposed = false;

  constructor(RAPIER: RapierModule) {
    this.RAPIER = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: GRAVITY_Y, z: 0 });
    this.world.integrationParameters.dt = FIXED_DT;
    this.buildStaticPizzaBowl();
  }

  private buildStaticPizzaBowl(): void {
    const RAPIER = this.RAPIER;

    // 1. Melted mozzarella cheese floor (flat top at exact y = PIZZA_SURFACE_Y)
    const floorBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const floorHalfH = 0.16;
    const floorDesc = RAPIER.ColliderDesc.cylinder(floorHalfH, 1.62)
      .setTranslation(0, PIZZA_SURFACE_Y - floorHalfH, 0)
      .setFriction(0.95)
      .setRestitution(0.12);
    this.world.createCollider(floorDesc, floorBody);

    // 2. Invisible cornicione crust containment ring (18 segments forming a generous bowl rim)
    // Top of rim sits at y ~ 1.07 so side-tossed volleys arc cleanly over it, while even a full
    // 20-topping (80-piece) Deluxe pizza pile stays snugly on the cheese during a Chef Toss!
    const segCount = 18;
    const rimRadius = CRUST_INNER_RADIUS + 0.09;
    const rimHalfW = (Math.PI * rimRadius) / segCount + 0.04;
    const rimHalfH = 0.42;
    const rimHalfD = 0.08;
    const rimCenterY = PIZZA_SURFACE_Y + rimHalfH - 0.04;

    const rimBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();

    for (let i = 0; i < segCount; i++) {
      const a = (i / segCount) * Math.PI * 2;
      const cx = Math.cos(a) * rimRadius;
      const cz = Math.sin(a) * rimRadius;
      // Tangent facing inward, tilted slightly outward at the top like a funnel into the pie
      euler.set(0.12, -a + Math.PI / 2, 0, 'YXZ');
      quat.setFromEuler(euler);

      const wallDesc = RAPIER.ColliderDesc.cuboid(rimHalfW, rimHalfH, rimHalfD)
        .setTranslation(cx, rimCenterY, cz)
        .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
        .setFriction(0.62)
        .setRestitution(0.28);
      this.world.createCollider(wallDesc, rimBody);
    }
  }

  public hasSlot(slotIndex: number): boolean {
    return this.slotBodies.has(slotIndex);
  }

  public wakeAll(): void {
    if (this.disposed) return;
    for (const entries of this.slotBodies.values()) {
      for (const entry of entries) {
        entry.body.wakeUp();
      }
    }
  }

  public removeSlot(slotIndex: number): void {
    if (this.disposed) return;
    const existing = this.slotBodies.get(slotIndex);
    if (!existing) return;
    for (const entry of existing) {
      this.world.removeRigidBody(entry.body);
    }
    this.slotBodies.delete(slotIndex);
    // Wake remaining toppings so anything resting on top of the removed piece drops naturally!
    this.wakeAll();
  }

  public clearAllSlots(): void {
    if (this.disposed) return;
    for (const entries of this.slotBodies.values()) {
      for (const entry of entries) {
        this.world.removeRigidBody(entry.body);
      }
    }
    this.slotBodies.clear();
  }

  public spawnSlot(
    slotIndex: number,
    toppingId: PizzaToppingId,
    spots: readonly PizzaSpawnSpot[],
    spawnKind: PizzaDropMode | 'settle',
    throwAngle: number,
    pieceScales?: readonly number[],
  ): void {
    if (this.disposed) return;
    this.removeSlot(slotIndex);

    const RAPIER = this.RAPIER;
    const entries: PieceBodyEntry[] = [];
    const seedBase = slotIndex * 1009 + 37;
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();

    // Expand corn spots into CORN_KERNELS_PER_SPOT kernels per spot (4 spots × 3 = 12 kernels per portion)
    const expandedTargets: { x: number; z: number; angle: number; scale: number }[] = [];
    if (toppingId === 'corn') {
      let idx = 0;
      for (let sIdx = 0; sIdx < spots.length; sIdx++) {
        const sp = spots[sIdx];
        for (let k = 0; k < CORN_KERNELS_PER_SPOT; k++) {
          const ka = (k / CORN_KERNELS_PER_SPOT) * Math.PI * 2 + sp.angle;
          const kr = k === 0 ? 0.02 : 0.092;
          const sc = pieceScales?.[idx] ?? 0.92 + (idx % 3) * 0.08;
          expandedTargets.push({
            x: sp.x + Math.cos(ka) * kr,
            z: sp.z + Math.sin(ka) * kr,
            angle: ka,
            scale: sc,
          });
          idx++;
        }
      }
    } else {
      for (let i = 0; i < spots.length; i++) {
        expandedTargets.push({
          x: spots[i].x,
          z: spots[i].z,
          angle: spots[i].angle,
          scale: pieceScales?.[i] ?? 1.0,
        });
      }
    }

    for (let i = 0; i < expandedTargets.length; i++) {
      const t = expandedTargets[i];
      const h1 = hash01(seedBase + i * 19 + 1);
      const h2 = hash01(seedBase + i * 19 + 2);
      const h3 = hash01(seedBase + i * 19 + 3);
      const h4 = hash01(seedBase + i * 19 + 4);

      let sx = t.x;
      let sy = PIZZA_SURFACE_Y + 0.25;
      let sz = t.z;
      let vx = 0;
      let vy = 0;
      let vz = 0;
      let ax = 0;
      let ay = 0;
      let az = 0;

      if (spawnKind === 'settle') {
        // Compact staggered drop so even 20 slots (80+ pieces) settle cleanly in 120 fast-forward ticks
        sx = t.x + (h1 - 0.5) * 0.08;
        sz = t.z + (h2 - 0.5) * 0.08;
        const layer = Math.floor(slotIndex / 7);
        sy = PIZZA_SURFACE_Y + 0.14 + (slotIndex % 7) * 0.06 + layer * 0.2 + i * 0.025 + h3 * 0.03;
        vy = -0.45;
        euler.set((h1 - 0.5) * 0.18, t.angle * 1.7 + h2 * 2.0, (h3 - 0.5) * 0.18);
      } else if (spawnKind === 'sprinkle') {
        // Overhead Chef Sprinkle: rains straight down from above the pie with light flutter!
        sx = t.x + (h1 - 0.5) * 0.22;
        sz = t.z + (h2 - 0.5) * 0.22;
        const sr = Math.hypot(sx, sz);
        if (sr > 1.16) {
          sx *= 1.16 / sr;
          sz *= 1.16 / sr;
        }
        sy = 1.75 + i * (toppingId === 'corn' ? 0.085 : 0.22) + h3 * 0.3;
        vx = (t.x - sx) * 0.9;
        vz = (t.z - sz) * 0.9;
        vy = -0.9 - h4 * 0.7;
        ax = (h1 - 0.5) * 7.5;
        ay = (h2 - 0.5) * 6.0;
        az = (h3 - 0.5) * 7.5;
        euler.set((h1 - 0.5) * 0.7, t.angle * 1.6, (h3 - 0.5) * 0.7);
      } else {
        // Standard Side Toss-In: ballistic parabola sailing cleanly over the tall crust bowl rim!
        const fanAngle = throwAngle + (h1 - 0.5) * 0.44;
        const launchR = 2.38 + h2 * 0.52;
        sx = Math.cos(fanAngle) * launchR;
        sz = Math.sin(fanAngle) * launchR;
        sy = 1.92 + i * (toppingId === 'corn' ? 0.055 : 0.16) + h3 * 0.3;

        const flightT = 0.44 + h4 * 0.08 + (toppingId === 'corn' ? i * 0.012 : i * 0.03);
        const aimX = t.x * 0.85;
        const aimZ = t.z * 0.85;
        const aimY = PIZZA_SURFACE_Y + 0.18;
        vx = (aimX - sx) / flightT;
        vz = (aimZ - sz) / flightT;
        vy = (aimY - sy - 0.5 * GRAVITY_Y * flightT * flightT) / flightT;

        ax = (h1 > 0.5 ? 1 : -1) * (4.0 + h2 * 5.0);
        ay = (h3 - 0.5) * 6.5;
        az = (h4 > 0.5 ? 1 : -1) * (3.5 + h1 * 4.5);
        euler.set((h1 - 0.5) * 0.8, t.angle * 1.5, (h2 - 0.5) * 0.8);
      }

      quat.setFromEuler(euler);

      const linearDamping = toppingId === 'corn' ? 0.65 : 0.92;
      const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(sx, sy, sz)
        .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
        .setLinvel(vx, vy, vz)
        .setAngvel({ x: ax, y: ay, z: az })
        .setLinearDamping(linearDamping)
        .setAngularDamping(toppingId === 'corn' ? 0.8 : 1.35)
        .setCcdEnabled(true)
        .setCanSleep(true);

      const body = this.world.createRigidBody(bodyDesc);
      const colliderDesc = buildToppingColliderDesc(RAPIER, toppingId, t.scale);
      const collider = this.world.createCollider(colliderDesc, body);
      const [radius, halfHeight] = getToppingFootprint(toppingId, t.scale);

      entries.push({
        body,
        collider,
        baseScale: t.scale,
        yBias: 0,
        radius,
        halfHeight,
        damping: linearDamping,
        hasEnteredPie: spawnKind !== 'toss',
      });
    }

    this.slotBodies.set(slotIndex, entries);
  }

  /**
   * Returns true when all toppings have settled back down onto the pizza (safe to toss again!).
   */
  public areToppingsSettled(): boolean {
    if (this.disposed) return true;
    for (const entries of this.slotBodies.values()) {
      for (const entry of entries) {
        if (entry.body.isSleeping()) continue;
        const pos = entry.body.translation();
        if (pos.y > PIZZA_SURFACE_Y + 0.55) return false;
        const v = entry.body.linvel();
        if (v.x * v.x + v.y * v.y + v.z * v.z > 0.36) return false;
      }
    }
    return true;
  }

  /**
   * Ballistic Uniform-Area Chef Toss:
   * Launches every topping high into frame while assigning each piece a shuffled landing target
   * from a jittered Golden-Angle Fermat disc (r = sqrt((k + 0.5) / N) * 1.15).
   * - Center piles burst UP & OUTWARD into open outer space
   * - Outer pieces arc UP & INWARD to fill the center (zero hollow "donut" ring!)
   * - Damping-compensated ballistic velocities + mid-air Rapier collisions yield natural, even pie coverage!
   */
  public jostleAll(intensity = 1.0): void {
    if (this.disposed) return;

    const allEntries: PieceBodyEntry[] = [];
    for (const entries of this.slotBodies.values()) {
      for (let i = 0; i < entries.length; i++) {
        allEntries.push(entries[i]);
      }
    }
    const n = allEntries.length;
    if (n === 0) return;

    const seedNow = Math.floor(performance.now());
    const GOLDEN_ANGLE = 2.399963229728653;
    const baseAngle = (seedNow % 6283) * 0.001;
    const maxTargetR = 1.15;

    // 1. Generate N uniform-area disc targets (constant density from center r~0.08 to crust r~1.15)
    const targets: [number, number][] = new Array(n);
    for (let k = 0; k < n; k++) {
      const hR = hash01(k * 173 + seedNow + 11);
      const hA = hash01(k * 293 + seedNow + 29);
      const baseR = Math.sqrt((k + 0.5) / n) * maxTargetR;
      const r = THREE.MathUtils.clamp(baseR + (hR - 0.5) * 0.09, 0.04, maxTargetR + 0.03);
      const angle = baseAngle + k * GOLDEN_ANGLE + (hA - 0.5) * 0.38;
      targets[k] = [Math.cos(angle) * r, Math.sin(angle) * r];
    }

    // 2. Fisher-Yates shuffle so every toss remixes center and outer toppings cleanly
    for (let k = n - 1; k > 0; k--) {
      const j = Math.floor(hash01(k * 409 + seedNow + 53) * (k + 1));
      const tmp = targets[k];
      targets[k] = targets[j];
      targets[j] = tmp;
    }

    // 3. Compute damping-compensated ballistic arcs to each piece's assigned landing spot
    const absG = Math.abs(GRAVITY_Y);
    const maxHorizSpeed = 3.6 * Math.max(0.85, intensity);

    for (let i = 0; i < n; i++) {
      const entry = allEntries[i];
      const [tx, tz] = targets[i];
      const pos = entry.body.translation();
      const h1 = hash01(i * 131 + seedNow + 3);
      const h2 = hash01(i * 257 + seedNow + 19);
      const h3 = hash01(i * 389 + seedNow + 7);

      entry.hasEnteredPie = true;
      entry.body.wakeUp();

      // Dramatic 4-5x chef toss launch (~1.4–1.85 units apex above the sauce, cleanly inside frame)
      const upVy = (6.45 + h3 * 1.35) * intensity;
      const startLift = Math.max(0, pos.y - PIZZA_SURFACE_Y);
      const rawFlightT = (upVy + Math.sqrt(upVy * upVy + 2 * absG * startLift)) / absG;
      // Vertical linear damping slightly shortens actual airborne duration (~0.88x vacuum flight time)
      const flightT = Math.max(0.28, rawFlightT * 0.88);

      // Analytical horizontal damping compensation: dx = v0 * (1 - e^(-c*T)) / c
      const c = entry.damping;
      const dampFactor = c > 0.001 ? c / Math.max(0.15, 1 - Math.exp(-c * flightT)) : 1 / flightT;

      let vx = (tx - pos.x) * dampFactor;
      let vz = (tz - pos.z) * dampFactor;
      const horizSpeed = Math.hypot(vx, vz);
      if (horizSpeed > maxHorizSpeed) {
        const s = maxHorizSpeed / horizSpeed;
        vx *= s;
        vz *= s;
      }

      entry.body.setLinvel({ x: vx, y: upVy, z: vz }, true);
      entry.body.setAngvel(
        {
          x: (h1 - 0.5) * 14.5 * intensity,
          y: (h2 - 0.5) * 11.0 * intensity,
          z: (h3 - 0.5) * 14.5 * intensity,
        },
        true,
      );
    }
  }

  /**
   * Hero Spotlight Interactive Pulse: gentle crisp pop so students spot the vocabulary topping clearly!
   */
  public pulseSlot(slotIndex: number): void {
    if (this.disposed) return;
    const entries = this.slotBodies.get(slotIndex);
    if (!entries) return;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const pos = entry.body.translation();
      const h = hash01(slotIndex * 97 + i * 31 + 11);
      entry.body.wakeUp();
      entry.body.setLinvel(
        {
          x: -pos.x * 0.12 + (h - 0.5) * 0.18,
          y: 2.15 + h * 0.55,
          z: -pos.z * 0.12 + (0.5 - h) * 0.18,
        },
        true,
      );
      entry.body.setAngvel(
        {
          x: (h - 0.5) * 3.8,
          y: (0.5 - h) * 3.0,
          z: (h - 0.5) * 3.8,
        },
        true,
      );
    }
  }

  public step(dt: number): void {
    if (this.disposed || this.slotBodies.size === 0) return;

    this.accumulator = Math.min(this.accumulator + dt, FIXED_DT * 3);
    let stepped = false;
    while (this.accumulator >= FIXED_DT) {
      this.world.step();
      this.accumulator -= FIXED_DT;
      stepped = true;
    }

    if (stepped) {
      this.enforceSafetyBounds();
    }
  }

  public fastForward(steps = 95): void {
    if (this.disposed || this.slotBodies.size === 0) return;
    for (let i = 0; i < steps; i++) {
      this.world.step();
    }
    this.enforceSafetyBounds();
  }

  private enforceSafetyBounds(): void {
    // Full-altitude containment for pieces that have entered the pie so even huge 5x Chef Tosses
    // never lose a single topping over the crust, while fresh incoming side-tosses fly in freely!
    const maxSafeR = CRUST_INNER_RADIUS - 0.1;
    for (const entries of this.slotBodies.values()) {
      for (const entry of entries) {
        if (entry.body.isSleeping()) continue;
        const p = entry.body.translation();
        const r = Math.hypot(p.x, p.z);

        if (!entry.hasEnteredPie && r < CRUST_INNER_RADIUS - 0.12) {
          entry.hasEnteredPie = true;
        }

        if (p.y < PIZZA_SURFACE_Y - 0.15) {
          const clampR = Math.min(r, 1.1);
          const scale = r > 0.001 ? clampR / r : 0;
          entry.body.setTranslation({ x: p.x * scale, y: PIZZA_SURFACE_Y + 0.18, z: p.z * scale }, true);
          entry.body.setLinvel({ x: 0, y: 0.4, z: 0 }, true);
        } else if (entry.hasEnteredPie && r > maxSafeR) {
          const vel = entry.body.linvel();
          const nx = p.x / r;
          const nz = p.z / r;
          const radialVel = vel.x * nx + vel.z * nz;
          entry.body.setTranslation({ x: nx * maxSafeR, y: p.y, z: nz * maxSafeR }, true);
          if (radialVel > 0) {
            // Reflect outward velocity gently inward so flying toppings stay cleanly over the pizza
            const bounce = radialVel * 1.45;
            entry.body.setLinvel(
              { x: vel.x - nx * bounce, y: vel.y, z: vel.z - nz * bounce },
              true,
            );
          }
        }
      }
    }
  }

  public emitSlotInstances(
    slotIndex: number,
    toppingId: PizzaToppingId,
    emit: (
      toppingId: PizzaToppingId,
      x: number,
      y: number,
      z: number,
      qx: number,
      qy: number,
      qz: number,
      qw: number,
      scale: number,
    ) => void,
  ): void {
    if (this.disposed) return;
    const entries = this.slotBodies.get(slotIndex);
    if (!entries || entries.length === 0) return;

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const t = e.body.translation();
      const q = e.body.rotation();
      emit(toppingId, t.x, t.y + e.yBias, t.z, q.x, q.y, q.z, q.w, e.baseScale);
    }
  }

  public collectSettledSamples(): BakedToppingSample[] {
    const out: BakedToppingSample[] = [];
    if (this.disposed) return out;
    for (const entries of this.slotBodies.values()) {
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const t = e.body.translation();
        // Include all settled / stacked pieces resting on the pizza (ignore high mid-air bodies)
        if (t.y < 0.95) {
          const q = e.body.rotation();
          // Rotate local +Y axis (0, 1, 0) by quaternion q to get exact 3D tilt normal
          let nx = 2 * (q.x * q.y - q.w * q.z);
          let ny = 1 - 2 * (q.x * q.x + q.z * q.z);
          let nz = 2 * (q.y * q.z + q.w * q.x);
          if (ny < 0) {
            nx = -nx;
            ny = -ny;
            nz = -nz;
          }
          out.push({
            x: t.x,
            y: t.y,
            z: t.z,
            radius: e.radius,
            halfHeight: e.halfHeight,
            nx,
            ny,
            nz,
          });
        }
      }
    }
    return out;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.slotBodies.clear();
    this.world.free();
  }
}
