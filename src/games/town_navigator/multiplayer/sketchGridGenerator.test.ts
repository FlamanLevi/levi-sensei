import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SKETCH_BLOCK_PRESETS,
  buildSimulatedGridBotSketch,
  buildSketchGridRoundPlan,
  generateSketchGridLayout,
} from './sketchGridGenerator';
import { decodeStrokePoints } from './sketchUtils';
import type { SketchBlockSize, TownDifficulty } from './types';

// Exact MEXT phrase set supported by directionVoicePlayer.ts PHRASE_TO_KEY
const SUPPORTED_VOICE_PHRASES = new Set([
  'Go straight for one block.',
  'Go straight for two blocks.',
  'Go straight for three blocks.',
  'Go straight for four blocks.',
  'Turn left and go straight for one block.',
  'Turn left and go straight for two blocks.',
  'Turn left and go straight for three blocks.',
  'Turn left and go straight for four blocks.',
  'Turn right and go straight for one block.',
  'Turn right and go straight for two blocks.',
  'Turn right and go straight for three blocks.',
  'Turn right and go straight for four blocks.',
  'Turn left at the corner and go straight for one block.',
  'Turn left at the corner and go straight for two blocks.',
  'Turn left at the corner and go straight for three blocks.',
  'Turn left at the corner and go straight for four blocks.',
  'Turn right at the corner and go straight for one block.',
  'Turn right at the corner and go straight for two blocks.',
  'Turn right at the corner and go straight for three blocks.',
  'Turn right at the corner and go straight for four blocks.',
  'Turn left at the corner.',
  'Turn right at the corner.',
  'You can see it on your left.',
  'You can see it on your right.',
  'You can see it on the corner, on your left.',
  'You can see it on the corner, on your right.',
]);

test('all SketchBlockSize presets produce exact counts, zero duplicates, and valid single-access middles', () => {
  const expectedCounts: Record<SketchBlockSize, { total: number; middles: number }> = {
    '2x2_COMPACT': { total: 16, middles: 0 },
    '2x2': { total: 24, middles: 0 },
    '3x2': { total: 24, middles: 8 },
    '2x3': { total: 24, middles: 8 },
  };

  for (const [sizeKey, expect] of Object.entries(expectedCounts) as Array<
    [SketchBlockSize, { total: number; middles: number }]
  >) {
    const layout = generateSketchGridLayout(424242, sizeKey);
    assert.equal(layout.buildings.length, expect.total);
    assert.equal(new Set(layout.buildings.map((b) => b.id)).size, expect.total);

    const middleBuildings = layout.buildings.filter((b) => !b.isCorner);
    assert.equal(middleBuildings.length, expect.middles);

    for (const b of layout.buildings) {
      assert.ok(b.x >= layout.bounds.minX && b.x + b.w <= layout.bounds.maxX);
      assert.ok(b.z >= layout.bounds.minZ && b.z + b.h <= layout.bounds.maxZ);
      assert.ok(b.flagPos[0] >= layout.bounds.minX && b.flagPos[0] <= layout.bounds.maxX);
      assert.ok(b.flagPos[1] >= layout.bounds.minZ && b.flagPos[1] <= layout.bounds.maxZ);
      assert.ok(!b.nameEn.includes('Jr.') && !b.nameEn.includes('Dept.'));
    }

    assert.equal(layout.preset.id, SKETCH_BLOCK_PRESETS[sizeKey].id);
  }
});

