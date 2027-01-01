import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStarterMayorBlueprint,
  evaluateMayorProgress,
  getUnlockedModelsForState,
} from './mayorSimulation';
import { QUEST_BY_ID } from './mayorQuests';
import type { BuildingPlacementSpec } from '../townGenerator';

test('createStarterMayorBlueprint initializes Rank 1 starter town with 3 residents and active English quests', () => {
  const bp = createStarterMayorBlueprint(5, 'CAMPAIGN', 'Test Town', 4242);
  assert.equal(bp.placements.length, 4);
  assert.ok(bp.mayorProgress);
  assert.equal(bp.mayorProgress.rank, 1);
  assert.equal(bp.mayorProgress.residents.length, 3);
  assert.ok(
    bp.mayorProgress.residents.every((r) => Boolean(r.activeQuestId)),
    'Starter residents should hold initial Rank 1 requests'
  );
});

test('placing a requested Tier 1 shop near a resident fulfills their quest and raises hearts & population', () => {
  const starter = createStarterMayorBlueprint(5, 'CAMPAIGN', 'Quest Town', 5151);
  const firstRes = starter.mayorProgress!.residents[0];
  const quest = QUEST_BY_ID.get(firstRes.activeQuestId!)!;
  const initialPop = starter.mayorProgress!.population;

  const shopSpec: BuildingPlacementSpec = {
    id: quest.targetModel,
    tier: 1,
    centerGx: 10,
    centerGz: 14, // directly adjacent to central boulevard, within 5 cells of starter houses
    wCells: 1,
    dCells: 1,
    rotationY: Math.PI / 2,
  };

  const res = evaluateMayorProgress({
    ...starter,
    placements: [...starter.placements, shopSpec],
  });

  assert.ok(
    res.newlyFulfilled.some((item) => item.quest.id === quest.id),
    `Building ${quest.targetModel} nearby should fulfill ${quest.id}`
  );
  assert.ok(res.blueprint.mayorProgress!.population > initialPop);
  assert.equal(res.blueprint.mayorProgress!.fulfilledQuestCount, 1);
});

test('Campaign mode enforces G5 vs G6 filtering and Sandbox unlocks all 32 buildings', () => {
  const g5Rank3 = getUnlockedModelsForState(3, 'CAMPAIGN', 5);
  assert.equal(g5Rank3.has('STATION'), true);
  assert.equal(g5Rank3.has('JUNIOR_HIGH_SCHOOL'), false);
  assert.equal(g5Rank3.has('CASTLE'), false);

  const g6Rank3 = getUnlockedModelsForState(3, 'CAMPAIGN', 6);
  assert.equal(g6Rank3.has('JUNIOR_HIGH_SCHOOL'), true);
  assert.equal(g6Rank3.has('DEPARTMENT_STORE'), true);
  assert.equal(g6Rank3.has('SWIMMING_POOL'), true);

  const sandbox = getUnlockedModelsForState(1, 'SANDBOX', 5);
  assert.equal(sandbox.size, 32, 'Sandbox unlocks all 32 models immediately');
  assert.equal(sandbox.has('CASTLE'), true);
  assert.equal(sandbox.has('SWIMMING_POOL'), true);
});

test('building a noisy Stadium next to a house triggers noise-relief quest and lowers happiness until greenery is added', () => {
  const starter = createStarterMayorBlueprint(5, 'SANDBOX', 'Noisy Town', 7777);
  // Remove starter pocket park so noise has no nearby greenery
  const housesOnly = starter.placements.filter((p) => p.id === 'HOUSE');
  const withStadium = evaluateMayorProgress({
    ...starter,
    placements: [
      ...housesOnly,
      {
        id: 'STADIUM',
        tier: 3,
        centerGx: 14,
        centerGz: 9,
        wCells: 3,
        dCells: 3,
        rotationY: 0,
      },
    ],
  });

  const noisyHappiness = withStadium.blueprint.mayorProgress!.happiness;
  const hasNoiseQuest = withStadium.blueprint.mayorProgress!.residents.some(
    (r) => r.activeQuestId === 'q_noise_relief'
  );
  assert.equal(hasNoiseQuest, true, 'Adjacent stadium with no greenery should trigger q_noise_relief');

  // Add a Park nearby -> resolves noise complaint & boosts happiness
  const withPark = evaluateMayorProgress({
    ...withStadium.blueprint,
    placements: [
      ...withStadium.blueprint.placements,
      {
        id: 'PARK',
        tier: 2,
        centerGx: 13.5,
        centerGz: 14.5,
        wCells: 2,
        dCells: 2,
        rotationY: Math.PI,
      },
    ],
  });

  assert.ok(
    withPark.blueprint.mayorProgress!.happiness > noisyHappiness,
    'Adding a nearby park should improve neighborhood happiness'
  );
});
