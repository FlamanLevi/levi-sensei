import * as THREE from 'three';
import type RAPIER_NS from '@dimforge/rapier3d-compat';
import type { ParfaitFruitId } from '../orderRules';
import type { PizzaDropMode, RapierModule } from './pizzaPhysics';
import { hash01 } from './scatterMath';

export interface ParfaitFruitAnchor {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  isPeak: boolean;
}

interface FruitBodyEntry {
  slotIndex: number;
  fruitId: ParfaitFruitId;
  body: RAPIER_NS.RigidBody;
  collider: RAPIER_NS.Collider;
  anchorPos: THREE.Vector3;
  anchorQuat: THREE.Quaternion;
  hasEmbedded: boolean;
  airborneTime: number;
  settleTimer: number;
  popLockTimer: number;
}

const GRAVITY_Y = -14.5;
const FIXED_DT = 1 / 60;

// Reusable scratch math objects (zero per-frame GC allocations)
const _curQuat = new THREE.Quaternion();
const _invCurQuat = new THREE.Quaternion();
const _deltaQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();

function buildFruitColliderDesc(
  RAPIER: RapierModule,
  fruitId: ParfaitFruitId,
): RAPIER_NS.ColliderDesc {
  switch (fruitId) {
    case 'strawberries':
      return RAPIER.ColliderDesc.ball(0.145)
        .setFriction(0.9)
        .setRestitution(0.14)
        .setDensity(1.0);
    case 'cherries':
      return RAPIER.ColliderDesc.ball(0.13)
        .setFriction(0.85)
        .setRestitution(0.18)
        .setDensity(1.05);
    case 'bananas':
      return RAPIER.ColliderDesc.cylinder(0.055, 0.16)
        .setFriction(0.92)
        .setRestitution(0.1)
        .setDensity(0.9);
    case 'kiwis':
      return RAPIER.ColliderDesc.cylinder(0.045, 0.175)
        .setFriction(0.92)
        .setRestitution(0.12)
        .setDensity(0.95);
    case 'oranges':
      return RAPIER.ColliderDesc.cylinder(0.05, 0.18)
        .setFriction(0.9)
        .setRestitution(0.14)
        .setDensity(1.0);
    case 'melons':
      return RAPIER.ColliderDesc.cuboid(0.14, 0.11, 0.08)
        .setFriction(0.92)
        .setRestitution(0.1)
        .setDensity(1.1);
    case 'peaches':
      return RAPIER.ColliderDesc.cuboid(0.13, 0.11, 0.075)
        .setFriction(0.9)
        .setRestitution(0.12)
        .setDensity(1.0);
    case 'apples':
      return RAPIER.ColliderDesc.cuboid(0.13, 0.12, 0.07)
        .setFriction(0.88)
        .setRestitution(0.15)
        .setDensity(1.05);
    case 'pineapples':
    default:
      return RAPIER.ColliderDesc.cuboid(0.14, 0.12, 0.085)
        .setFriction(0.9)
        .setRestitution(0.14)
        .setDensity(1.1);
  }
}

/**
 * Local-space Rapier 3D "Sticky Whipped-Cream" physics world for the artisan parfait.
 *
 * Fruits launch via real parabolic tosses or overhead drops, collide in mid-air and off
 * the ice cream scoops / glass rim, and then "plop" into the whipped cream with viscous
 * spring adhesion + high cream damping so every fruit nestles organically with lively
 * neighbor bumps and wobbles—while NEVER rolling off the rounded ice cream dome!
 */
export class ParfaitPhysicsWorld {
  private RAPIER: RapierModule;
  private world: RAPIER_NS.World;
  private slotBodies = new Map<number, FruitBodyEntry>();
  private scoopColliders: RAPIER_NS.Collider[] = [];
  private scoopBody: RAPIER_NS.RigidBody;
  private activeScoopCount = 1;
  private accumulator = 0;
  private disposed = false;

