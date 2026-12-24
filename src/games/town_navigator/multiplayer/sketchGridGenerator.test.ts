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

const WORD_TO_NUM: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
};

function followSpokenDirectionsBlindly(
  layout: ReturnType<typeof generateSketchGridLayout>,
  plan: ReturnType<typeof buildSketchGridRoundPlan>
): { matchedId: string; legs: Array<'E' | 'W' | 'S' | 'N'>; firstCrossingRatio: number } {
  let x = plan.spawnPos[0];
  let z = plan.spawnPos[1];
  let heading = plan.spawnHeading; // atan2(dx, dz)
  const legs: Array<'E' | 'W' | 'S' | 'N'> = [];
  let firstCrossingRatio = Infinity;

  const snapDir = (ang: number): [number, number] => [
    Math.round(Math.sin(ang)),
    Math.round(Math.cos(ang)),
  ];

  const dirLabel = (ux: number, uz: number): 'E' | 'W' | 'S' | 'N' => {
    if (ux > 0) return 'E';
    if (ux < 0) return 'W';
    if (uz > 0) return 'S';
    return 'N';
  };

  for (let i = 0; i < plan.stepsEn.length - 1; i++) {
    const step = plan.stepsEn[i];
    if (step.startsWith('Turn left')) heading += Math.PI / 2;
    else if (step.startsWith('Turn right')) heading -= Math.PI / 2;

    const [ux, uz] = snapDir(heading);
    legs.push(dirLabel(ux, uz));

    const match = step.match(/for (one|two|three|four) block/);
    if (match) {
      const count = WORD_TO_NUM[match[1]];
      if (ux !== 0) {
        const spanX = layout.roadXs[1] - layout.roadXs[0];
        const ahead = layout.roadXs
          .filter((rx) => (ux > 0 ? rx > x + 0.6 : rx < x - 0.6))
          .sort((a, b) => (ux > 0 ? a - b : b - a));
        assert.ok(ahead.length >= count, `Walked off map East/West on step ${i}: "${step}"`);
        if (i === 0) firstCrossingRatio = Math.abs(ahead[0] - x) / spanX;
        x = ahead[count - 1];
      } else {
        const spanZ = layout.roadZs[1] - layout.roadZs[0];
        const ahead = layout.roadZs
          .filter((rz) => (uz > 0 ? rz > z + 0.6 : rz < z - 0.6))
          .sort((a, b) => (uz > 0 ? a - b : b - a));
        assert.ok(ahead.length >= count, `Walked off map North/South on step ${i}: "${step}"`);
        if (i === 0) firstCrossingRatio = Math.abs(ahead[0] - z) / spanZ;
        z = ahead[count - 1];
      }
    } else {
      // "Turn left/right at the corner." -> step halfway into the block
      const spanX = layout.roadXs[1] - layout.roadXs[0];
      const spanZ = layout.roadZs[1] - layout.roadZs[0];
      x += ux * spanX * 0.5;
      z += uz * spanZ * 0.5;
    }
  }

  const finalStep = plan.stepsEn[plan.stepsEn.length - 1];
  const wantCorner = finalStep.includes('on the corner');
  const wantSide = finalStep.includes('left') ? 1 : -1;
  const [ux, uz] = snapDir(heading);
  const lx = uz * wantSide;
  const lz = -ux * wantSide;

  const candidates = layout.buildings
    .filter((b) => {
      if (wantCorner !== b.isCorner) return false;
      const dx = b.cx - x;
      const dz = b.cz - z;
      const sideDot = dx * lx + dz * lz;
      const fwdDot = dx * ux + dz * uz;
      if (sideDot <= 1) return false;
      if (wantCorner && fwdDot >= 0) return false;
      return true;
    })
    .sort((a, b) => Math.hypot(a.cx - x, a.cz - z) - Math.hypot(b.cx - x, b.cz - z));

  assert.ok(candidates.length > 0, `No destination building found after "${finalStep}"`);
  return { matchedId: candidates[0].id, legs, firstCrossingRatio };
}

test('blind human walker matches 100% of spoken routes across presets, difficulties, grades, and seeds with balanced directions', () => {
  const presets: SketchBlockSize[] = ['2x2', '2x2_COMPACT', '3x2', '2x3'];
  const difficulties: TownDifficulty[] = ['EASY', 'MEDIUM', 'HARD'];
  const dirCounts: Record<'E' | 'W' | 'S' | 'N', number> = { E: 0, W: 0, S: 0, N: 0 };
  let totalRounds = 0;

  for (const grade of [5, 6] as const) {
    for (const preset of presets) {
      for (const diff of difficulties) {
        for (let seed = 1000; seed < 1040; seed++) {
          const layout = generateSketchGridLayout(seed, preset, grade);
          const plan = buildSketchGridRoundPlan(layout, 0, diff, new Set(), seed);
          const sim = followSpokenDirectionsBlindly(layout, plan);
          totalRounds++;

          assert.equal(
            sim.matchedId,
            plan.targetBuildingId,
            `Mismatch in G${grade} ${preset}/${diff} seed=${seed}: ${plan.startBuildingId}->${plan.targetBuildingId}, walker landed at ${sim.matchedId}, steps=${JSON.stringify(plan.stepsEn)}`
          );
          assert.ok(
            sim.firstCrossingRatio >= 0.44,
            `Step 0 stub (${sim.firstCrossingRatio.toFixed(2)} block) in G${grade} ${preset}/${diff} seed=${seed}: ${plan.startBuildingId}->${plan.targetBuildingId}, step0="${plan.stepsEn[0]}"`
          );

          for (const d of sim.legs) dirCounts[d]++;
        }
      }
    }
  }

  assert.equal(totalRounds, 960);
  const totalLegs = dirCounts.E + dirCounts.W + dirCounts.S + dirCounts.N;
  for (const dir of ['E', 'W', 'S', 'N'] as const) {
    const ratio = dirCounts[dir] / totalLegs;
    assert.ok(
      ratio > 0.1,
      `Cardinal direction ${dir} is underrepresented: ${dirCounts[dir]}/${totalLegs} (${(ratio * 100).toFixed(1)}%)`
    );
  }
});

test('every building on every preset can serve as forcedStartBuildingId with a human-verified route', () => {
  const presets: SketchBlockSize[] = ['2x2', '2x2_COMPACT', '3x2', '2x3'];
  const difficulties: TownDifficulty[] = ['EASY', 'MEDIUM', 'HARD'];

  for (const preset of presets) {
    const layout = generateSketchGridLayout(314159, preset, 5);
    for (const startBuilding of layout.buildings) {
      for (const diff of difficulties) {
        const plan = buildSketchGridRoundPlan(
          layout,
          0,
          diff,
          new Set(),
          314159,
          startBuilding.id
        );
        assert.equal(plan.startBuildingId, startBuilding.id);
        const sim = followSpokenDirectionsBlindly(layout, plan);
        assert.equal(
          sim.matchedId,
          plan.targetBuildingId,
          `Forced start mismatch in ${preset}/${diff} start=${startBuilding.id}->${plan.targetBuildingId}, walker=${sim.matchedId}`
        );
        assert.ok(
          sim.firstCrossingRatio >= 0.44,
          `Forced start Step 0 stub (${sim.firstCrossingRatio.toFixed(2)}) in ${preset}/${diff} start=${startBuilding.id}`
        );
      }
    }
  }
});