test('generated rounds across all presets, difficulties, and seeds use valid voice phrases with zero U-turns', () => {
  const presets: SketchBlockSize[] = ['2x2', '2x2_COMPACT', '3x2', '2x3'];
  const difficulties: TownDifficulty[] = ['EASY', 'MEDIUM', 'HARD'];
  const seeds = [101010, 555666, 987654];

  for (const size of presets) {
    for (const seed of seeds) {
      const layout = generateSketchGridLayout(seed, size);
      const used = new Set<string>();
      for (let r = 0; r < difficulties.length; r++) {
        const diff = difficulties[r];
        const plan = buildSketchGridRoundPlan(layout, r, diff, used, seed);
        used.add(plan.targetBuildingId);

        assert.ok(plan.stepsEn.length >= 2);
        assert.equal(plan.stepsEn.length, plan.stepsJa.length);
        for (const step of plan.stepsEn) {
          assert.ok(
            !step.includes('Turn around'),
            `Unexpected U-turn phrase "${step}" in ${size} / ${diff}`
          );
          assert.ok(
            SUPPORTED_VOICE_PHRASES.has(step),
            `Unsupported Azure voice phrase "${step}" in ${size} / ${diff}`
          );
        }

        const firstPt = plan.optimalPath[0];
        const lastPt = plan.optimalPath[plan.optimalPath.length - 1];
        assert.ok(Math.hypot(firstPt.x - plan.spawnPos[0], firstPt.z - plan.spawnPos[1]) < 0.2);
        assert.ok(
          Math.hypot(lastPt.x - plan.targetEntrancePos[0], lastPt.z - plan.targetEntrancePos[2]) <
            0.2
        );

        if (plan.optimalPath.length >= 3) {
          const p0 = plan.optimalPath[plan.optimalPath.length - 3];
          const p1 = plan.optimalPath[plan.optimalPath.length - 2];
          const p2 = plan.optimalPath[plan.optimalPath.length - 1];
          const arrivalDot = (p1.x - p0.x) * (p2.x - p1.x) + (p1.z - p0.z) * (p2.z - p1.z);
          assert.ok(
            arrivalDot >= -0.5,
            `Expected clean forward/90° arrival without backward hook (dot=${arrivalDot}) in ${size} / ${diff}`
          );
        }

        // Also validate bot sketch encoding stays within layout bounds
        const bot = buildSimulatedGridBotSketch(plan, layout, '#2563eb', r % 2 === 0, () => 0.42);
        assert.equal(bot.strokes.length, 2);
        for (const stroke of bot.strokes) {
          const pts = decodeStrokePoints(stroke.points);
          assert.ok(pts.length >= 2);
          for (const pt of pts) {
            assert.ok(pt.x >= layout.bounds.minX && pt.x <= layout.bounds.maxX);
            assert.ok(pt.z >= layout.bounds.minZ && pt.z <= layout.bounds.maxZ);
          }
        }
      }
    }
  }
});

test('2x2 Classic preset generates 2+ block legs on Medium and Hard', () => {
  const multiRegex = /(two|three|four) blocks/;
  const layout = generateSketchGridLayout(202612, '2x2', 5);
  let foundMulti = false;
  for (const diff of ['MEDIUM', 'HARD'] as TownDifficulty[]) {
    const plan = buildSketchGridRoundPlan(layout, 0, diff, new Set(), 202612);
    if (plan.stepsEn.some((s) => multiRegex.test(s))) {
      foundMulti = true;
    }
  }
  assert.ok(foundMulti, 'Expected at least one 2+ block leg on 2x2 Classic (MEDIUM/HARD)');
});

test('generateSketchGridLayout filters out Grade 6 buildings when curriculumGrade is 5', () => {
  const grade6Ids = new Set(['JUNIOR_HIGH_SCHOOL', 'DEPARTMENT_STORE', 'SWIMMING_POOL']);
  const expectedCounts: Record<SketchBlockSize, number> = {
    '2x2_COMPACT': 16,
    '2x2': 24,
    '3x2': 24,
    '2x3': 24,
  };

  for (const [sizeKey, count] of Object.entries(expectedCounts) as Array<[SketchBlockSize, number]>) {
    const layout = generateSketchGridLayout(777888, sizeKey, 5);
    assert.equal(layout.curriculumGrade, 5);
    assert.equal(layout.buildings.length, count);
    assert.equal(new Set(layout.buildings.map((b) => b.id)).size, count);
    for (const b of layout.buildings) {
      assert.ok(!grade6Ids.has(b.id), `G5 sketch grid leaked ${b.id} in ${sizeKey}`);
    }
  }
});
