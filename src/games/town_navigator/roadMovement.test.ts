import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampToWalkableCorridor,
  compactDirectionQueue,
  executeDirectionCommand,
  formatMextCommand,
  turnHeadingLeft,
  turnHeadingRight,
  turnHeadingAround,
} from './roadMovement';
import type { PlacedBuilding } from './townGenerator';

function makeBuilding(
  id: PlacedBuilding['id'],
  nameEn: string,
  worldX: number,
  worldZ: number,
  entX: number,
  entZ: number
): PlacedBuilding {
  return {
    id,
    nameEn,
    nameJa: nameEn,
    rubyName: nameEn,
    tier: 2,
    worldPos: [worldX, 0, worldZ],
    entrancePos: [entX, 0.18, entZ],
    rotationY: 0,
    widthMeters: 12,
    depthMeters: 12,
    audioPath: '',
    features: [],
  };
}

test('clampToWalkableCorridor keeps road coordinates intact and blocks building interiors', () => {
  const [rx, rz] = clampToWalkableCorridor(0, 33);
  assert.equal(rx, 0);
  assert.equal(rz, 33);

  // Center of NE superblock (18, 18) is inside buildings -> must be pushed back to a road corridor
  const [cx, cz] = clampToWalkableCorridor(18, 18);
  const onXRoad = Math.abs(cx - 0) <= 7.25 || Math.abs(cx - 33) <= 4.25;
  const onZRoad = Math.abs(cz - 0) <= 7.25 || Math.abs(cz - 33) <= 4.25;
  assert.ok(onXRoad || onZRoad, `Expected (${cx}, ${cz}) to lie on a walkable corridor`);
});

test('cardinal turn helpers match Three.js (+X East, +Z South) left/right geometry', () => {
  // Facing South (0): left is East (+PI/2), right is West (-PI/2), U-turn is North (PI)
  assert.ok(Math.abs(turnHeadingLeft(0) - Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(turnHeadingRight(0) - -Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(Math.abs(turnHeadingAround(0)) - Math.PI) < 1e-6);

  // Facing North (PI): left is West (-PI/2), right is East (+PI/2)
  assert.ok(Math.abs(turnHeadingLeft(Math.PI) - -Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(turnHeadingRight(Math.PI) - Math.PI / 2) < 1e-6);
});

test('executeDirectionCommand walks exact blocks along ROAD_COORDS and clamps at town edge', () => {
  const lib = makeBuilding('LIBRARY', 'Library', -18, -15, -18, -9);
  // Start at (0, 33) facing North (PI), walk 2 blocks -> (0, 0) -> (0, -33)
  const res = executeDirectionCommand(
    { x: 0, z: 33, heading: Math.PI },
    { kind: 'GO_STRAIGHT', blocks: 2 },
    [lib],
    lib
  );
  assert.equal(res.hitEdge, false);
  assert.equal(res.endPose.x, 0);
  assert.equal(res.endPose.z, -33);
  assert.equal(res.waypoints.length, 3);

  // Try walking 4 blocks from (0, -33) facing North -> hits -63 edge after 1 block
  const edgeRes = executeDirectionCommand(
    { x: 0, z: -33, heading: Math.PI },
    { kind: 'GO_STRAIGHT', blocks: 4 },
    [lib],
    lib
  );
  assert.equal(edgeRes.hitEdge, true);
  assert.equal(edgeRes.endPose.z, -63);
});

test('executeDirectionCommand ARRIVE detects target on left vs opposite side vs wrong building', () => {
  // Traveler at (0, 0) facing North (PI): left is -X, right is +X
  const libLeft = makeBuilding('LIBRARY', 'Library', -14, -10, -7, -10);
  const postRight = makeBuilding('POST_OFFICE', 'Post Office', 14, -10, 7, -10);

  const ok = executeDirectionCommand(
    { x: 0, z: 0, heading: Math.PI },
    { kind: 'ARRIVE', side: 'left' },
    [libLeft, postRight],
    libLeft
  );
  assert.equal(ok.arrivedSuccess, true);

  const wrongSide = executeDirectionCommand(
    { x: 0, z: 0, heading: Math.PI },
    { kind: 'ARRIVE', side: 'right' },
    [libLeft, postRight],
    libLeft
  );
  assert.equal(wrongSide.arrivedSuccess, false);
  assert.equal(wrongSide.targetOnOppositeSide, true);
  assert.equal(wrongSide.spottedBuilding?.id, 'POST_OFFICE');
});

test('formatMextCommand generates Azure-compatible MEXT English phrases', () => {
  assert.equal(
    formatMextCommand({ kind: 'GO_STRAIGHT', blocks: 2 }).textEn,
    'Go straight for two blocks.'
  );
  assert.equal(
    formatMextCommand({ kind: 'TURN_LEFT', blocks: 1 }).textEn,
    'Turn left and go straight for one block.'
  );
  assert.equal(
    formatMextCommand({ kind: 'ARRIVE', side: 'right' }).textEn,
    'You can see it on your right.'
  );
});

test('compactDirectionQueue merges 1-tap turns and straight blocks into natural MEXT steps', () => {
  const merged = compactDirectionQueue([
    { kind: 'GO_STRAIGHT', blocks: 1 },
    { kind: 'GO_STRAIGHT', blocks: 1 },
    { kind: 'TURN_LEFT', blocks: 0 },
    { kind: 'GO_STRAIGHT', blocks: 2 },
    { kind: 'ARRIVE', side: 'right' },
  ]);
  assert.equal(merged.length, 3);
  assert.deepEqual(merged[0], { kind: 'GO_STRAIGHT', blocks: 2 });
  assert.deepEqual(merged[1], { kind: 'TURN_LEFT', blocks: 2 });
  assert.deepEqual(merged[2], { kind: 'ARRIVE', side: 'right' });
  assert.equal(
    formatMextCommand(merged[1]).textEn,
    'Turn left and go straight for two blocks.'
  );
});
