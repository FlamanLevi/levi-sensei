import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { StudentProfile } from '../types/roster';
import {
  ALL_REWARDS,
  TOMICA_STARTER_BODY,
  GACHA_MACHINES,
  GACHA_WINGS,
  STARTER_AIRCRAFT_ITEMS,
  STARTER_KART_PAINT_ID,
  STARTER_PLATE_ITEM,
  STARTER_RIM_ITEM,
  VIP_SHOWROOM_MIN_LEVEL,
  VIP_SHOWROOM_MIN_XP,
  getHallCollectionStats,
  getItemsForMachine,
  getMachinePoolStats,
  getStarterAvatarsForSeat,
  isAvatarUnlocked,
  isKartPaintOwned,
  isRewardOwned,
  isVipShowroomUnlocked,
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
  assert.equal(GACHA_WINGS.length, 6, 'Expected 6 Gachapon wings including VIP Showroom');
  assert.equal(GACHA_MACHINES.length, 33, 'Expected 33 Gachapon machines (21 Main Hall + 12 VIP Showroom)');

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

test('VIP Showroom enforces Level 5 gate, prestige pricing (200G/250G/300G), 154 GLB assets (122 cars + 32 aircraft), and wildcard exclusion', () => {
  const showroomMachines = GACHA_MACHINES.filter((m) => m.wingId === 'showroom');
  assert.equal(showroomMachines.length, 12, 'Expected 12 VIP Showroom machines');

  let kenneyCount = 0;
  let scitiziaCount = 0;
  let skyKenneyCount = 0;
  let skyCivilianCount = 0;
  let skyJetsCount = 0;
  const showroomRewardIds = new Set<string>();
  for (const m of showroomMachines) {
    assert.equal(m.requiredLevel, VIP_SHOWROOM_MIN_LEVEL);
    const pool = getItemsForMachine(m.id);
    for (const item of pool) {
      assert.ok(!showroomRewardIds.has(item.id), `Duplicate showroom reward ${item.id}`);
      showroomRewardIds.add(item.id);
      if (m.id.startsWith('vip_sky_')) {
        assert.equal(item.type, 'aircraft_body');
      } else {
        assert.equal(item.type, 'kart_body');
      }
    }
    if (m.id.startsWith('vip_kenney_')) {
      assert.equal(m.costGold, 200, `Kenney machine ${m.id} must cost 200G`);
      kenneyCount += pool.length;
    } else if (m.id.startsWith('vip_scitizia_')) {
      assert.equal(m.costGold, 300, `Scitizia machine ${m.id} must cost 300G`);
      scitiziaCount += pool.length;
    } else if (m.id === 'vip_sky_kenney') {
      assert.equal(m.costGold, 200, 'vip_sky_kenney must cost 200G');
      skyKenneyCount += pool.length;
    } else if (m.id === 'vip_sky_civilian') {
      assert.equal(m.costGold, 250, 'vip_sky_civilian must cost 250G');
      skyCivilianCount += pool.length;
    } else if (m.id === 'vip_sky_jets') {
      assert.equal(m.costGold, 300, 'vip_sky_jets must cost 300G');
      skyJetsCount += pool.length;
    } else {
      assert.fail(`Unexpected showroom machine id: ${m.id}`);
    }
  }
  assert.equal(kenneyCount, 33, 'Expected 33 Kenney GLB vehicles');
  assert.equal(scitiziaCount, 89, 'Expected 89 Scitizia GLB vehicles');
  assert.equal(skyKenneyCount, 8, 'Expected 8 Kenney Space Kit aircraft');
  assert.equal(skyCivilianCount, 10, 'Expected 10 Civilian/Classic aircraft');
  assert.equal(skyJetsCount, 14, 'Expected 14 Fighter/Trainer jet aircraft');
  assert.equal(showroomRewardIds.size, 154, 'Expected 154 total VIP Showroom GLB assets (122 cars + 32 aircraft)');

  // Main Hall Tomica starter machines remain 120G
  const mainTomica = GACHA_MACHINES.filter((m) => m.wingId === 'tomica');
  assert.ok(mainTomica.length > 0);
  for (const m of mainTomica) {
    assert.equal(m.costGold, 120, `Main Hall Tomica machine ${m.id} must remain 120G`);
  }

  // Unlock predicate checks
  assert.equal(isVipShowroomUnlocked(makeEmptyProfile({ xp: 0 })), false);
  assert.equal(isVipShowroomUnlocked(makeEmptyProfile({ xp: VIP_SHOWROOM_MIN_XP - 1 })), false);
  assert.equal(isVipShowroomUnlocked(makeEmptyProfile({ xp: VIP_SHOWROOM_MIN_XP })), true);
  assert.equal(isVipShowroomUnlocked(makeEmptyProfile({ attendanceNumber: 0, isGuest: false, xp: 0 })), true);
  assert.equal(isVipShowroomUnlocked(makeEmptyProfile({ attendanceNumber: 0, isGuest: true, xp: 0 })), false);

  // Retro wildcard pool must exclude all Level-5-gated showroom rewards
  const gatedMachineIds = new Set(GACHA_MACHINES.filter((m) => m.requiredLevel).map((m) => m.id));
  const retroPool = getItemsForMachine('vip_retro_mystery');
  for (const item of retroPool) {
    assert.ok(
      !gatedMachineIds.has(item.machineId),
      `vip_retro_mystery must not bypass Level 5 gate via ${item.id} (${item.machineId})`
    );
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
  for (const plane of STARTER_AIRCRAFT_ITEMS) {
    assert.equal(isRewardOwned(profile, plane), true, `Starter aircraft ${plane.payload} should be owned`);
  }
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
