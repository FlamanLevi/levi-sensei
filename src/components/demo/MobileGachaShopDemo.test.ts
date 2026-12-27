import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isVipShowroomUnlocked } from '@/services/rewardCatalog';
import { applyEquipProfileItem, applySpinMachineGacha } from '@/services/studentProfile';
import {
  DEMO_GACHA_STARTING_GOLD,
  DEMO_GACHA_STARTING_XP,
  createDemoGachaProfile,
} from './MobileGachaShopDemo';

test('createDemoGachaProfile starts with 15,000G, Level 6 (3,000 XP), empty inventory, and unlocked VIP Showroom', () => {
  const demo = createDemoGachaProfile();

  assert.equal(demo.gold, DEMO_GACHA_STARTING_GOLD);
  assert.equal(demo.gold, 15000);
  assert.equal(demo.xp, DEMO_GACHA_STARTING_XP);
  assert.equal(demo.xp, 3000);
  assert.equal(demo.level, 6);
  assert.equal(demo.isGuest, true);
  assert.deepEqual(demo.inventory, {});
  assert.equal(isVipShowroomUnlocked(demo), true);
});

test('applySpinMachineGacha spins VIP Scitizia & Kenney machines in memory without mutating original profile', () => {
  const initial = createDemoGachaProfile();
  const initialSnapshot = JSON.stringify(initial);

  const scitiziaRes = applySpinMachineGacha(initial, 'vip_scitizia_c1');
  assert.equal(scitiziaRes.success, true);
  assert.ok(scitiziaRes.wonReward, 'Expected a Scitizia reward');
  assert.equal(scitiziaRes.wonReward.type, 'kart_body');
  assert.ok(scitiziaRes.wonReward.payload.startsWith('scitizia:'));
  assert.ok(scitiziaRes.profile);
  assert.equal(scitiziaRes.profile.gold, 14700);
  assert.equal(scitiziaRes.profile.equipped?.kartLoadout?.bodyId, scitiziaRes.wonReward.payload);
  assert.deepEqual(scitiziaRes.profile.inventory?.kartBodies, [scitiziaRes.wonReward.payload]);
  assert.equal(JSON.stringify(initial), initialSnapshot, 'Original profile must not be mutated');

  const kenneyRes = applySpinMachineGacha(scitiziaRes.profile, 'vip_kenney_city');
  assert.equal(kenneyRes.success, true);
  assert.ok(kenneyRes.wonReward);
  assert.equal(kenneyRes.wonReward.type, 'kart_body');
  assert.ok(kenneyRes.wonReward.payload.startsWith('kenney_car:'));
  assert.ok(kenneyRes.profile);
  assert.equal(kenneyRes.profile.gold, 14500);
  assert.equal(kenneyRes.profile.inventory?.kartBodies?.length, 2);

  const skyJetsRes = applySpinMachineGacha(kenneyRes.profile, 'vip_sky_jets');
  assert.equal(skyJetsRes.success, true);
  assert.ok(skyJetsRes.wonReward, 'Expected a Sky Hangar aircraft reward');
  assert.equal(skyJetsRes.wonReward.type, 'aircraft_body');
  assert.ok(skyJetsRes.wonReward.payload.startsWith('zuujis:'));
  assert.ok(skyJetsRes.profile);
  assert.equal(skyJetsRes.profile.gold, 14200);
  assert.equal(skyJetsRes.profile.equipped?.aircraftId, skyJetsRes.wonReward.payload);
  assert.deepEqual(skyJetsRes.profile.inventory?.aircraftBodies, [skyJetsRes.wonReward.payload]);
});

test('applyEquipProfileItem equips cleanly without mutation and fresh demo profile resets purchases and gold', () => {
  const base = createDemoGachaProfile();
  const equipped = applyEquipProfileItem(base, 'kartBody', 'kenney_car:police');

  assert.equal(equipped.equipped?.kartLoadout?.bodyId, 'kenney_car:police');
  assert.equal(base.equipped?.kartLoadout?.bodyId, undefined, 'Original profile must remain unchanged');

  const equippedPlane = applyEquipProfileItem(equipped, 'aircraftBody', 'zuujis:f22');
  assert.equal(equippedPlane.equipped?.aircraftId, 'zuujis:f22');
  assert.equal(equipped.equipped?.aircraftId, undefined, 'Prior profile must remain unchanged');

  const afterSpin = applySpinMachineGacha(equipped, 'vip_scitizia_c1').profile!;
  assert.equal(afterSpin.gold, 14700);
  assert.equal(afterSpin.inventory?.kartBodies?.length, 1);

  const reopened = createDemoGachaProfile();
  assert.equal(reopened.gold, 15000);
  assert.deepEqual(reopened.inventory, {});
  assert.deepEqual(reopened.equipped, {});
});
