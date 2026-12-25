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

test('buildGachaStoreLayout places all 21 active machines strictly on middle row with central gondola aisles and window dressing', () => {
  const layout = buildGachaStoreLayout(GACHA_MACHINES);

  assert.equal(layout.wingBays.length, 5, 'Should arrange 5 wing bays');
  assert.equal(layout.placements.length, GACHA_MACHINES.length, 'Should place all 21 active machines');
  assert.equal(
    layout.obstacles.length,
    5,
    'Should create 5 obstacles: West Wall, Central Island, East Wall, North VIP Bank, Retro Pedestal'
  );
  assert.ok(
    layout.decorativeSlots.length >= 40,
    `Expected >= 40 top/bottom window-dressing machines, got ${layout.decorativeSlots.length}`
  );
  assert.ok(
    layout.placements.length + layout.decorativeSlots.length <= 90,
    'Active + decorative slots must fit inside 3x30-bit frustum bitmask'
  );

  // Verify central gondola island obstacle exists around x = 0
  const island = layout.obstacles.find((o) => o.minX < 0 && o.maxX > 0 && o.maxZ > 0.5);
  assert.ok(island, 'Expected central double-sided gondola island obstacle');

  const seenIds = new Set<string>();
  for (const p of layout.placements) {
    assert.ok(!seenIds.has(p.machineId), `Duplicate machine placement: ${p.machineId}`);
    seenIds.add(p.machineId);

    // Every single interactive machine sits strictly on middle row (tier 1)
    assert.equal(p.tier, 1, `Interactive machine ${p.machineId} must be on middle row (tier 1)`);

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

  // Pairwise 3D non-overlapping check (>= 0.30m center-to-center across flush columns & island faces)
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

test('resolvePlayerWalkStep slides smoothly along wall & island AABBs and clamps to room walls', () => {
  const layout = buildGachaStoreLayout(GACHA_MACHINES);
  const westBank = layout.obstacles.find((o) => o.maxX < -1.5);
  assert.ok(westBank, 'Expected West Wall bank obstacle');

  // Walk diagonally into West wall bank -> should clamp X outside bank while sliding along Z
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

test('findNearestInteractableMachine resolves uniquely per pad, returns null at spawn, and respects facing direction in aisles', () => {
  const layout = buildGachaStoreLayout(GACHA_MACHINES);

  const atSpawn = findNearestInteractableMachine(PLAYER_SPAWN.x, PLAYER_SPAWN.z, layout.placements, 0.95);
  assert.equal(atSpawn, null, 'Player spawn in entrance foyer should not immediately trigger a machine');

  // Without facingYaw, every single machine resolves uniquely at its own interact pad
  for (const p of layout.placements) {
    const found = findNearestInteractableMachine(p.interactX, p.interactZ, layout.placements, 0.95);
    assert.ok(found, `Expected to find ${p.machineId} at its interact pad`);
    assert.equal(
      found.placement.machineId,
      p.machineId,
      `Expected ${p.machineId} at (${p.interactX}, ${p.interactZ}), got ${found.placement.machineId}`
    );
  }

  // Facing priority inside West Aisle center (-1.02, 0.20)
  const facingWest = findNearestInteractableMachine(-1.02, 0.20, layout.placements, 0.95, -Math.PI / 2);
  assert.ok(facingWest, 'Expected West Aisle machine when facing West');
  assert.equal(facingWest.placement.wingId, 'avatars', 'Facing West in West Aisle should select an avatars wall machine');

  const facingEast = findNearestInteractableMachine(-1.02, 0.20, layout.placements, 0.95, Math.PI / 2);
  assert.ok(facingEast, 'Expected West Aisle machine when facing East');
  assert.equal(facingEast.placement.wingId, 'flags', 'Facing East in West Aisle should select a flags central-island machine');
});
