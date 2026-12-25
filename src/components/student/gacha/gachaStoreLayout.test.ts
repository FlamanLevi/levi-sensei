import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GACHA_MACHINES } from '@/services/rewardCatalog';
import {
  buildGachaStoreLayout,
  findNearestInteractableMachine,
  PLAYER_RADIUS,
  PLAYER_SPAWN,
  resolvePlayerWalkStep,
  STORE_INNER_MAX_X,
  STORE_INNER_MAX_Z,
  STORE_INNER_MIN_X,
  STORE_INNER_MIN_Z,
} from './gachaStoreLayout';

test('buildGachaStoreLayout places all 21 GACHA_MACHINES uniquely across 5 wings with safe spacing & interact pads', () => {
  const layout = buildGachaStoreLayout(GACHA_MACHINES);

  assert.equal(layout.wingBays.length, 5, 'Should arrange 5 wing bays');
  assert.equal(layout.placements.length, GACHA_MACHINES.length, 'Should place all 21 machines');
  assert.equal(layout.obstacles.length, 5, 'Should create 5 waist-high counter AABBs');

  const seenIds = new Set<string>();
  for (const p of layout.placements) {
    assert.ok(!seenIds.has(p.machineId), `Duplicate machine placement: ${p.machineId}`);
    seenIds.add(p.machineId);

    const fwdLen = Math.hypot(p.forwardX, p.forwardZ);
    assert.ok(Math.abs(fwdLen - 1) < 1e-4, `Forward vector for ${p.machineId} should be unit length, got ${fwdLen}`);

    // Interact pad must be inside room walls
    assert.ok(
      p.interactX >= STORE_INNER_MIN_X &&
        p.interactX <= STORE_INNER_MAX_X &&
        p.interactZ >= STORE_INNER_MIN_Z &&
        p.interactZ <= STORE_INNER_MAX_Z,
      `Interact pad for ${p.machineId} out of bounds: (${p.interactX}, ${p.interactZ})`
    );

    // Interact pad must be outside every counter AABB (with player clearance)
    for (const box of layout.obstacles) {
      const inside =
        p.interactX > box.minX - PLAYER_RADIUS * 0.5 &&
        p.interactX < box.maxX + PLAYER_RADIUS * 0.5 &&
        p.interactZ > box.minZ - PLAYER_RADIUS * 0.5 &&
        p.interactZ < box.maxZ + PLAYER_RADIUS * 0.5;
      assert.ok(!inside, `Interact pad for ${p.machineId} overlaps counter obstacle`);
    }
  }

  // Pairwise non-overlapping check (>= 0.50m center-to-center)
  for (let i = 0; i < layout.placements.length; i++) {
    for (let j = i + 1; j < layout.placements.length; j++) {
      const a = layout.placements[i];
      const b = layout.placements[j];
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      assert.ok(
        dist >= 0.50,
        `Machines ${a.machineId} and ${b.machineId} are too close (${dist.toFixed(3)}m)`
      );
    }
  }
});

test('resolvePlayerWalkStep slides smoothly along counter AABBs and clamps to room walls', () => {
  const layout = buildGachaStoreLayout(GACHA_MACHINES);
  const westCounter = layout.obstacles.find((o) => o.maxX < -1.5);
  assert.ok(westCounter, 'Expected West counter obstacle');

  // Walk diagonally into West counter -> should clamp X outside counter while sliding along Z
  const startX = westCounter.maxX + PLAYER_RADIUS + 0.05;
  const startZ = (westCounter.minZ + westCounter.maxZ) * 0.5;
  const step = resolvePlayerWalkStep(startX, startZ, -0.45, 0.25, layout.obstacles);
  assert.ok(step.x >= westCounter.maxX + PLAYER_RADIUS - 1e-4, `Player penetrated counter X: ${step.x}`);
  assert.ok(step.z > startZ + 0.1, `Player should slide cleanly along Z: ${step.z}`);

  // Wall clamp check on all 4 walls
  const clampedNW = resolvePlayerWalkStep(-100, -100, -10, -10, layout.obstacles);
  assert.equal(clampedNW.x, STORE_INNER_MIN_X);
  assert.equal(clampedNW.z, STORE_INNER_MIN_Z);

  const clampedSE = resolvePlayerWalkStep(100, 100, 10, 10, layout.obstacles);
  assert.equal(clampedSE.x, STORE_INNER_MAX_X);
  assert.equal(clampedSE.z, STORE_INNER_MAX_Z);
});

test('findNearestInteractableMachine resolves machines at interact pads and returns null at spawn', () => {
  const layout = buildGachaStoreLayout(GACHA_MACHINES);

  const atSpawn = findNearestInteractableMachine(PLAYER_SPAWN.x, PLAYER_SPAWN.z, layout.placements, 1.35);
  assert.equal(atSpawn, null, 'Player spawn in central aisle should not immediately trigger a machine');

  for (const p of layout.placements) {
    const found = findNearestInteractableMachine(p.interactX, p.interactZ, layout.placements, 1.35);
    assert.ok(found, `Expected to find ${p.machineId} at its interact pad`);
    assert.equal(found.placement.machineId, p.machineId);
  }
});