  constructor(RAPIER: RapierModule) {
    this.RAPIER = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: GRAVITY_Y, z: 0 });
    this.world.integrationParameters.dt = FIXED_DT;
    this.scoopBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.buildStaticParfaitGlass();
    this.setScoopCount(1);
  }

  private buildStaticParfaitGlass(): void {
    const RAPIER = this.RAPIER;
    const glassBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());

    // 1. Soft whipped-cream collar cushion floor at y = 2.08 so nothing drops inside the glass
    const floorDesc = RAPIER.ColliderDesc.cylinder(0.16, 0.82)
      .setTranslation(0, 1.92, 0)
      .setFriction(0.95)
      .setRestitution(0.12);
    this.world.createCollider(floorDesc, glassBody);

    // 2. Subtle flared glass lip containment collar (12 segments around r = 0.90)
    const segCount = 12;
    const rimRadius = 0.93;
    const rimHalfW = (Math.PI * rimRadius) / segCount + 0.03;
    const rimHalfH = 0.16;
    const rimHalfD = 0.04;
    const rimCenterY = 2.18;
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();

    for (let i = 0; i < segCount; i++) {
      const a = (i / segCount) * Math.PI * 2;
      const cx = Math.cos(a) * rimRadius;
      const cz = Math.sin(a) * rimRadius;
      euler.set(0.22, -a + Math.PI / 2, 0, 'YXZ');
      quat.setFromEuler(euler);

      const wallDesc = RAPIER.ColliderDesc.cuboid(rimHalfW, rimHalfH, rimHalfD)
        .setTranslation(cx, rimCenterY, cz)
        .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
        .setFriction(0.65)
        .setRestitution(0.22);
      this.world.createCollider(wallDesc, glassBody);
    }
  }

  /**
   * Keeps the Rapier ice-cream scoop colliders aligned with the current 1, 2, or 3 scoops.
   * Colliders are slightly inset (-0.07) so fruit bases visibly nestle into the soft ice cream!
   */
  public setScoopCount(count: number): void {
    if (this.disposed) return;
    const clamped = Math.min(3, Math.max(1, count));
    if (this.scoopColliders.length > 0 && clamped === this.activeScoopCount) return;
    this.activeScoopCount = clamped;

    for (const c of this.scoopColliders) {
      this.world.removeCollider(c, true);
    }
    this.scoopColliders = [];

    const RAPIER = this.RAPIER;
    const specs: readonly [number, number, number, number][] =
      clamped === 1
        ? [[0, 2.24, 0, 0.48]]
        : clamped === 2
        ? [
            [-0.29, 2.18, 0.14, 0.39],
            [0.29, 2.24, -0.1, 0.4],
          ]
        : [
            [-0.3, 2.14, 0.21, 0.36],
            [0.3, 2.15, 0.19, 0.36],
            [0.0, 2.48, -0.11, 0.38],
          ];

    for (const [x, y, z, r] of specs) {
      const desc = RAPIER.ColliderDesc.ball(r)
        .setTranslation(x, y, z)
        .setFriction(0.95)
        .setRestitution(0.1);
      this.scoopColliders.push(this.world.createCollider(desc, this.scoopBody));
    }

    // Update peak slot (index 8) anchor height and wake embedded fruit gently
    const peakEntry = this.slotBodies.get(8);
    if (peakEntry) {
      peakEntry.anchorPos.set(0, clamped === 3 ? 3.25 : 3.09, clamped === 3 ? -0.06 : 0);
      peakEntry.settleTimer = 0;
      peakEntry.body.wakeUp();
    }
  }

  public hasSlot(slotIndex: number): boolean {
    return this.slotBodies.has(slotIndex);
  }

  public removeSlot(slotIndex: number): void {
    if (this.disposed) return;
    const existing = this.slotBodies.get(slotIndex);
    if (!existing) return;
    this.world.removeRigidBody(existing.body);
    this.slotBodies.delete(slotIndex);
  }

  public spawnSlot(
    slotIndex: number,
    fruitId: ParfaitFruitId,
    anchor: ParfaitFruitAnchor,
    spawnKind: PizzaDropMode | 'settle',
    throwAngle: number,
  ): void {
    if (this.disposed) return;
    this.removeSlot(slotIndex);

    const RAPIER = this.RAPIER;
    const seed = slotIndex * 733 + 41;
    const h1 = hash01(seed + 1);
    const h2 = hash01(seed + 2);
    const h3 = hash01(seed + 3);

    const peakLiftY = anchor.isPeak && this.activeScoopCount === 3 ? 0.16 : 0;
    const peakOffsetZ = anchor.isPeak && this.activeScoopCount === 3 ? -0.06 : 0;
    const anchorPos = new THREE.Vector3(
      anchor.x + (h1 - 0.5) * 0.04,
      anchor.y + peakLiftY,
      anchor.z + peakOffsetZ + (h2 - 0.5) * 0.04,
    );

    // Subtle organic per-slot tilt variation so 9 identical fruits look hand-placed, not robotic
    _tmpEuler.set(
      anchor.rotX + (h1 - 0.5) * 0.18,
      anchor.rotY + (h2 - 0.5) * 0.28,
      anchor.rotZ + (h3 - 0.5) * 0.16,
      'XYZ',
    );
    const anchorQuat = new THREE.Quaternion().setFromEuler(_tmpEuler);

    let sx = anchorPos.x;
    let sy = anchorPos.y;
    let sz = anchorPos.z;
    let vx = 0;
    let vy = 0;
    let vz = 0;
    let ax = 0;
    let ay = 0;
    let az = 0;
    let startEmbedded = false;

    const initQuat = anchorQuat.clone();

    if (spawnKind === 'settle') {
      // Snap cleanly near cream nest so Select / Hero / Reconnect loads instantaneously settled
      sy = anchorPos.y + 0.06;
      vy = -0.35;
      startEmbedded = true;
    } else if (spawnKind === 'sprinkle') {
      // Overhead Parlor Drop: rains straight down from above into the whipped cream!
      sx = anchorPos.x + (h1 - 0.5) * 0.14;
      sz = anchorPos.z + (h2 - 0.5) * 0.14;
      sy = anchorPos.y + 1.85 + h3 * 0.35;
      const flightT = 0.42;
      vx = (anchorPos.x - sx) / flightT;
      vz = (anchorPos.z - sz) / flightT;
      vy = -0.85 - h3 * 0.55;
      ax = (h1 - 0.5) * 7.5;
      ay = (h2 - 0.5) * 6.0;
      az = (h3 - 0.5) * 7.5;
      _tmpEuler.set(anchor.rotX + (h1 - 0.5) * 0.8, anchor.rotY, (h3 - 0.5) * 0.8);
      initQuat.setFromEuler(_tmpEuler);
    } else {
      // Side Toss-In: playful ballistic parabola sailing cleanly from offscreen into the cream!
      const fanAngle = throwAngle + (h1 - 0.5) * 0.32;
      const launchR = 2.05 + h2 * 0.35;
      sx = Math.cos(fanAngle) * launchR;
      sz = Math.sin(fanAngle) * launchR;
      sy = anchorPos.y + 1.15 + h3 * 0.28;

      const flightT = 0.42 + h3 * 0.06;
      vx = (anchorPos.x - sx) / flightT;
      vz = (anchorPos.z - sz) / flightT;
      vy = (anchorPos.y + 0.06 - sy - 0.5 * GRAVITY_Y * flightT * flightT) / flightT;

      ax = (h1 > 0.5 ? 1 : -1) * (4.5 + h2 * 4.5);
      ay = (h2 - 0.5) * 5.5;
      az = (h3 > 0.5 ? 1 : -1) * (4.0 + h1 * 4.0);
      _tmpEuler.set(anchor.rotX + (h1 - 0.5) * 0.9, anchor.rotY, (h2 - 0.5) * 0.9);
      initQuat.setFromEuler(_tmpEuler);
    }

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(sx, sy, sz)
      .setRotation({ x: initQuat.x, y: initQuat.y, z: initQuat.z, w: initQuat.w })
      .setLinvel(vx, vy, vz)
      .setAngvel({ x: ax, y: ay, z: az })
      .setLinearDamping(startEmbedded ? 7.5 : 0.45)
      .setAngularDamping(startEmbedded ? 8.5 : 0.75)
      .setGravityScale(startEmbedded ? 0.15 : 1.0)
      .setCcdEnabled(true)
      .setCanSleep(true);

    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = buildFruitColliderDesc(RAPIER, fruitId);
    const collider = this.world.createCollider(colliderDesc, body);

    this.slotBodies.set(slotIndex, {
      slotIndex,
      fruitId,
      body,
      collider,
      anchorPos,
      anchorQuat,
      hasEmbedded: startEmbedded,
      airborneTime: 0,
      settleTimer: 0,
      popLockTimer: 0,
    });
  }

  /**
   * Playful Whipped-Cream Jiggle (Builder Mode):
   * Pops & wobbles all embedded fruits in the whipped cream with lively neighbor bumps,
   * while sticky cream adhesion pulls every fruit snugly back onto the dome!
   */
  public jiggleAll(intensity = 1.0): void {
    if (this.disposed) return;
    const seedNow = Math.floor(performance.now());
    let counter = 0;
    for (const entry of this.slotBodies.values()) {
      counter++;
      const h1 = hash01(counter * 131 + seedNow);
      const h2 = hash01(counter * 257 + seedNow + 13);
      const h3 = hash01(counter * 389 + seedNow + 29);

      entry.hasEmbedded = true;
      entry.settleTimer = 0;
      entry.popLockTimer = 0.18;
      entry.body.setLinearDamping(3.8);
      entry.body.setAngularDamping(4.2);
      entry.body.setGravityScale(0.35, true);
      entry.body.wakeUp();

      // Energetic little cream bounce + lateral shimmy + playful tilt wobble
      entry.body.setLinvel(
        {
          x: (h1 - 0.5) * 1.15 * intensity,
          y: (2.35 + h3 * 0.95) * intensity,
          z: (h2 - 0.5) * 1.15 * intensity,
        },
        true,
      );
      entry.body.setAngvel(
        {
          x: (h1 - 0.5) * 9.5 * intensity,
          y: (h2 - 0.5) * 6.5 * intensity,
          z: (h3 - 0.5) * 9.5 * intensity,
        },
        true,
      );
    }
  }

  /**
   * Hero Spotlight Interactive Pulse:
   * Launches all fruits matching a tapped vocabulary word up out of the cream with a joyful spin,
   * then lets them plop & squish right back into their whipped-cream nests!
   */
  public pulseFruit(fruitId: ParfaitFruitId): void {
    if (this.disposed) return;
    const seedNow = Math.floor(performance.now());
    for (const entry of this.slotBodies.values()) {
      if (entry.fruitId !== fruitId) continue;
      const h = hash01(entry.slotIndex * 97 + seedNow);
      entry.hasEmbedded = false;
      entry.airborneTime = 0;
      entry.settleTimer = 0;
      entry.popLockTimer = 0.26;
      entry.body.setLinearDamping(0.6);
      entry.body.setAngularDamping(0.9);
      entry.body.setGravityScale(1.0, true);
      entry.body.wakeUp();
      entry.body.setLinvel(
        {
          x: (h - 0.5) * 0.28,
          y: 3.35 + h * 0.55,
          z: (0.5 - h) * 0.28,
        },
        true,
      );
      entry.body.setAngvel(
        {
          x: (h - 0.5) * 6.0,
          y: (h > 0.5 ? 1 : -1) * 7.5,
          z: (0.5 - h) * 6.0,
        },
        true,
      );
    }
  }

  public step(dt: number): void {
    if (this.disposed || this.slotBodies.size === 0) return;

    this.accumulator = Math.min(this.accumulator + dt, FIXED_DT * 3);
    while (this.accumulator >= FIXED_DT) {
      this.applyStickyCreamForces(FIXED_DT);
      this.world.step();
      this.accumulator -= FIXED_DT;
    }
  }

  public fastForward(steps = 45): void {
    if (this.disposed || this.slotBodies.size === 0) return;
    for (let i = 0; i < steps; i++) {
      this.applyStickyCreamForces(FIXED_DT);
      this.world.step();
    }
  }

  private applyStickyCreamForces(dt: number): void {
    for (const entry of this.slotBodies.values()) {
      if (entry.body.isSleeping()) continue;

      const pos = entry.body.translation();
      const vel = entry.body.linvel();
      const dx = entry.anchorPos.x - pos.x;
      const dy = entry.anchorPos.y - pos.y;
      const dz = entry.anchorPos.z - pos.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (entry.popLockTimer > 0) {
        entry.popLockTimer = Math.max(0, entry.popLockTimer - dt);
      }

      if (!entry.hasEmbedded) {
        entry.airborneTime += dt;
        const nearNest = distSq < 0.14; // ~0.37 units
        const reachedCreamHeight = pos.y <= entry.anchorPos.y + 0.12 && vel.y <= 0.4;
        const timedOut = entry.airborneTime > 0.58;

        if (entry.popLockTimer <= 0 && (nearNest || reachedCreamHeight || timedOut)) {
          // Plop into the sticky whipped cream!
          entry.hasEmbedded = true;
          entry.settleTimer = 0;
          entry.body.setLinearDamping(7.8);
          entry.body.setAngularDamping(8.8);
          entry.body.setGravityScale(0.12, true);
          // Damp impact slightly so the landing feels plush & cushiony (like real whipped cream!)
          entry.body.setLinvel({ x: vel.x * 0.42, y: vel.y * 0.32, z: vel.z * 0.42 }, true);
        } else if (pos.y < 1.8) {
          // Safety floor catch if a fruit somehow deflected wide off the rim
          entry.hasEmbedded = true;
          entry.body.setLinearDamping(7.8);
          entry.body.setAngularDamping(8.8);
          entry.body.setGravityScale(0.12, true);
        }
        continue;
      }

      // Restore full sticky cream damping right after a jiggle pop
      if (entry.popLockTimer <= 0) {
        entry.body.setLinearDamping(7.8);
        entry.body.setAngularDamping(8.8);
        entry.body.setGravityScale(0.12, false);
      }

      // Sticky Whipped-Cream Adhesion Spring: gently pulls & cradles the fruit in its cream nest
      const springK = entry.popLockTimer > 0 ? 14.0 : 34.0;
      const maxAccel = 18.0;
      let ax = dx * springK;
      let ay = dy * springK;
      let az = dz * springK;
      const accelMag = Math.hypot(ax, ay, az);
      if (accelMag > maxAccel) {
        const s = maxAccel / accelMag;
        ax *= s;
        ay *= s;
        az *= s;
      }
      entry.body.setLinvel(
        {
          x: vel.x + ax * dt,
          y: vel.y + ay * dt,
          z: vel.z + az * dt,
        },
        true,
      );

      // Soft rotational alignment toward natural outward-facing garnish angle
      const q = entry.body.rotation();
      _curQuat.set(q.x, q.y, q.z, q.w);
      _invCurQuat.copy(_curQuat).invert();
      _deltaQuat.copy(entry.anchorQuat).multiply(_invCurQuat);
      if (_deltaQuat.w < 0) {
        _deltaQuat.set(-_deltaQuat.x, -_deltaQuat.y, -_deltaQuat.z, -_deltaQuat.w);
      }
      const rotK = entry.popLockTimer > 0 ? 5.0 : 14.0;
      const angVel = entry.body.angvel();
      entry.body.setAngvel(
        {
          x: angVel.x + _deltaQuat.x * rotK * dt * 2.0,
          y: angVel.y + _deltaQuat.y * rotK * dt * 2.0,
          z: angVel.z + _deltaQuat.z * rotK * dt * 2.0,
        },
        true,
      );

      // Put calmly settled fruits to sleep for ~0 ms idle CPU cost
      const speedSq = vel.x * vel.x + vel.y * vel.y + vel.z * vel.z;
      if (entry.popLockTimer <= 0 && distSq < 0.0012 && speedSq < 0.0025) {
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

  public syncToSlotGroups(
    apply: (
      slotIndex: number,
      x: number,
      y: number,
      z: number,
      qx: number,
      qy: number,
      qz: number,
      qw: number,
    ) => void,
  ): void {
    if (this.disposed) return;
    for (const entry of this.slotBodies.values()) {
      const t = entry.body.translation();
      const q = entry.body.rotation();
      apply(entry.slotIndex, t.x, t.y, t.z, q.x, q.y, q.z, q.w);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.slotBodies.clear();
    this.scoopColliders = [];
    this.world.free();
  }
}
