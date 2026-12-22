import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSketchGridRoundPlan,
  generateSketchGridLayout,
} from './multiplayer/sketchGridGenerator';
import {
  pickSmartDistractors,
  samplePolylineByRatio,
  slicePathByStep,
} from './tvQuizHelpers';

test('pickSmartDistractors returns 4 unique choices with nearby distractors and balanced target slots', () => {
  const layout = generateSketchGridLayout(202601, '2x2', 5);
  const blockW = layout.roadXs[1] - layout.roadXs[0];
  const blockH = layout.roadZs[1] - layout.roadZs[0];
  const twoBlockRadius = Math.hypot(blockW, blockH) * 1.1;

  const correctIndices = new Set<number>();
  for (let i = 0; i < 20; i++) {
    const plan = buildSketchGridRoundPlan(layout, i, 'MEDIUM', new Set(), 202601 + i * 17);
    const choices = pickSmartDistractors(layout, plan, 500 + i * 31);

    assert.equal(choices.length, 4);
    const ids = new Set<string>(choices.map((c) => c.building.id));
    assert.equal(ids.size, 4);
    assert.ok(!ids.has(plan.startBuildingId), 'Distractors must never include start building');

    const correctChoices = choices.filter((c) => c.isCorrect);
    assert.equal(correctChoices.length, 1);
    assert.equal(correctChoices[0].building.id, plan.targetBuildingId);
    correctIndices.add(correctChoices[0].index);

    const target = correctChoices[0].building;
    const hasNearby = choices
      .filter((c) => !c.isCorrect)
      .some((c) => Math.hypot(c.building.cx - target.cx, c.building.cz - target.cz) <= twoBlockRadius);
    assert.ok(hasNearby, `Expected at least one nearby distractor in seed ${i}`);
  }

  assert.equal(correctIndices.size, 4, 'Correct choice index should distribute across 1..4');
});

test('slicePathByStep reveals empty at -1, incremental legs mid-route, and full path at end', () => {
  const path = [
    { x: 0, z: 0 },
    { x: 10, z: 0 },
    { x: 10, z: 10 },
    { x: 12, z: 10 },
  ];

  assert.deepEqual(slicePathByStep(path, -1, 3), []);
  assert.deepEqual(slicePathByStep(path, 0, 3), path.slice(0, 2));
  assert.deepEqual(slicePathByStep(path, 1, 3), path.slice(0, 3));
  assert.deepEqual(slicePathByStep(path, 2, 3), path);
  assert.deepEqual(slicePathByStep(path, 5, 3), path);
});

test('samplePolylineByRatio interpolates start, midpoint, and exact end cleanly', () => {
  const path = [
    { x: 0, z: 0 },
    { x: 10, z: 0 },
    { x: 10, z: 10 },
  ];

  const start = samplePolylineByRatio(path, 0);
  assert.deepEqual(start.points, [{ x: 0, z: 0 }]);
  assert.deepEqual(start.head, { x: 0, z: 0 });

  const mid = samplePolylineByRatio(path, 0.5);
  assert.equal(mid.head?.x, 10);
  assert.equal(mid.head?.z, 0);
  assert.equal(mid.points.length, 2);

  const quarter = samplePolylineByRatio(path, 0.25);
  assert.equal(quarter.head?.x, 5);
  assert.equal(quarter.head?.z, 0);

  const end = samplePolylineByRatio(path, 1);
  assert.deepEqual(end.points, path);
  assert.deepEqual(end.head, { x: 10, z: 10 });
});
