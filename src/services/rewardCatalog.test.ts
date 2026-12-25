import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { StudentProfile } from '../types/roster';
import {
  ALL_REWARDS,
  TOMICA_STARTER_BODY,
  GACHA_MACHINES,
  GACHA_WINGS,
  STARTER_KART_PAINT_ID,
  STARTER_PLATE_ITEM,
  STARTER_RIM_ITEM,
  getHallCollectionStats,
  getItemsForMachine,
  getMachinePoolStats,
  getStarterAvatarsForSeat,
  isAvatarUnlocked,
  isKartPaintOwned,
  isRewardOwned,
} from './rewardCatalog';

function makeEmptyProfile(overrides: Partial<StudentProfile> = {}): StudentProfile {
  return {
    schoolId: 'futakotamagawa',
    classId: '5-1',
    attendanceNumber: 7,
    nickname: 'Tester',
    avatar: getStarterAvatarsForSeat(7)[0],
    xp: 0,
    level: 1,
    gold: 0,
    boundAt: Date.now(),
    inventory: {},
    equipped: {},
    ...overrides,
  };
}

test('rewardCatalog has 400+ unique items with zero duplicate avatar/flag emojis', () => {
  assert.ok(ALL_REWARDS.length >= 400, `Expected >= 400 rewards, got ${ALL_REWARDS.length}`);

  const seenIds = new Set<string>();
  const seenEmojis = new Set<string>();
  for (const item of ALL_REWARDS) {
    assert.ok(!seenIds.has(item.id), `Duplicate reward id: ${item.id}`);
    seenIds.add(item.id);
    if (item.type === 'avatar' || item.type === 'flag') {
      assert.ok(!seenEmojis.has(item.payload), `Duplicate emoji across avatar/flag machines: ${item.payload} (${item.id})`);
      seenEmojis.add(item.payload);
    }
  }
});

test('Every Gachapon machine belongs to a valid wing, has positive cost, and has non-empty pool', () => {
  const validWings = new Set(GACHA_WINGS.map((w) => w.id));
  const seenMachineIds = new Set<string>();

  for (const machine of GACHA_MACHINES) {
    assert.ok(!seenMachineIds.has(machine.id), `Duplicate machine id: ${machine.id}`);
    seenMachineIds.add(machine.id);
    assert.ok(validWings.has(machine.wingId), `Unknown wingId ${machine.wingId} on ${machine.id}`);
    assert.ok(machine.costGold > 0, `Machine ${machine.id} must have costGold > 0`);
    const pool = getItemsForMachine(machine.id);
    assert.ok(pool.length > 0, `Machine ${machine.id} has an empty pool`);
  }
});

test('Starter items are owned on empty profile and guest starters are deterministic', () => {
  const guest1 = getStarterAvatarsForSeat(-1);
  const guest2 = getStarterAvatarsForSeat(-1);
  assert.deepEqual(guest1, guest2, 'Guest starter avatars must be deterministic');
  assert.deepEqual(guest1, ['🐼', '🇯🇵']);

  const profile = makeEmptyProfile();
  assert.equal(isRewardOwned(profile, TOMICA_STARTER_BODY), true);
  assert.equal(isRewardOwned(profile, STARTER_PLATE_ITEM), true);
  assert.equal(isRewardOwned(profile, STARTER_RIM_ITEM), true);
  assert.equal(isKartPaintOwned(profile, STARTER_KART_PAINT_ID, 'gloss'), true);
  assert.equal(isKartPaintOwned(profile, STARTER_KART_PAINT_ID, 'metallic'), false);
  assert.equal(isAvatarUnlocked(profile, '🇯🇵', 7), true);
  assert.equal(isAvatarUnlocked(profile, getStarterAvatarsForSeat(7)[0], 7), true);
  assert.equal(isAvatarUnlocked(profile, '🇧🇷', 7), false);
});

test('Legacy kartThemes grant gloss only; metallic and pearlescent stay locked until won', () => {
  const profile = makeEmptyProfile({
    inventory: {
      kartThemes: ['CYBER_NEON'],
      paintFinishes: ['CYBER_NEON:pearlescent'],
    },
  });
  assert.equal(isKartPaintOwned(profile, 'CYBER_NEON', 'gloss'), true);
  assert.equal(isKartPaintOwned(profile, 'CYBER_NEON', 'metallic'), false);
  assert.equal(isKartPaintOwned(profile, 'CYBER_NEON', 'pearlescent'), true);
});

test('getMachinePoolStats shrinks cleanly by 1 when an item is unlocked', () => {
  const empty = makeEmptyProfile();
  const before = getMachinePoolStats(empty, 'tomica_jdm');
  assert.equal(before.owned, 0);
  assert.equal(before.remaining.length, 6);

  const unlocked = makeEmptyProfile({
    inventory: {
      kartBodies: ['jdm_gtr'],
    },
  });
  const after = getMachinePoolStats(unlocked, 'tomica_jdm');
  assert.equal(after.owned, 1);
  assert.equal(after.remaining.length, 5);
  assert.equal(after.isComplete, false);

  const hallAfter = getHallCollectionStats(unlocked);
  const hallBefore = getHallCollectionStats(empty);
  assert.equal(hallAfter.owned, hallBefore.owned + 1);
});
