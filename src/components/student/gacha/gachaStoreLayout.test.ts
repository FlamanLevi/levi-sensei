import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GACHA_MACHINES } from '@/services/rewardCatalog';
import {
  buildGachaStoreLayout,
  findNearbyColumnMachines,
  findNearestInteractableMachine,
  PLAYER_RADIUS,
  PLAYER_SPAWN,
  resolvePlayerWalkStep,
  STORE_INNER_MAX_X,
  STORE_INNER_MAX_Z,
  STORE_INNER_MIN_X,
  STORE_INNER_MIN_Z,
} from './gachaStoreLayout';

test('buildGachaStoreLayout places all 21 GACHA_MACHINES uniquely across 5 wings in 3-high stacked columns', () => {
  const layout = buildGachaStoreLayout(GACHA_MACHINES);

  assert.equal(layout.wingBays.length, 5, 'Should arrange 5 wing bays');
  assert.equal(layout.placements.length, GACHA_MACHINES.length, 'Should place all 21 machines');
  assert.equal(layout.obstacles.length, 6, 'Should create 5 stacked bank AABBs + 1 Retro pedestal AABB');
  assert.ok(
    layout.placements.length + layout.decorativeSlots.length <= 30,
    'Active + decorative slots must fit inside 30-bit bitmask & 6x5 atlas'
  );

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

    // Interact pad must be outside every obstacle AABB (with player clearance)
    for (const box of layout.obstacles) {
      const inside =
        p.interactX > box.minX - PLAYER_RADIUS * 0.5 &&
        p.interactX < box.maxX + PLAYER_RADIUS * 0.5 &&
        p.interactZ > box.minZ - PLAYER_RADIUS * 0.5 &&
        p.interactZ < box.maxZ + PLAYER_RADIUS * 0.5;
      assert.ok(!inside, `Interact pad for ${p.machineId} overlaps obstacle`);
    }
  }

  // Pairwise 3D non-overlapping check (>= 0.30m center-to-center across flush columns & tiers)
  for (let i = 0; i < layout.placements.length; i++) {
    for (let j = i + 1; j < layout.placements.length; j++) {
      const a = layout.placements[i];
      const b = layout.placements[j];
      const dist = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      assert.ok(
        dist >= 0.30,
        `Machines ${a.machineId} and ${b.machineId} are too close (${dist.toFixed(3)}m)`
      );
    }
  }
});

test('resolvePlayerWalkStep slides smoothly along bank AABBs and clamps to room walls', () => {
  const layout = buildGachaStoreLayout(GACHA_MACHINES);
  const westBank = layout.obstacles.find((o) => o.maxX < -1.0);
  assert.ok(westBank, 'Expected West bank obstacle');

  // Walk diagonally into West bank -> should clamp X outside bank while sliding along Z
  const startX = westBank.maxX + PLAYER_RADIUS + 0.05;
  const startZ = (westBank.minZ + westBank.maxZ) * 0.5;
  const step = resolvePlayerWalkStep(startX, startZ, -0.45, 0.25, layout.obstacles);
  assert.ok(step.x >= westBank.maxX + PLAYER_RADIUS - 1e-4, `Player penetrated bank X: ${step.x}`);
  assert.ok(step.z > startZ + 0.1, `Player should slide cleanly along Z: ${step.z}`);

  // Wall clamp check on all 4 walls
  const clampedNW = resolvePlayerWalkStep(-100, -100, -10, -10, layout.obstacles);
  assert.equal(clampedNW.x, STORE_INNER_MIN_X);
  assert.equal(clampedNW.z, STORE_INNER_MIN_Z);

  const clampedSE = resolvePlayerWalkStep(100, 100, 10, 10, layout.obstacles);
  assert.equal(clampedSE.x, STORE_INNER_MAX_X);
  assert.equal(clampedSE.z, STORE_INNER_MAX_Z);
});

test('findNearestInteractableMachine & findNearbyColumnMachines resolve stacked columns and return null at spawn', () => {
  const layout = buildGachaStoreLayout(GACHA_MACHINES);

  const atSpawn = findNearestInteractableMachine(PLAYER_SPAWN.x, PLAYER_SPAWN.z, layout.placements, 1.25);
  assert.equal(atSpawn, null, 'Player spawn in central aisle should not immediately trigger a machine');

  // Standing in front of a stacked Tomica column returns both active tiers sorted Top -> Mid
  const tomica = layout.placements.find((p) => p.machineId === 'tomica_jdm')!;
  assert.ok(tomica, 'Expected tomica_jdm placement');
  const col = findNearbyColumnMachines(tomica.interactX, tomica.interactZ, layout.placements, 1.25);
  assert.ok(col.length >= 2, `Expected >= 2 stacked machines in tomica_jdm column, got ${col.length}`);
  assert.ok(col[0].tier > col[col.length - 1].tier, 'Column machines should be sorted Top -> Bottom');

  // Representative machine at each column pad is always in that column
  for (const p of layout.placements) {
    const found = findNearestInteractableMachine(p.interactX, p.interactZ, layout.placements, 1.25);
    assert.ok(found, `Expected to find a column machine at ${p.machineId} interact pad`);
    assert.ok(
      Math.abs(found.placement.x - p.x) < 0.05 && Math.abs(found.placement.z - p.z) < 0.05,
      `Expected column containing ${p.machineId}, got ${found.placement.machineId}`
    );
  }
});
